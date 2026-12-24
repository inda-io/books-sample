Vue.createApp({
  data: () => ({ d: null, f: null, kind: 'Blank', wrong: [], said: '', head: null, kinds: {
    Blank: { rows: ['', ''], hint: '' }, Depreciation: { rows: ['Depreciation', 'Equipment'], hint: 'Depreciation for the year' },
    'A cost not billed yet': { rows: ['Audit and legal fees', 'Costs not billed yet'], back: true, hint: 'Audit fee for November' }, 'Paid in advance': { rows: ['Paid in advance', 'Software'], hint: 'Months of the yearly plan still to come' } } }),
  async created() { await this.load(); this.$nextTick(() => { const at = location.hash && document.getElementById(location.hash.slice(1)); if (at) at.scrollIntoView({ block: 'center' }); }); },
  computed: {
    dr() { return this.f.rows.reduce((n, r) => n + ui.paise(r.dr), 0); },
    cr() { return this.f.rows.reduce((n, r) => n + ui.paise(r.cr), 0); },
    off() { return this.dr - this.cr; },
  },
  methods: {
    ...ui,
    async load() { this.d = await api.journals(); },
    why(k) { return (this.wrong.find(w => w[0] === k) || [])[1]; },
    begin(kind = 'Blank') { const k = this.kinds[kind], had = this.f || {}; this.kind = kind; this.wrong = []; this.said = ''; this.f = { date: had.date || this.d.today, text: had.text || '', back: !!k.back, rows: k.rows.map(acct => ({ acct, dr: '', cr: '' })) }; this.grow(); },
    grow() { const last = this.f.rows[this.f.rows.length - 1]; if (last.acct && (last.dr || last.cr)) this.f.rows.push({ acct: '', dr: '', cr: '' }); },
    async post() {
      const r = await api.postJournal({ date: this.f.date, text: this.f.text, back: this.f.back, rows: this.f.rows.map(x => [x.acct, ui.paise(x.dr) - ui.paise(x.cr)]) });
      this.wrong = r.wrong || []; if (r.wrong) return;
      this.f = null; await this.load(); this.said = `Posted ${r.id}.`; scrollTo(0, 0);
    },
    async reverse(j) { const r = await api.reverseJournal(j.id); await this.load(); this.said = r.wrong ? r.wrong[0][1] : `${j.id} is reversed by ${r.id}.`; scrollTo(0, 0); },
    async addHead() { const r = await api.addHead(this.head.name, this.head.kind); if (r.wrong) { this.head.wrong = r.wrong[0][1]; return; } this.$refs.box.close(); await this.load(); this.said = `Added ${r.name}.`; },
  },
}).mount('#app');
