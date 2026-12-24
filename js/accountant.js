Vue.createApp({
  data: () => ({ d: null, tab: 'trial', account: null, all: false, key: when.key }),
  async created() { when.watch(async k => { this.key = k; this.d = await api.accountant(k); }); this.d = await api.accountant(this.key); },
  computed: {
    gone() { return this.d.journal.filter(j => j.gone).length; },
    journal() { return this.d.journal.filter(j => this.all || !j.gone); },
    label() { return Books.period(this.key).label; },
    brought() { return this.d.before.reduce((n, j) => n + j.rows.reduce((t, r) => t + (r[0] === this.account ? r[1] : 0), 0), 0); },
    ledger() { let run = this.brought; return this.d.journal.filter(j => !j.gone).flatMap(j => j.rows.filter(r => r[0] === this.account).map(r => ({ date: j.date, ref: j.ref, text: j.text, amt: r[1], run: run += r[1] }))); },
    dr() { return this.d.accounts.reduce((n, a) => n + Math.max(a.amt, 0), 0); },
    cr() { return this.d.accounts.reduce((n, a) => n - Math.min(a.amt, 0), 0); },
    off() { return this.d.compare.filter(c => c.diff); },
    verdict() {
      const n = w => this.off.filter(c => c.note[0] === w).length, say = (k, one, many) => k ? ` ${k} ${k === 1 ? one : many}` : '';
      return `${this.d.compare.length - this.off.length} of ${this.d.compare.length} accounts agree with Zoho.` + say(n('Zoho needs fixing'), 'differs because of something in Zoho.', 'differ because of something in Zoho.')
        + say(n('Corrected here'), 'was corrected here and not in Zoho.', 'were corrected here and not in Zoho.') + say(n('Not matched yet'), 'is waiting on open statement lines.', 'are waiting on open statement lines.') + say(n('Recorded differently'), 'was recorded differently here.', 'were recorded differently here.');
    },
  },
  methods: { ...ui, at: ref => /^J-/.test(ref) ? 'journals.html#' + ref : 'fix.html?id=' + ref, longDay: d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), time: t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), side: n => n ? ui.plain(n) + (n > 0 ? ' Dr' : ' Cr') : '0' },
}).mount('#app');
