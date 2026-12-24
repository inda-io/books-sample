const ask = new URLSearchParams(location.search);
/* How it goes out. The same few choices for a new invoice, sending again and a reminder. */
const Sender = {
  props: ['to', 'text', 'button'], emits: ['send', 'back'],
  data() { return { how: this.to ? 'email' : 'whatsapp', address: this.to || '', words: this.text }; },
  template: `<form class="sender" @submit.prevent="$emit('send', { how, address })">
    <div class="tabs" role="group" aria-label="How to send it"><button type="button" v-for="[k, t] in [['email', 'Email'], ['whatsapp', 'WhatsApp'], ['self', 'By hand']]" :aria-pressed="how === k" @click="how = k">{{ t }}</button></div>
    <div class="fields" v-if="how === 'email'"><label>To<input type="email" v-model="address" required></label></div>
    <p v-if="how === 'self'">Print it or download the PDF on the next screen, and give it to them yourself.</p>
    <div class="fields" v-else><label>Message<textarea v-model="words"></textarea></label></div>
    <p class="hint" v-if="how !== 'self'">{{ how === 'email' ? 'The invoice goes with it as a PDF.' : 'A link to the invoice goes with it.' }} In these sample screens nothing is really sent.</p>
    <div class="acts"><button class="main">{{ button }}</button><button type="button" class="quiet" @click="$emit('back')">Back</button></div></form>`,
};
Vue.createApp({
  components: { Sender },
  data: () => ({ step: '', key: when.key, all: null, show: 'unpaid', said: '', us: api.us(), names: api.states(), lists: { customers: [], things: [], rates: [] },
    d: null, q: null, known: false, details: false, tried: false, sending: false, message: '', e: null, mode: '', less: {}, cashNote: '' }),
  computed: {
    label() { return Books.period(this.key).label; },
    states() { return Object.entries(this.names).sort((a, b) => a[1] < b[1] ? -1 : 1); },
    terms() { return [...new Set([7, 15, 30, 45, 60, this.d.terms])].filter(Boolean).sort((a, b) => a - b); },
  },
  async created() {
    if (ask.has('id')) return this.open(ask.get('id'));
    if (['new', 'draft', 'copy', 'from'].some(k => ask.has(k))) {
      document.querySelector('.when').hidden = true;
      this.lists = await api.lists();
      this.d = await api.draft({ id: ask.get('draft'), copy: ask.get('copy'), from: ask.get('from') });
      this.known = !!(await api.person(this.d.who));
      await this.quote(); this.step = 'edit'; return;
    }
    when.watch(async k => { this.key = k; this.all = await api.invoices(k); });
    this.all = await api.invoices(this.key); this.step = 'list'; if (ask.has('drafts')) { this.show = 'drafts'; this.said = 'Kept as a draft.'; }
  },
  methods: {
    ...ui,
    async open(id) { document.querySelector('.when').hidden = true; this.e = await api.paper(id); if (this.e) { this.message = await api.message(this.e); this.cashNote = api.cashNote(this.e.balance); } this.step = 'view'; if (ask.has('sent')) this.said = 'Sent. It’s in your book' + (this.e.balance ? ', and it counts as money owed to you.' : ', and already paid.'); },
    async drop(id) { await api.dropDraft(id); this.all = await api.invoices(this.key); this.said = 'Draft thrown away. No invoice number was used.'; },
    /* writing one */
    async quote() { this.q = await api.quote(this.d); },
    bad(field) { return this.tried && this.q.wrong.some(w => w[0] === field); },
    async pickPerson() {
      const p = await api.person(this.d.who.trim());
      if (p || this.known) this.d.person = p ? { gstin: p.gstin, state: p.state, address: p.address, email: p.email, pan: p.pan } : { gstin: '', state: '', address: '', email: '' };
      if (p) this.d.terms = p.terms;
      this.known = !!p; this.details = false; await this.quote();
    },
    async pickThing(l) { const t = this.lists.things.find(x => Invoicing.same(x.what, l.what)); if (t) { l.code ||= t.code; if (!l.price) { l.price = ui.plain(t.price); l.rate = t.rate; } await this.quote(); } },
    async addLine() { this.d.lines.push({ what: '', code: '', qty: 1, price: '', rate: 18 }); await this.quote(); this.$nextTick(() => [...document.querySelectorAll('.item input[list]')].pop().focus()); },
    async keep() {
      if (!this.d.who && !this.d.lines.some(l => l.what || l.price)) return;
      this.d.id = await api.saveDraft(this.d); this.said = 'Kept as a draft';
      history.replaceState(null, '', 'invoices.html?draft=' + this.d.id);
    },
    async leave() { await this.keep(); location.href = this.d.id ? 'invoices.html?drafts' : 'invoices.html'; },
    async ask() { this.tried = true; await this.quote(); if (this.q.wrong.length) { this.details ||= this.q.wrong.some(w => ['gstin', 'state', 'address'].includes(w[0])); return; } this.message = await api.message(this.d); this.sending = true; },
    async send({ how, address }) {
      if (how === 'email') this.d.person.email = address;
      const r = await api.send(this.d, how);
      if (r.wrong) { this.sending = false; await this.quote(); return; }
      location.replace(`invoices.html?id=${r.id}&sent`);
    },
    /* after it is sent */
    async refresh(text) { this.e = await api.paper(this.e.id); this.message = await api.message(this.e); this.cashNote = api.cashNote(this.e.balance); this.mode = ''; this.said = text; },
    print() { window.print(); },
    pdf() { this.said = `${this.e.no}.pdf downloads here in the real app. These sample screens don’t make the file.`; },
    async resend({ how }) { const late = this.e.state === 'late'; await api.resend(this.e.id, how); await this.refresh(late ? 'Reminder sent.' : 'Sent again.'); },
    async cash() { await api.payCash(this.e.id); await this.refresh('Added to your cash.'); },
    startCredit() { this.less = { amt: this.e.balance > 0 ? ui.plain(this.e.balance) : '', why: 'Sent by mistake', wrong: '' }; this.mode = 'credit'; },
    async credit() { const r = await api.credit(this.e.id, ui.paise(this.less.amt), this.less.why); if (r.wrong) { this.less.wrong = r.wrong; return; } await this.refresh(`Credit note ${r.no} made. Its GST comes off this month’s.`); },
  },
}).mount('#app');
