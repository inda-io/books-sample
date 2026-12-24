/* The pieces invoices, bills, quotes and orders share. A stage only changes the template: its title, the facts at the top and the foot. */
(function (g) {
  const fact = (name, date) => date ? [[name, ui.longDay(date)]] : [];
  const TEMPLATES = {
    quote: { title: 'Quotation', no: 'Quote', facts: x => fact('Open until', x.until), foot: 'sign' },
    proforma: { title: 'Proforma invoice', no: 'Proforma', facts: () => [], foot: 'pay', small: 'This is not a tax invoice. The tax invoice follows.' },
    order: { title: 'Sales order', no: 'Order', facts: x => [...(x.ref ? [['Your order', x.ref]] : []), ...fact('Deliver by', x.by)], foot: 'sign' },
    purchase: { title: 'Purchase order', no: 'Order', facts: x => fact('Needed by', x.by), foot: 'sign', small: 'Please write this order number on your bill.' },
    invoice: { title: 'Tax invoice', no: 'Invoice', facts: x => [...(x.ref ? [['Your order', x.ref]] : []), ...fact('Pay by', x.due)], foot: 'pay' },
  };
  /* One document, ready to send, print or save */
  const Paper = {
    props: ['x', 'stage'], computed: { t() { return TEMPLATES[this.stage]; } }, methods: { ...ui },
    template: `<article class="doc">
      <div class="from"><div><strong>{{ x.seller.name }}</strong><span>{{ x.seller.address }}</span><span>GST number {{ x.seller.gstin }}</span></div><h2>{{ t.title }}</h2></div>
      <div class="to"><div><small>{{ stage === 'purchase' ? 'To' : 'For' }}</small><strong>{{ x.buyer.name || x.who }}</strong><span>{{ x.buyer.address }}</span><span v-if="x.buyer.gstin">GST number {{ x.buyer.gstin }}</span><span v-if="x.stateName && stage !== 'purchase'">Place of supply: {{ x.stateName }}</span></div>
        <dl class="facts"><div><dt>{{ t.no }}</dt><dd>{{ x.no }}</dd></div><div v-if="x.rev > 1"><dt>Revision</dt><dd>{{ x.rev }}</dd></div><div><dt>Date</dt><dd>{{ longDay(x.date) }}</dd></div><div v-for="[k, v] in t.facts(x)"><dt>{{ k }}</dt><dd>{{ v }}</dd></div></dl></div>
      <table class="lines-table"><thead><tr><th>What</th><th>HSN or SAC</th><th class="n">Quantity</th><th class="n">Price each</th><th class="n">GST</th><th class="n">Amount</th></tr></thead><tbody>
        <tr v-for="i in x.items"><td>{{ i.what }}</td><td data-label="HSN or SAC">{{ i.code }}</td><td class="n" data-label="Quantity">{{ i.qty }}</td><td class="n" data-label="Price">{{ money(i.price) }}</td><td class="n" data-label="GST">{{ i.rate }}%</td><td class="n amt">{{ money(i.amt) }}</td></tr></tbody></table>
      <dl class="sums"><div><dt>Before GST</dt><dd>{{ money(x.base) }}</dd></div><div v-for="t in x.taxes"><dt>{{ t.name }}</dt><dd>{{ money(t.amt) }}</dd></div><div class="total"><dt>Total</dt><dd>{{ money(x.total) }}</dd></div></dl>
      <p class="words">{{ x.words }}</p><p class="words" v-if="t.small">{{ t.small }}</p>
      <div class="foot"><div><template v-if="t.foot === 'pay'"><small>Pay to</small><span v-if="x.seller.upi">UPI {{ x.seller.upi }}</span><span v-if="x.seller.bank">Account {{ x.seller.bank }}<template v-if="x.seller.ifsc">, IFSC {{ x.seller.ifsc }}</template></span></template></div><div class="sign"><span>For {{ x.seller.name }}</span><small>Authorised signatory</small></div></div>
    </article>`,
  };
  /* The same document while it is being written */
  const Writer = {
    props: ['d', 'q', 'us', 'lists', 'names', 'tried'], emits: ['quote', 'keep'],
    data: () => ({ known: false, details: false }),
    computed: {
      stage() { return this.d.stage || 'invoice'; }, t() { return TEMPLATES[this.stage]; }, buy() { return this.stage === 'purchase'; },
      states() { return Object.entries(this.names).sort((a, b) => a[1] < b[1] ? -1 : 1); },
      terms() { return [...new Set([7, 15, 30, 45, 60, this.d.terms])].filter(Boolean).sort((a, b) => a - b); },
      open() { return !this.known || this.details || ['gstin', 'state', 'address'].some(this.bad); },
    },
    async created() { this.known = !!(await api.person(this.d.who)); },
    methods: {
      ...ui,
      bad(field) { return this.tried && this.q.wrong.some(w => w[0] === field); },
      async pickPerson() {
        const p = await api.person(this.d.who.trim());
        if (p || this.known) this.d.person = p ? { gstin: p.gstin, state: p.state, address: p.address, email: p.email, pan: p.pan } : { gstin: '', state: '', address: '', email: '' };
        if (p) this.d.terms = p.terms;
        if (p && this.buy && !this.d.cat && this.lists.cats.includes(p.last)) this.d.cat = p.last;
        this.known = !!p; this.details = false; this.$emit('quote'); this.$emit('keep');
      },
      pickThing(l) { const t = !this.buy && this.lists.things.find(x => Invoicing.same(x.what, l.what)); if (t) { l.code ||= t.code; if (!l.price) { l.price = ui.plain(t.price); l.rate = t.rate; } this.$emit('quote'); } },
      add() { this.d.lines.push({ what: '', code: '', qty: 1, price: '', rate: 18 }); this.$emit('quote'); setTimeout(() => [...document.querySelectorAll('.item .thing')].pop().focus(), 50); },
      drop(i) { this.d.lines.splice(i, 1); this.$emit('quote'); this.$emit('keep'); },
    },
    template: `<form class="doc" @submit.prevent @change="$emit('keep')" :aria-label="t.title">
      <div class="from"><div><strong>{{ us.name }}</strong><span>{{ us.address }}</span><span>GST number {{ us.gstin }}</span></div><h2>{{ t.title }}</h2></div>
      <div class="fields top">
        <label :class="{ bad: bad('who') }">{{ buy ? 'To' : 'For' }}<input v-model="d.who" list="people" :placeholder="buy ? 'Supplier’s name' : 'Customer’s name'" @input="$emit('quote')" @change="pickPerson"></label>
        <label :class="{ bad: bad('date') }">Date<input type="date" v-model="d.date" :min="q.first" @input="$emit('quote')"></label>
        <label v-if="stage === 'quote'">Open for<select v-model.number="d.valid" @change="$emit('quote')"><option v-for="n in [7, 15, 30, 60]" :value="n">{{ n }} days</option></select></label>
        <label v-if="stage === 'invoice'">Pay within<select v-model.number="d.terms" @change="$emit('quote')"><option :value="0">Straight away</option><option v-for="n in terms" :value="n">{{ n }} days</option></select></label>
        <label v-if="stage === 'order' || (stage === 'invoice' && d.deal)">Their order number, if any<input v-model="d.ref"></label>
        <label v-if="stage === 'order' || buy">{{ buy ? 'Needed by' : 'Deliver by' }}<input type="date" v-model="d.by"></label>
        <label v-if="buy">What for?<select v-model="d.cat"><option value="">Choose</option><option v-for="c in lists.cats">{{ c }}</option></select></label>
      </div>
      <template v-if="d.who">
        <p class="known" v-if="!open">{{ [d.person.address, d.person.gstin ? 'GST number ' + d.person.gstin : 'Not registered for GST'].filter(Boolean).join('. ') }} <button type="button" class="quiet" @click="details = true">Change</button></p>
        <div class="fields" v-else>
          <label :class="{ bad: bad('gstin') }">Their GST number, if they have one<input v-model="d.person.gstin" maxlength="20" autocapitalize="characters" @input="$emit('quote')"></label>
          <label v-if="!d.person.gstin" :class="{ bad: bad('state') }">Their state<select v-model="d.person.state" @change="$emit('quote')"><option value="" disabled>Choose a state</option><option v-for="[k, n] in states" :value="k">{{ n }}</option></select></label>
          <label v-else>Their state<input disabled :value="q.state ? names[q.state] : 'From the GST number'"></label>
          <label :class="{ bad: bad('address') }">Address<input v-model="d.person.address" @input="$emit('quote')"></label>
          <label>Email<input type="email" v-model="d.person.email"></label>
        </div>
      </template>
      <div class="items">
        <div class="item names" aria-hidden="true"><span>{{ buy ? 'What you are ordering' : 'What you sell' }}</span><span>HSN or SAC</span><span class="n">Quantity</span><span class="n">Price each</span><span>GST</span><span class="n">Amount</span><span></span></div>
        <div class="item" v-for="(l, i) in d.lines">
          <label :class="{ bad: bad('what') && !l.what }"><span>{{ buy ? 'What you are ordering' : 'What you sell' }}</span><input class="thing" v-model="l.what" :list="buy ? null : 'things'" placeholder="Such as Brochure design" @input="$emit('quote')" @change="pickThing(l)"></label>
          <label :class="{ bad: bad('code') && !l.code }"><span>HSN or SAC</span><input v-model="l.code" inputmode="numeric" maxlength="8" @input="$emit('quote')"></label>
          <label><span>Quantity</span><input class="n" v-model="l.qty" inputmode="decimal" @input="$emit('quote')"></label>
          <label :class="{ bad: bad('price') && !l.price }"><span>Price each</span><input class="n" v-model="l.price" inputmode="decimal" placeholder="0" @input="$emit('quote')"></label>
          <label><span>GST</span><select v-model.number="l.rate" @change="$emit('quote')"><option v-for="n in withRate(lists.rates, l.rate)" :value="n">{{ n }}%</option></select></label>
          <b class="n">{{ money(q.items[i] ? q.items[i].amt : 0) }}</b>
          <button type="button" class="quiet" :disabled="d.lines.length === 1" :aria-label="'Remove line ' + (i + 1)" @click="drop(i)">Remove</button>
        </div>
      </div>
      <button type="button" class="quiet" @click="add">Add a line</button>
      <dl class="sums"><div><dt>Before GST</dt><dd>{{ money(q.base) }}</dd></div><div v-for="t in q.taxes"><dt>{{ t.name }}</dt><dd>{{ money(t.amt) }}</dd></div><div class="total"><dt>Total</dt><dd>{{ money(q.total) }}</dd></div></dl>
      <datalist id="people"><option v-for="c in buy ? lists.suppliers : lists.customers" :value="c"></option></datalist>
      <datalist id="things"><option v-for="t in lists.things" :value="t.what"></option></datalist>
    </form>`,
  };
  /* How it goes out. The same few choices the first time, again, and as a reminder. */
  const Sender = {
    props: ['to', 'text', 'button', 'files'], emits: ['send', 'back'],
    data() { return { how: this.to ? 'email' : 'whatsapp', address: this.to || '', words: this.text }; },
    computed: { along() { return (this.files || []).filter(f => f.share).map(f => f.name); } },
    template: `<form class="sender" @submit.prevent="$emit('send', { how, address })">
      <div class="tabs" role="group" aria-label="How to send it"><button type="button" v-for="[k, t] in [['email', 'Email'], ['whatsapp', 'WhatsApp'], ['self', 'By hand']]" :aria-pressed="how === k" @click="how = k">{{ t }}</button></div>
      <div class="fields" v-if="how === 'email'"><label>To<input type="email" v-model="address" required></label></div>
      <p v-if="how === 'self'">Print it or download the PDF on the next screen, and give it to them yourself.</p>
      <div class="fields" v-else><label>Message<textarea v-model="words"></textarea></label></div>
      <p v-if="along.length">Goes with it: {{ along.join(', ') }}.</p>
      <p class="hint" v-if="how !== 'self'">{{ how === 'email' ? 'The document goes with it as a PDF.' : 'A link to the document goes with it.' }} In these sample screens nothing is really sent.</p>
      <div class="acts"><button class="main">{{ button }}</button><button type="button" class="quiet" @click="$emit('back')">Back</button></div></form>`,
  };
  /* Print and PDF */
  const Outputs = { emits: ['pdf'], methods: { print() { window.print(); } }, template: `<span class="outputs"><button type="button" class="second icon" title="Print" aria-label="Print" @click="print"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3h10v5M7 17H3.5V8h17v9H17M7 13.5h10V21H7z"/></svg></button><button type="button" class="second icon" title="Download PDF" aria-label="Download PDF" @click="$emit('pdf')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10V2.5h9.5L19 7v3M14 2.5V7.5h5M5 20v1.5h14V20"/><text x="12" y="18" text-anchor="middle">PDF</text></svg></button></span>` };
  /* The way from quote to invoice, or from purchase order to bill. Stages that were skipped stay quiet. */
  const Trail = {
    props: ['steps', 'deal', 'at'],
    template: `<ol class="trail noprint" aria-label="Stages"><li v-for="t in steps" :class="{ done: t.no || t.made.length }"><span>{{ t.name }}</span>
      <template v-if="t.no"><b v-if="at === t.no" aria-current="step">{{ t.no }}</b><a v-else :href="'deal.html?id=' + deal + '&doc=' + t.doc">{{ t.no }}</a></template>
      <template v-for="m in t.made"><b v-if="at === m.id" aria-current="step">{{ m.no }}</b><a v-else :href="(t.stage === 'bill' ? 'bills' : 'invoices') + '.html?id=' + m.id">{{ m.no }}</a></template></li></ol>`,
  };
  /* Other documents kept with it. The sample keeps only their names. */
  const Files = {
    props: ['files', 'here', 'sends'], emits: ['add', 'remove', 'share'],
    methods: { pick(ev) { const n = [...ev.target.files].map(f => f.name); ev.target.value = ''; if (n.length) this.$emit('add', n); }, from(f) { return f.at && f.at !== this.here ? `Added with ${f.at}. ` : ''; } },
    template: `<section class="attached"><h3>Attachments</h3>
      <ul v-if="files.length"><li v-for="f in files" :key="f.id"><b>{{ f.name }}</b>
        <small>{{ from(f) }}{{ f.sent ? 'Sent to them with ' + f.sent + '.' : f.share ? '' : 'Only you can see it.' }}</small>
        <span v-if="f.own !== false && !f.sent"><label class="check" v-if="sends"><input type="checkbox" :checked="f.share" @change="$emit('share', f, $event.target.checked)"> Send it along</label><button type="button" class="quiet" :aria-label="'Remove ' + f.name" @click="$emit('remove', f)">Remove</button></span></li></ul>
      <input type="file" id="attach" class="hide" multiple @change="pick"><label for="attach" class="second">Attach a document</label></section>`,
  };
  /* Taking back a payment, a credit note or a bill. Always asks why. */
  const TakeBack = {
    props: ['title', 'whys', 'button', 'wrong'], emits: ['go', 'back'], data() { return { why: this.whys[0] }; }, mounted() { this.$el.scrollIntoView({ block: 'nearest' }); }, // it may open below what a phone shows
    template: `<form class="ask-box" @submit.prevent="$emit('go', why)"><p><strong>{{ title }}</strong></p><p><slot></slot></p>
      <div class="fields"><label>Why<select v-model="why"><option v-for="w in whys">{{ w }}</option></select></label></div>
      <p class="trouble" role="alert" v-if="wrong">{{ wrong }}</p><div class="acts"><button class="main">{{ button }}</button><button type="button" class="quiet" @click="$emit('back')">Back</button></div></form>`,
  };
  const WHYS = { cash: ['It wasn’t paid', 'Wrong amount', 'Added twice'], note: ['Wrong amount', 'It was for another bill', 'Added twice'], bill: ['Added twice', 'It isn’t our bill', 'Wrong details'] };
  /* Attachments of something not sent or saved yet live on the draft itself */
  const draftFiles = {
    // One save at a time, so two quick changes never make two drafts.
    store() { return this.storing = (this.storing || Promise.resolve()).then(async () => { this.d.id = await api.saveDraft(this.d); }); },
    async addFiles(names) { this.d.files.push(...await api.newFiles(names)); if (this.keep) this.keep(true); },
    dropFile(f) { this.d.files = this.d.files.filter(x => x.id !== f.id); if (this.keep) this.keep(); },
    shareFile(f, on) { this.d.files.find(x => x.id === f.id).share = on; if (this.keep) this.keep(); },
  };
  g.Papers = { TEMPLATES, WHYS, draftFiles, parts: { TakeBack, Paper, Writer, Sender, Outputs, Trail, Files } };
})(window);
