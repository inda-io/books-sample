/* A quote, proforma, sales order or purchase order: written, sent, and moved on to the next stage */
const ask = new URLSearchParams(location.search);
Vue.createApp({
  components: Papers.parts,
  data: () => ({ step: '', said: '', us: api.us(), names: api.states(), stages: api.stages(), lists: { customers: [], suppliers: [], things: [], cats: [], rates: [] }, d: null, q: null, tried: false, sending: false, message: '', e: null, at: 0 }),
  computed: {
    title() { const n = this.stages[this.d.stage].name; return this.q.rev > 1 ? `Change ${this.q.no}` : this.d.deal ? `${n} for ${this.d.who}` : `New ${n.toLowerCase()}`; },
    buy() { return this.e.side === 'buy'; }, last() { return this.e.docs[this.e.docs.length - 1]; }, doc() { return this.e.docs[this.at] || this.last; }, old() { return this.doc !== this.last; },
  },
  async created() {
    if (ask.has('id')) { await this.load(); if (this.e) { this.at = ask.has('doc') ? +ask.get('doc') : this.e.docs.length - 1; if (ask.has('sent')) this.said = 'Sent.'; } this.step = 'view'; return; }
    this.lists = await api.lists();
    this.d = await api.dealDraft({ id: ask.get('draft'), stage: ask.get('as') || ask.get('new'), deal: ask.get('deal'), copy: ask.get('copy') });
    await this.quote(); this.step = 'edit';
  },
  methods: {
    ...ui, ...Papers.draftFiles,
    async load() { this.e = await api.deal(ask.get('id')); },
    async quote() { this.q = await api.dealQuote(this.d); },
    async keep(sure) {
      if (sure !== true && !this.d.who && !this.d.lines.some(l => l.what || l.price)) return;
      await this.store(); this.said = 'Kept as a draft'; history.replaceState(null, '', 'deal.html?draft=' + this.d.id);
    },
    async become(stage) {
      if (stage !== 'invoice') { this.d.stage = stage; this.sending = false; await this.quote(); return this.d.id ? this.keep(true) : null; }
      if (!this.d.who && !this.d.lines.some(l => l.what || l.price) && !this.d.files.length) { location.href = 'invoices.html?new'; return; }
      delete this.d.stage; await this.keep(true); location.href = 'invoices.html?draft=' + this.d.id;
    },
    async leave() { await this.keep(); location.href = this.d.stage === 'purchase' ? 'bills.html?deals' : this.d.id ? 'invoices.html?drafts' : 'invoices.html?deals'; },
    async ask() { this.tried = true; await this.quote(); if (this.q.wrong.length) return; this.message = await api.dealMessage(this.d); this.sending = true; },
    async send({ how, address }) {
      await this.storing;
      if (how === 'email') this.d.person.email = address;
      const r = await api.sendDeal(this.d, how); if (r.wrong) { this.sending = false; return this.quote(); }
      location.replace(`deal.html?id=${r.id}&sent`);
    },
    /* after it is sent */
    earlier(x) { return this.e.docs.some(y => y.stage === x.stage && y.rev > x.rev); }, // a changed one; earlier stages are in the row at the top
    word(k) { return this.e.state === 'part' ? (k === 'bill' ? 'Add the next bill' : 'Invoice the rest') : k === 'bill' ? 'Add their bill' : 'Make ' + this.stages[k].name.toLowerCase(); },
    go(k) { return k === 'invoice' ? 'invoices.html?deal=' + this.e.id : k === 'bill' ? 'bills.html?deal=' + this.e.id : `deal.html?deal=${this.e.id}&as=${k}`; },
    pdf() { this.said = `${this.doc.no}.pdf downloads here in the real app. These sample screens don’t make the file.`; },
    async again() { this.message = await api.dealMessage(this.e); this.sending = true; },
    async resend({ how }) { await api.resendDeal(this.e.id, how); this.sending = false; await this.load(); this.said = 'Sent again.'; },
    async end(on) { await api.endDeal(this.e.id, on); await this.load(); this.said = on ? 'Closed. It is kept under finished ones.' : 'Open again.'; },
    async attach(n) { this.e.files = await api.attach(this.e.id, n); }, async detach(f) { this.e.files = await api.detach(this.e.id, f.id); }, async share(f, on) { this.e.files = await api.share(this.e.id, f.id, on); },
  },
}).mount('#app');
