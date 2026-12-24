const ask = new URLSearchParams(location.search);
Vue.createApp({
  components: { Trail: Papers.parts.Trail, Files: Papers.parts.Files, TakeBack: Papers.parts.TakeBack },
  data: () => ({ step: '', key: when.key, all: null, show: 'unpaid', said: '', lists: { suppliers: [], cats: [], rates: [] }, d: null, q: null, first: {}, editing: '', tried: false, separate: false, shot: '', pdf: false, e: null, less: null, taking: null, whys: Papers.WHYS, finished: false }),
  computed: {
    openDeals() { return this.all.deals.filter(r => !r.over).length + this.all.drafts.length; },
    deals() { return this.all.deals.filter(r => this.finished || !r.over); },
    label() { return Books.period(this.key).label; },
    tds() { return this.e.adj.filter(a => a.type === 'tds').reduce((n, a) => n + a.amt, 0); },
    tdsDue() { return Invoicing.tdsDue(this.e.adj.find(a => a.type === 'tds').date.slice(0, 7)); },
  },
  async created() {
    if (ask.has('id')) { document.querySelector('.when').hidden = true; this.e = await api.paper(ask.get('id')); this.step = 'view'; if (ask.has('saved')) this.said = 'Saved.'; return; }
    if (['new', 'for', 'edit', 'deal'].some(k => ask.has(k))) {
      document.querySelector('.when').hidden = true;
      this.editing = ask.has('for') ? 'for' : ask.has('edit') ? 'edit' : '';
      this.lists = await api.lists(); this.d = await api.billForm(ask.get('for') || ask.get('edit'), ask.get('deal')); this.first = { who: this.d.who };
      await this.quote(); this.step = 'edit'; return;
    }
    when.watch(async k => { this.key = k; this.all = await api.bills(k); });
    this.all = await api.bills(this.key); this.step = 'list'; if (ask.has('deals')) this.show = 'deals'; if (ask.has('out')) this.said = 'Taken out of the books. It’s kept in the change log.';
  },
  methods: {
    ...ui,
    ...Papers.draftFiles,
    async attach(n) { this.e.files = await api.attach(this.e.id, n); }, async detach(f) { this.e.files = await api.detach(this.e.id, f.id); },
    who: e => e.who,
    async quote() { this.q = await api.billQuote(this.d); },
    bad(field) { return this.tried && this.q.wrong.some(w => w[0] === field); },
    async pickPerson() {
      const p = await api.person(this.d.who.trim()); if (p) this.d.who = p.who; // someone joined with another goes by the other's name
      this.d.person = p ? { gstin: p.gstin, state: p.state, address: p.address, email: p.email, pan: p.pan } : { ...this.d.person, gstin: '', pan: '' };
      if (p && !this.d.what && this.lists.cats.includes(p.last)) this.d.what = p.last;
      if (p && !this.d.parts[0].total && p.rate !== null && p.rate !== undefined) this.d.parts[0].rate = p.rate;
      await this.quote();
    },
    async pickWhat() { this.d.keep = this.d.claim = true; await this.quote(); },
    photo(f) { if (!f) return; if (this.shot) URL.revokeObjectURL(this.shot); this.shot = URL.createObjectURL(f); this.pdf = f.type === 'application/pdf'; this.d.file = f.name; },
    async save() {
      this.tried = true; await this.quote();
      if (this.q.wrong.length) return;
      const r = await api.saveBill(this.d);
      if (!r.wrong) location.replace(`bills.html?id=${r.id}&saved`);
    },
    async credit() { const r = await api.credit(this.e.id, ui.paise(this.less.amt), this.less.why, this.less.no); if (r.wrong) { this.less.wrong = r.wrong; return; } this.e = await api.paper(this.e.id); this.less = null; this.said = `Credit note ${r.no} added.`; },
    async takeBack(why) {
      const { kind, i } = this.taking, r = kind === 'cash' ? await api.undoCash(this.e.id, i, why) : kind === 'note' ? await api.undoNote(this.e.id, i, why) : await api.remove(this.e.id, why);
      if (r.wrong) { this.taking.wrong = r.wrong; return; }
      if (kind === 'bill' && !r.stays) { location.replace('bills.html?out'); return; }
      this.e = await api.paper(this.e.id); this.taking = null; this.said = kind === 'bill' ? 'Taken out of the books from today.' : kind === 'cash' ? 'The cash payment is taken back.' : 'The credit note is taken back.';
    },
    async cash() { const back = this.e.balance < 0; this.e = await api.payCash(this.e.id); this.said = back ? 'Added to your cash.' : 'Taken out of your cash.'; },
  },
}).mount('#app');
