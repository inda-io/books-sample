Vue.createApp({
  components: { InvoiceSheet, Files: Papers.parts.Files },
  data: () => ({ dues: [], rows: [], list: [], cash: [], elsewhere: [], current: false, cats: [], moves: {}, acct: new URLSearchParams(location.search).get('a') || 'all', key: when.key, counted: '', count: null, show: 'open', at: null, clip: null, closing: null, other: null, sheet: null, said: '' }),
  computed: {
    one() { return this.list.find(a => a.id === this.acct); },
    label() { return Books.period(this.key).label; },
    mine() { return this.rows.filter(r => this.acct === 'all' || r.acct === this.acct); },
    left() { return this.mine.filter(r => r.open).length; },
    shown() { return this.mine.filter(r => this.show === 'all' || (this.show === 'open') === r.open || r.id === this.closing); },
    unmatched() { return this.list.filter(a => !this.one || a === this.one).reduce((n, a) => n + a.unmatched, 0); },
    waiting() { return this.elsewhere.map(w => ({ ...w, n: Object.entries(w.n).reduce((t, [a, c]) => t + (this.acct === 'all' || a === this.acct ? c : 0), 0) })).filter(w => w.n); },
    others() { const r = this.rows.find(x => x.id === this.at); return r ? this.list.filter(a => a.id !== r.acct) : []; },
    pick() { return this.other && this.other.entries.find(e => e.id === this.other.entry); },
    otherGap() { return this.pick ? this.pick.balance - Math.abs(this.rows.find(r => r.id === this.at).amt) : 0; },
    moveNames() { const r = this.rows.find(r => r.id === this.at); return r ? Object.keys(this.moves).filter(m => this.moves[m].dir === Math.sign(r.amt)) : []; },
  },
  async mounted() {
    if (this.acct !== 'all' && !api.hasAccount(this.acct)) this.acct = 'all';
    when.watch(async k => { this.key = k; this.said = ''; await this.load(); this.next(); });
    await this.load(); this.next();
  },
  methods: {
    ...ui,
    async load() { Object.assign(this, await api.accounts(this.key)); this.dues = await api.dues(); },
    choose(id) {
      this.acct = id; this.count = null; this.counted = ''; this.said = '';
      const url = new URL(location.href); id === 'all' ? url.searchParams.delete('a') : url.searchParams.set('a', id); history.replaceState(null, '', url);
      this.next(null, true);
    },
    month(k) { when.set(k); },
    check() { const n = ui.paise(this.counted); this.count = this.counted.trim() ? n - this.one.books : null; },
    async fixCash(what) { await api.cashFix(this.count, what); await this.load(); this.count = null; this.counted = ''; this.said = 'Recorded. Your cash agrees with the book.'; },
    next(after, quiet) {
      const i = after ? this.mine.findIndex(r => r.id === after) : -1;
      const r = this.mine.slice(i + 1).find(r => r.open) || this.mine.find(r => r.open);
      if (quiet) { this.at = r ? r.id : null; this.other = null; return; }
      this.go(r ? r.id : null);
    },
    go(id) {
      this.at = id; this.other = null;
      if (id) this.$nextTick(() => { const b = document.querySelector('.fix button'); if (b) b.focus({ preventScroll: true }); const row = document.getElementById(id); if (row) row.scrollIntoView({ block: 'nearest' }); });
    },
    toggle(r) { this.at === r.id ? this.go(null) : this.go(r.id); },
    step(d) {
      if (this.other || this.sheet) return;
      const i = this.shown.findIndex(r => r.id === this.at), r = this.shown[i + d];
      if (r) this.go(r.id);
    },
    async settle(id, act) {
      if (this.closing) return;
      this.closing = id;
      const r = await act;
      await this.load();
      this.said = this.left ? `Matched. ${this.left} left.` : ''; this.other = null;
      setTimeout(() => { this.closing = null; this.next(id); }, 750);
    },
    pin(r, ev) { const n = [...ev.target.files].map(f => f.name); ev.target.value = ''; if (n.length) this.attach(r, n); },
    async attach(r, names) { r.files = await api.attach(r.id, names); this.said = `Attached ${names.join(', ')}.`; },
    async detach(r, f) { r.files = await api.detach(r.id, f.id); },
    accept(r) { this.settle(r.id, api.accept(r.id)); },
    quick(r, what) {
      const who = r.text.replace(/^(UPI|NEFT|IMPS|RTGS)( CR| DR)? /, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      const own = what === 'Personal';
      this.settle(r.id, api.addFromLine(r.id, own ? { kind: 'move', what: 'Owner took money out', rate: 0 } : { kind: 'spend', who, what, rate: 0 }));
    },
    moveIn(r, what) { this.settle(r.id, api.addFromLine(r.id, { kind: 'move', what, rate: 0 })); },
    async more(r, fresh) {
      const entries = await api.openEntries(r.id);
      const kind = r.amt > 0 ? 'earn' : 'spend';
      this.other = { mode: entries.length && !fresh ? 'match' : 'new', entries, entry: r.q.entries[0] || (entries[0] || {}).id, reason: 'due', rate: 10, kind, who: r.q.who, what: kind === 'earn' ? '' : this.cats[0], gst: 0 };
      this.$nextTick(() => document.querySelector('.other select, .other input').focus());
    },
    saveOther(r) {
      const o = this.other;
      this.settle(r.id, o.mode === 'new' && o.kind === 'move' && o.what.startsWith('acct:') ? api.transferFromLine(r.id, o.what.slice(5)) : o.mode === 'match' ? api.matchTo(r.id, o.entry, o.reason, o.rate)
        : api.addFromLine(r.id, o.kind === 'move' ? { kind: 'move', what: o.what, rate: 0 } : { kind: o.kind, who: o.who, what: o.what, rate: o.gst, bill: o.gst > 0 }));
    },
    setKind(k) { this.other.kind = k; this.other.what = k === 'move' ? 'acct:' + this.others[0].id : k === 'spend' ? this.cats[0] : ''; },
    async undo(r) { await api.undo(r.id); await this.load(); this.said = 'Match undone. The change is kept in the log.'; this.show = 'open'; this.go(r.id); },
    parts(r) { // widths of the settlement bar, as shares of what the book expected
      const paid = Math.abs(r.amt), whole = Math.max(paid, r.q.total);
      return { paid: paid / whole * 100, gap: Math.abs(r.q.gap) / whole * 100 };
    },
  },
}).mount('#app');
