const ask = new URLSearchParams(location.search);
Vue.createApp({
  components: Papers.parts,
  data: () => ({ step: '', key: when.key, all: null, show: 'unpaid', said: '', us: api.us(), names: api.states(), lists: { customers: [], things: [], rates: [] },
    finished: false, d: null, q: null, tried: false, sending: false, message: '', e: null, mode: '', taking: null, whys: Papers.WHYS, less: {}, cashNote: '' }),
  computed: {
    label() { return Books.period(this.key).label; },
    openDeals() { return this.all.deals.filter(r => !r.over).length; },
    deals() { return this.all.deals.filter(r => this.finished || !r.over); },
  },
  async created() {
    if (ask.has('id')) return this.open(ask.get('id'));
    if (['new', 'draft', 'copy', 'from', 'deal'].some(k => ask.has(k))) {
      document.querySelector('.when').hidden = true;
      this.lists = await api.lists();
      this.d = await api.draft({ id: ask.get('draft'), copy: ask.get('copy'), from: ask.get('from'), deal: ask.get('deal') });
      await this.quote(); this.step = 'edit'; return;
    }
    when.watch(async k => { this.key = k; this.all = await api.invoices(k); });
    this.all = await api.invoices(this.key); this.step = 'list'; if (ask.has('drafts')) { this.show = 'drafts'; this.said = 'Kept as a draft.'; } if (ask.has('deals')) this.show = 'deals';
  },
  methods: {
    ...ui,
    async open(id) { document.querySelector('.when').hidden = true; this.e = await api.paper(id); if (this.e) { this.message = await api.message(this.e); this.cashNote = api.cashNote(this.e.balance); } this.step = 'view'; if (ask.has('sent')) this.said = 'Sent. It’s in your book' + (this.e.balance ? ', and it counts as money owed to you.' : ', and already paid.'); },
    async drop(id) { await api.dropDraft(id); this.all = await api.invoices(this.key); this.said = 'Draft thrown away. No invoice number was used.'; },
    /* writing one */
    async quote() { this.q = await api.quote(this.d); },
    ...Papers.draftFiles,
    async keep(sure) {
      if (sure !== true && !this.d.who && !this.d.lines.some(l => l.what || l.price)) return;
      await this.store(); this.said = 'Kept as a draft';
      history.replaceState(null, '', 'invoices.html?draft=' + this.d.id);
    },
    /* The same lines under another heading. Nothing has a number yet, so it can still be any of them. */
    async become(stage) {
      if (stage === 'invoice') return;
      if (!this.d.who && !this.d.lines.some(l => l.what || l.price) && !this.d.files.length) { location.href = 'deal.html?new=' + stage; return; }
      this.d.stage = stage; await this.keep(true); location.href = 'deal.html?draft=' + this.d.id;
    },
    async leave() { await this.keep(); location.href = this.d.id ? 'invoices.html?drafts' : 'invoices.html'; },
    async ask() { this.tried = true; await this.quote(); if (this.q.wrong.length) return; this.message = await api.message(this.d); this.sending = true; },
    async send({ how, address }) {
      await this.storing;
      if (how === 'email') this.d.person.email = address;
      const r = await api.send(this.d, how);
      if (r.wrong) { this.sending = false; await this.quote(); return; }
      location.replace(`invoices.html?id=${r.id}&sent`);
    },
    /* after it is sent */
    async refresh(text) { this.e = await api.paper(this.e.id); this.message = await api.message(this.e); this.cashNote = api.cashNote(this.e.balance); this.mode = ''; this.said = text; },
    pdf() { this.said = `${this.e.no}.pdf downloads here in the real app. These sample screens don’t make the file.`; },
    async attach(n) { this.e.files = await api.attach(this.e.id, n); }, async detach(f) { this.e.files = await api.detach(this.e.id, f.id); }, async share(f, on) { this.e.files = await api.share(this.e.id, f.id, on); },
    async resend({ how }) { const late = this.e.state === 'late'; await api.resend(this.e.id, how); await this.refresh(late ? 'Reminder sent.' : 'Sent again.'); },
    async cash() { await api.payCash(this.e.id); await this.refresh('Added to your cash.'); },
    async takeBack(why) { const r = await api.undoCash(this.e.id, this.taking.i, why); if (r.wrong) { this.taking.wrong = r.wrong; return; } await this.refresh('The cash payment is taken back.'); },
    startCredit() { this.less = { amt: this.e.balance > 0 ? ui.plain(this.e.balance) : '', why: 'Sent by mistake', wrong: '' }; this.mode = 'credit'; },
    async credit() { const r = await api.credit(this.e.id, ui.paise(this.less.amt), this.less.why); if (r.wrong) { this.less.wrong = r.wrong; return; } await this.refresh(`Credit note ${r.no} made. Its GST comes off this month’s.`); },
  },
}).mount('#app');
