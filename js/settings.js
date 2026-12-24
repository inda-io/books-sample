Vue.createApp({
  data: () => ({ show: new URLSearchParams(location.search).get('show') || 'company', s: null, people: [], d: null, q: null, wrong: [], said: '', find: '', twin: '', names: api.states(), rates: [], gst: [], openers: [], tries: 0 }),
  computed: {
    title() {
      const t = { company: 'Company details', accounts: 'Bank accounts and cash', customers: 'Customers', suppliers: 'Suppliers', items: 'What you sell', gst: 'GST rates', people: 'Who can open the books' }[this.show];
      return !this.d || this.show === 'company' ? t : this.d.was || (this.d.id && this.was) || { accounts: 'New account', customers: 'New customer', suppliers: 'New supplier', items: 'New item', people: 'Add a person' }[this.show];
    },
    role() { return { customers: 'customer', suppliers: 'supplier' }[this.show] || ''; },
    states() { return Object.entries(this.names).sort((a, b) => a[1] < b[1] ? -1 : 1); },
    found() { const f = this.find.trim().toLowerCase(); return this.people.filter(p => (p.who + ' ' + p.gstin + ' ' + p.state).toLowerCase().includes(f)); },
    terms() { return [...new Set([0, 7, 15, 30, 45, 60, this.d.terms])].sort((a, b) => a - b); },
  },
  async created() { if (!['company', 'accounts', 'customers', 'suppliers', 'items', 'gst', 'people'].includes(this.show)) this.show = 'company'; await this.load(); },
  methods: {
    ...ui,
    async load() {
      this.s = await api.settings(); this.gst = await api.gstRates(); this.rates = (await api.lists()).rates;
      if (this.role) this.people = await api.people(this.role);
      if (this.show === 'people') this.openers = await api.openers();
      if (this.show === 'company') { this.d = this.s.company; await this.check(); }
    },
    why(field) { return (this.wrong.find(w => w[0] === field) || [])[1]; },
    async open(x) {
      this.wrong = []; this.said = ''; this.twin = '';
      if (this.show === 'accounts') { this.was = x && x.name; this.d = x ? { ...x, number: x.number || x.no, ifsc: x.ifsc || '', opening: ui.plain(x.opening) && (x.opening * (x.type === 'card' ? -1 : 1) < 0 ? '-' : '') + ui.plain(x.opening) } : { type: 'bank', name: '', number: '', ifsc: '', opening: '' }; }
      else if (this.show === 'people') this.d = { name: '', phone: '' };
      else if (this.role) this.d = await api.personForm(x && x.who);
      else this.d = x ? { ...x, was: x.what, price: ui.plain(x.price) } : { was: '', what: '', code: '', price: '', rate: 18 };
      scrollTo(0, 0); this.$nextTick(() => document.querySelector('.set input').focus());
    },
    back() { this.d = null; this.wrong = []; },
    async finish(r, said) {
      this.wrong = r.wrong || [];
      if (this.wrong.length) return this.$nextTick(() => { const b = document.querySelector('.bad input'); if (b) b.focus(); });
      this.d = null; await this.load(); this.said = said;
    },
    async check() { this.q = await api.companyCheck(this.d); if (this.wrong.length) this.wrong = this.q.wrong; },
    async saveCompany() { await this.finish(await api.saveCompany(this.d), 'Saved. New invoices will use these details.'); document.querySelector('.bar .name').textContent = api.company(); },
    async saveMoney() { await this.finish(await api.saveMoney(this.d), 'Saved.'); },
    async closeMoney() { await this.finish(await api.closeMoney(this.d.id, !this.d.closed), this.d.closed ? 'Reopened.' : 'Closed. Its history stays in your books.'); },
    async savePerson(join) { const r = await api.savePerson(this.d, this.role, join); if (r.twin) { this.twin = r.twin; return; } await this.finish(r, join ? 'Joined.' : 'Saved.'); },
    async separate(who) { await api.separate(who); await this.finish({}, `${who} is separate again.`); },
    async dropPerson() { await api.dropPerson(this.d.was); await this.finish({}, 'Removed.'); },
    async setRate(r, on) { const x = await api.setRate(r.rate, on); this.wrong = x.wrong ? [x.wrong] : []; this.said = x.wrong ? '' : `${r.rate}% is ${on ? 'on' : 'off'}.`; this.tries++; await this.load(); },
    async saveThing() { await this.finish(await api.saveThing(this.d.was, this.d), 'Saved. Invoices you’ve sent don’t change.'); },
    phone: p => /^\d{10}$/.test(p) ? p.slice(0, 5) + ' ' + p.slice(5) : p,
    async saveOpener() { const name = this.d.name.trim(); await this.finish(await api.addOpener(this.d), `${name} can open the books now.`); },
    async dropOpener(p) { await api.dropOpener(p.id); await this.finish({}, `${p.name} can no longer open the books.`); },
    async dropThing() { await api.dropThing(this.d.was); await this.finish({}, 'Removed. Invoices you’ve sent don’t change.'); },
  },
}).mount('#app');
