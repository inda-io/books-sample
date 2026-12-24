/* The frame every page shares: _Layout.cshtml in the real app. Also the few display helpers. */
(function (g) {
  const pages = [['accounts.html', 'Accounts'], ['invoices.html', 'Invoices'], ['bills.html', 'Bills'], ['book.html', 'Book'], ['manage.html', 'Manage']];
  // The menu holds daily work only. Everything else lives under Manage, or under the page it belongs to.
  const under = { 'import.html': 'accounts.html', 'tax.html': 'manage.html', 'accountant.html': 'manage.html', 'settings.html': 'manage.html', 'close.html': 'manage.html', 'journals.html': 'manage.html', 'fix.html': 'manage.html' };
  const here = location.pathname.split('/').pop(), { period, addMonths, monthName } = Books, { first, last } = api.limits();
  const timeless = ['import.html', 'manage.html', 'settings.html', 'close.html', 'journals.html', 'fix.html'].includes(here);
  let key = new URLSearchParams(location.search).get('p');
  if (!/^\d{4}-(\d\d|Q[1-4]|FY)$/.test(key || '')) key = api.startPeriod();
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="sample">Sample screens with a made-up company. Nothing here is real. <button type="button" id="again">Start again</button></div>
    <header class="bar"><strong class="name">${api.company()}</strong><nav aria-label="Main">${pages.map(([h, t]) => `<a href="${h}"${h === (under[here] || here) ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></header>
    <div class="when"><button type="button" id="earlier" aria-label="Earlier"></button><select id="period" aria-label="Period"></select><button type="button" id="later" aria-label="Later"></button></div>`);
  document.querySelector('.bar .name').after(document.querySelector('.when'));
  document.getElementById('again').onclick = () => { api.reset(); location.reload(); };
  if (under[here] === 'manage.html') document.querySelector('main').insertAdjacentHTML('beforebegin', '<p class="up"><a href="manage.html">Back to Manage</a></p>');
  const $ = id => document.getElementById(id), reach = k => { const p = period(k); return p.to >= first && p.from <= last; };
  function choices() {
    const groups = { Months: [], Quarters: [], Years: [] };
    for (let m = last.slice(0, 7); m >= first.slice(0, 7); m = addMonths(m, -1)) groups.Months.push(m);
    const fy = d => +d.slice(0, 4) - (+d.slice(5, 7) < 4 ? 1 : 0);
    for (let y = fy(last); y >= fy(first); y--) { for (let q = 4; q; q--) if (reach(`${y}-Q${q}`)) groups.Quarters.push(`${y}-Q${q}`); groups.Years.push(`${y}-FY`); }
    return Object.entries(groups).map(([t, ks]) => `<optgroup label="${t}">${ks.map(k => `<option value="${k}">${k.endsWith('FY') ? 'Year ' : ''}${period(k).label}</option>`).join('')}</optgroup>`).join('');
  }
  $('period').innerHTML = choices();
  function show() {
    const p = period(key), url = new URL(location.href);
    $('period').value = key; $('earlier').disabled = !reach(p.prev); $('later').disabled = !reach(p.next);
    if (!timeless) url.searchParams.set('p', key); history.replaceState(null, '', url);
    document.querySelectorAll('.bar nav a').forEach(a => { a.search = '?p=' + key; });
  }
  if (timeless) document.querySelector('.when').hidden = true;
  const watchers = [];
  g.when = { get key() { return key; }, set(k) { key = k; show(); watchers.forEach(f => f(k)); }, watch(f) { watchers.push(f); } };
  $('period').onchange = () => g.when.set($('period').value);
  $('earlier').onclick = () => g.when.set(period(key).prev);
  $('later').onclick = () => g.when.set(period(key).next);
  show();
  const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
  /* When the books refuse something, every page says so the same way, and nothing has been saved. */
  function refused(e) {
    document.body.insertAdjacentHTML('beforeend', '<dialog class="sheet" aria-labelledby="refused"><div class="paper"><h2 id="refused"></h2><p></p><div class="acts"><button type="button" class="main">Back</button><a class="quiet" href="close.html">Reopen a month</a></div></div></dialog>');
    const box = document.body.lastElementChild; box.querySelector('h2').textContent = e.message + ', so this wasn’t saved.'; box.querySelector('p').textContent = e.more;
    box.querySelector('button').onclick = () => box.close(); box.onclose = () => box.remove(); box.showModal();
  }
  const make = Vue.createApp;
  Vue.createApp = (...a) => { const app = make(...a); app.config.errorHandler = (e, page) => { if (!e.refused) return console.error(e); refused(e); if (page) page.$forceUpdate(); }; return app; };
  g.ui = {
    // the rates turned on, plus the one already chosen here if it has been turned off since
    withRate: (list, now) => now === null || now === undefined || list.includes(now) ? list : [...list, now].sort((a, b) => a - b),
    money: (p, sign) => (p < 0 ? '−' : sign && p > 0 ? '+' : '') + Books.rs(Math.abs(p)),
    plain: p => p ? Books.rs(Math.abs(p)).slice(1) : '',
    day: d => day.format(new Date(d + 'T00:00')),
    paise: t => { const n = Number(String(t).replace(/[₹,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : 0; },
  };

  g.ui.long = d => Invoicing.long(d);
  g.ui.longDay = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  /* Where an invoice or bill stands, in a few words */
  g.ui.status = e => e.state === 'cancelled' ? 'Cancelled' : e.state === 'settled' ? 'Paid' : e.state === 'back' ? (e.kind === 'earn' ? 'You owe them a refund' : 'They owe you a refund') : e.state === 'advance' ? (e.kind === 'earn' ? 'Paid, with an advance' : 'Paid, with extra') : e.state === 'seen' ? `${g.ui.money(e.at.amt)} ${e.kind === 'earn' ? 'came in' : 'went out'} on ${g.ui.day(e.at.date)}`
    : e.state === 'late' ? `${e.late} ${e.late === 1 ? 'day' : 'days'} late` : e.late === 0 ? 'Due today' : `Due ${g.ui.day(e.due)}`;

  /* The invoice or bill, opened over any page */
  g.InvoiceSheet = {
    props: ['id'], emits: ['close'],
    data: () => ({ e: null, accounts: [] }),
    async mounted() { this.accounts = (await api.book(g.when.key)).accounts; this.e = await api.entry(this.id); await this.$nextTick(); this.$refs.box.showModal(); },
    methods: { ...g.ui, nameOf(id) { return this.accounts.find(a => a.id === id).name; } },
    template: `<dialog ref="box" class="sheet" @close="$emit('close')" @click.self="$refs.box.close()" aria-labelledby="sheet-title">
      <div v-if="e" class="paper">
        <button type="button" class="quiet shut" @click="$refs.box.close()">Close</button>
        <h2 id="sheet-title">{{ e.kind === 'earn' ? 'Invoice ' + e.no : 'Bill from ' + e.who }}</h2>
        <p>{{ e.kind === 'earn' ? 'To ' + e.who : 'For ' + e.what.toLowerCase() }}, {{ day(e.date) }}</p>
        <dl class="sums">
          <div><dt>{{ e.what }}</dt><dd>{{ money(e.base) }}</dd></div>
          <div v-if="e.gst"><dt>GST{{ e.rate ? ' ' + e.rate + '%' : '' }}</dt><dd>{{ money(e.gst) }}</dd></div>
          <div class="total"><dt>Total</dt><dd>{{ money(e.total) }}</dd></div>
        </dl>
        <h3>How it was settled</h3>
        <dl class="sums">
          <div v-for="a in e.adj" class="added"><dt>{{ a.label }}</dt><dd>{{ money(-a.amt) }}</dd></div>
          <div v-for="p in e.paid"><dt>{{ nameOf(p.acct) }}, {{ day(p.date) }}</dt><dd>{{ money(-p.amt) }}</dd></div>
          <div class="total" :class="{ clear: !e.balance }"><dt>{{ e.balance < 0 ? 'Paid extra or to be refunded' : e.balance ? 'Still due' : 'Settled' }}</dt><dd>{{ money(e.balance) }}</dd></div>
        </dl>
        <p v-if="e.expect" class="hint">{{ e.who }} usually deducts {{ e.expect.rate }}% TDS, so expect {{ money(e.expect.amt) }} in the bank.</p>
        <p class="acts" v-if="e.no || (e.kind === 'spend' && e.bill && e.what !== 'Salaries')"><a class="second" :href="(e.no ? 'invoices' : 'bills') + '.html?id=' + e.id">Open the full {{ e.no ? 'invoice' : 'bill' }}</a></p>
        <p v-if="e.kind === 'earn'" class="hint">The total and the GST never change after you send an invoice. TDS and fees only record how it was paid.</p>
      </div></dialog>`,
  };
})(globalThis);
