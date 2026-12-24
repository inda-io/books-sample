/* What comes before an invoice or a bill: quote, proforma, sales order, or a purchase order. Pure rules, part of the Domain project later.
   One deal moves forward through its stages and every stage is optional. Each stage sent keeps its own document and number.
   Nothing here touches the books: that starts with the invoice or the bill. What is left is always worked out, never stored. */
(function (g) {
  const B = g.Books, I = g.Invoicing;
  const STAGES = {
    quote: { name: 'Quote', no: 'QT-', side: 'sell' }, proforma: { name: 'Proforma', no: 'PI-', side: 'sell' }, order: { name: 'Sales order', no: 'SO-', side: 'sell' },
    purchase: { name: 'Purchase order', no: 'PO-', side: 'buy' }, invoice: { name: 'Invoice', side: 'sell' }, bill: { name: 'Bill', side: 'buy' } };
  const PATH = { sell: ['quote', 'proforma', 'order', 'invoice'], buy: ['purchase', 'bill'] };
  const deal = (s, id) => (s.deals || []).find(d => d.id === id), latest = d => d.docs[d.docs.length - 1], tidy = n => Math.round(n * 1e6) / 1e6;
  const nextNo = (s, stage) => { const pre = STAGES[stage].no; return pre + String(1 + Math.max(0, ...(s.deals || []).flatMap(d => d.docs).filter(x => x.stage === stage).map(x => +x.no.slice(pre.length)))).padStart(3, '0'); };
  const docName = x => x.no + (x.rev > 1 ? `, revision ${x.rev}` : '');

  /* A document before the invoice: the same lines and GST, without the rules only a tax invoice has. */
  function paper(s, d) {
    const q = I.invoice(s, { ...d, from: null }), buy = d.stage === 'purchase', own = d.deal && deal(s, d.deal), same = own && latest(own).stage === d.stage, wrong = q.wrong.filter(w => ['who', 'gstin', 'what', 'price', 'rate'].includes(w[0]) || (w[0] === 'state' && !buy));
    if (buy) wrong.forEach(w => { if (w[1] === 'Add what you sold and its price.') w[1] = 'Add what you are ordering and its price.'; });
    if (!d.date || d.date > s.today) wrong.push(['date', 'The date can’t be in the future.']);
    if (own && PATH[own.side].indexOf(d.stage) < PATH[own.side].indexOf(latest(own).stage)) wrong.push(['stage', `This is already a ${STAGES[latest(own).stage].name.toLowerCase()}. It can’t go back.`]);
    if (own && made(s, own).length) wrong.push(['stage', `There is already ${buy ? 'a bill' : 'an invoice'} from this, so it can’t change.`]);
    // Without the supplier's state we can't say which GST it is, only how much.
    const taxes = q.state || !q.taxes.length ? q.taxes : I.taxRows(q.real, true).map(t => ({ ...t, name: t.name.replace('IGST', 'GST') }));
    return { ...q, wrong, taxes, expect: null, no: same ? latest(own).no : nextNo(s, d.stage), rev: same ? latest(own).rev + 1 : 1, until: d.stage === 'quote' && d.date ? I.addDays(d.date, +d.valid || 15) : '', first: '' };
  }
  const cancelled = e => B.sum(e.adj.filter(a => a.type === 'credit'), a => a.amt) >= B.totalOf(e);
  const made = (s, d, but) => s.entries.filter(e => e.deal === d.id && e.id !== but && !cancelled(e)); // a cancelled invoice gives its share back
  /* What is still to be invoiced, line by line; or still to be billed, as an amount. */
  function left(s, d, but) {
    const x = latest(d), from = made(s, d, but);
    if (d.side === 'buy') { const total = Math.max(0, x.total - B.sum(from, e => B.totalOf(e) - B.sum(e.adj.filter(a => a.type === 'credit'), a => a.amt))); return { total, share: x.total ? total / x.total : 0 }; }
    const lines = x.items.map((i, of) => ({ of, qty: Math.max(0, tidy(i.qty - B.sum(from.flatMap(e => e.items || []).filter(y => y.of === of), y => y.qty))) }));
    return { lines, total: Math.round(B.sum(lines, l => { const i = x.items[l.of]; return (i.amt + i.gst) * l.qty / i.qty; })) };
  }
  function state(s, d) {
    const x = latest(d), n = made(s, d).length;
    return d.ended ? 'ended' : n && !left(s, d).total ? 'done' : n ? 'part' : x.stage === 'quote' && x.until < s.today ? 'expired' : 'open';
  }
  function send(s, d, how, x) {
    const q = paper(s, d); if (q.wrong.length) return { wrong: q.wrong };
    const side = STAGES[d.stage].side; s.deals ||= [];
    let it = d.deal && deal(s, d.deal);
    if (!it) s.deals.push(it = { id: (side === 'sell' ? 'S' : 'P') + (1 + Math.max(0, ...s.deals.map(o => +o.id.slice(1)))), side, who: x.who, docs: [], files: [], ended: '' });
    it.who = x.who; it.ended = '';
    it.docs.push({ stage: d.stage, no: q.no, rev: q.rev, date: d.date, until: q.until, by: d.by || '', ref: (d.ref || '').trim(), cat: d.cat || '', terms: +d.terms || 0, items: q.real, inter: q.inter, taxes: q.taxes, base: q.base, total: q.total, words: q.words, seller: x.seller, buyer: { ...x.buyer, state: q.state }, sent: [{ on: s.today, how }] });
    return { deal: it, no: docName(latest(it)) };
  }
  /* Open deals so there is something to look at. */
  function sample(s) {
    s.deals = [];
    const day = s.today;
    const put = (stage, date, who, lines, x = {}) => { s.today = date; const c = s.contacts[who], r = send(s, { stage, date, who, person: c, terms: c.terms ?? 15, valid: 15, lines, ...x }, 'email', { who, seller: B.seller(s), buyer: { name: who, ...c } }); if (r.wrong) throw new Error(r.wrong[0][1]); return r.deal; };
    const line = (what, code, qty, price) => ({ what, code, qty, price, rate: 18 }), file = (d, name, at, share) => d.files.push({ id: 'F' + (s.fileNo = (s.fileNo || 0) + 1), name, at, on: latest(d).date, share: !!share, sent: share ? at : '' });
    put('quote', '2026-11-12', 'Ritu Menon', [line('Website refresh', '9983', 1, '45000')]);
    const m = [line('Brand identity', '9983', 1, '300000'), line('Store signs', '9405', 4, '40000')], a = put('quote', '2026-11-20', 'Meghdoot Logistics', m); file(a, 'Sign sizes and colours.pdf', 'QT-002', true);
    put('order', '2026-12-01', 'Meghdoot Logistics', m, { deal: a.id, ref: 'ML/PO/118', by: '2027-01-15' }); file(a, 'Meghdoot order ML-PO-118.pdf', 'SO-001');
    const t = [line('Brand kit', '9983', 1, '50000')], c = put('quote', '2026-11-28', 'Tara Dental Clinic', t); put('proforma', '2026-12-03', 'Tara Dental Clinic', t, { deal: c.id });
    put('quote', '2026-12-04', 'Saffron Lane Retail', [line('Menu cards', '4911', 2, '39000')]);
    const p = put('purchase', '2026-12-02', 'Arun Prints', [line('Brochures, 16 pages', '4911', 2000, '14')], { cat: 'Printing', by: '2026-12-12' }); file(p, 'Brochure artwork.pdf', 'PO-001', true);
    s.today = day;
    return s;
  }
  g.Deals = { STAGES, PATH, deal, latest, nextNo, docName, paper, made, left, state, send, sample };
})(globalThis);
