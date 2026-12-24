Vue.createApp({
  components: { InvoiceSheet },
  data: () => ({ rates: [], rows: [], due: [], accounts: [], date: '', acct: 'all', key: when.key, cats: [], moves: [], people: [], show: 'all', sheet: null, said: '', fresh: null }),
  computed: {
    label() { return Books.period(this.key).label; },
    list() { return (this.show === 'due' ? this.due : this.rows).filter(r => (['all', 'due'].includes(this.show) || r.kind === this.show) && (this.acct === 'all' || r.accts.includes(this.acct))); },
    sums() { const t = k => this.rows.filter(r => r.kind === k).reduce((n, r) => n + r.base, 0); return { earn: t('earn'), spend: t('spend') }; },
    ready() { const f = this.fresh; return f && f.date && f.what && ui.paise(f.amt) > 0 && (f.kind === 'move' || f.who); },
    freshTotal() { const b = ui.paise(this.fresh.amt); return b + Math.round(b * this.fresh.rate / 100); },
  },
  async created() { when.watch(async k => { this.key = k; this.said = ''; await this.load(); this.blank(); }); await this.load(); this.blank(); },
  methods: {
    ...ui,
    async load() { Object.assign(this, await api.book(this.key)); },
    blank() { this.fresh = { date: this.date, kind: 'spend', who: '', what: '', amt: '', rate: 0, cash: false }; },
    async add() {
      if (!this.ready) { this.said = 'Fill in who, what for and the amount first.'; return; }
      const f = this.fresh, move = f.kind === 'move';
      await api.add({ date: f.date, kind: f.kind, who: move ? '' : f.who, what: f.what, base: ui.paise(f.amt), rate: move ? 0 : f.rate, cash: !move && f.cash, bill: f.kind !== 'spend' || f.rate > 0 });
      const p = Books.period(this.key); this.said = f.date < p.from || f.date > p.to ? `Added to ${Books.monthName(f.date.slice(0, 7))}.` : 'Added.'; this.show = 'all'; this.acct = 'all'; this.blank(); await this.load();
      this.$nextTick(() => { this.$refs.first.focus(); this.$refs.first.scrollIntoView({ block: 'nearest' }); });
    },
    async change(r, field, value) { await api.change(r.id, field, value); await this.load(); this.said = 'Saved. The old value is kept in the change log.'; },
    async paste(ev) { // rows copied from Excel: date, earn or spend, who, what for, amount, GST %
      const text = ev.clipboardData.getData('text');
      if (!text.includes('\t')) return;
      ev.preventDefault();
      let n = 0, bad = 0;
      for (const line of text.trim().split(/\r?\n/)) {
        const [d, k, who, what, amt, rate] = line.split('\t').map(x => x.trim());
        const m = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(d || ''), date = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : d;
        const kind = (k || '').toLowerCase();
        if (!/^\d{4}-\d\d-\d\d$/.test(date) || !['earn', 'spend'].includes(kind) || !who || !(ui.paise(amt) > 0)) { bad++; continue; }
        const gst = parseFloat(rate) || 0;
        await api.add({ date, kind, who, what: what || 'Other', base: ui.paise(amt), rate: gst, bill: kind === 'earn' || gst > 0 }); n++;
      }
      await this.load();
      this.said = `${n} row${n === 1 ? '' : 's'} added.` + (bad ? ` ${bad} skipped: each row needs a date, earn or spend, who, what for and an amount.` : '');
    },
  },
}).mount('#app');
