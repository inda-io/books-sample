/* Rules for invoices and bills: GST numbers, tax on each line, TDS on what you pay. Pure rules, part of the Domain project later.
   Limits and rates are dated data, so a change in the law is a new row and old bills keep their old rules. A CA must check them. */
(function (g) {
  const B = g.Books, rs = B.rs;
  const STATES = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh' };
  const r = n => n * 100;
  const TDS = [{ from: '2026-04-01', on: {
    Rent: { rate: 10, month: r(50000) },
    Freelancers: { rate: 10, year: r(50000) },
    Printing: { rate: 2, person: 1, once: r(30000), year: r(100000) }, // work done under a contract
  } }];
  const CASH = { pay: r(10000), take: r(200000) };
  // Every GST rate a company could need. Each company turns on its own; 0 is always there. A CA must check the list.
  const GST_RATES = [
    { rate: 0.1, use: 'Goods sold to an exporter' }, { rate: 0.25, use: 'Rough diamonds and other uncut stones' }, { rate: 1, use: 'Affordable homes' }, { rate: 1.5, use: 'Cut and polished diamonds' },
    { rate: 3, use: 'Gold, silver and jewellery' }, { rate: 5, use: 'Everyday goods and some services' }, { rate: 6, use: 'Bricks, under a special scheme' }, { rate: 7.5, use: 'Some home building' },
    { rate: 12, use: 'Ended for most things on 21 September 2025' }, { rate: 18, use: 'Most goods and services' }, { rate: 28, use: 'Ended for most things on 21 September 2025' }, { rate: 40, use: 'Luxury goods, aerated drinks and tobacco' }];
  const ratesOn = s => [0, ...s.us.gst].sort((a, b) => a - b);
  const offRate = (s, items, had = []) => items.map(i => i.rate).find(r => !ratesOn(s).includes(r) && !had.includes(r));
  const offText = r => `GST ${r}% isn’t turned on. Turn it on under Manage, GST rates, or choose another.`;
  const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const year = d => B.period(`${+d.slice(0, 4) - (+d.slice(5, 7) < 4 ? 1 : 0)}-FY`);
  const paise = t => { const n = Number(String(t ?? '').replace(/[₹,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
  const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

  /* ---- a GST number holds the state, the PAN and a check letter ---- */
  function checkLetter(body) {
    const set = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const t = [...body].reduce((n, c, i) => { const p = set.indexOf(c) * (i % 2 + 1); return n + Math.floor(p / 36) + p % 36; }, 0);
    return set[(36 - t % 36) % 36];
  }
  function gstNumber(text) {
    const t = (text || '').toUpperCase().replace(/\s/g, '');
    if (!t) return { none: true };
    if (t.length !== 15) return { wrong: `A GST number has 15 characters. This has ${t.length}.` };
    if (!/^\d\d[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(t) || !STATES[t.slice(0, 2)] || checkLetter(t.slice(0, 14)) !== t[14]) return { wrong: 'This GST number isn’t valid. Check it for a typing mistake.' };
    return { value: t, state: t.slice(0, 2), pan: t.slice(2, 12) };
  }
  const isPerson = c => /^[A-Z]{3}[PH]/.test((c.gstin || '').slice(2, 12) || c.pan || '');

  /* ---- words, as an invoice needs them ---- */
  function words(p) {
    const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    const two = n => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
    const say = n => [[1e7, 'crore'], [1e5, 'lakh'], [1000, 'thousand'], [100, 'hundred']].reduce(([t, left], [v, w]) => left >= v ? [`${t}${say(Math.floor(left / v))} ${w} `, left % v] : [t, left], ['', n]).reduce((t, left) => t + two(left)).trim();
    const rupees = Math.floor(p / 100), rest = p % 100, t = `${rupees ? say(rupees) : 'zero'} ${rupees === 1 ? 'rupee' : 'rupees'}${rest ? ` and ${two(rest)} paise` : ''} only`;
    return t[0].toUpperCase() + t.slice(1);
  }

  /* ---- an invoice ---- */
  // CGST and SGST are each half and must be equal, so GST within the state is always an even number of paise.
  const tax = (base, rate, inter) => inter ? Math.round(base * rate / 100) : 2 * Math.round(base * rate / 200);
  const blank = l => !(l.what || '').trim() && !paise(l.price);
  function taxRows(items, inter) {
    const by = {};
    items.forEach(i => { if (i.gst) by[i.rate] = (by[i.rate] || 0) + i.gst; });
    return Object.entries(by).flatMap(([rate, amt]) => inter ? [{ name: `IGST ${rate}%`, amt }] : ['CGST', 'SGST'].map(h => ({ name: `${h} ${rate / 2}%`, amt: amt / 2 })));
  }
  const used = (s, prefix) => Math.max(0, ...s.entries.filter(e => (e.no || '').startsWith(prefix) && /^\d+$/.test(e.no.slice(prefix.length))).map(e => +e.no.slice(prefix.length)));
  function nextNumber(s) { return s.us.prefix + String(Math.max(1 + used(s, s.us.prefix), s.us.next || 1)).padStart(3, '0'); }
  function nextNote(s) { return 'CN-' + String(1 + Math.max(s.notes || 0, ...s.entries.flatMap(e => e.adj.map(a => +(/^CN-(\d+)$/.exec(a.no) || [0, 0])[1])))).padStart(3, '0'); }
  // Numbers run in date order, so a new invoice can't be dated before the last one sent.
  const earliest = s => s.entries.reduce((d, e) => e.no && e.date > d ? e.date : d, s.start);
  function invoice(s, d) {
    const p = d.person || {}, gst = gstNumber(p.gstin), state = gst.state || p.state || '', inter = !!state && state !== s.us.state, wrong = [];
    const items = d.lines.map(l => { const amt = Math.round((Number(l.qty) || 0) * paise(l.price)); return { what: (l.what || '').trim(), code: (l.code || '').trim(), qty: Number(l.qty) || 0, price: paise(l.price), rate: +l.rate, amt, gst: tax(amt, +l.rate, inter), ...(l.of === undefined ? {} : { of: l.of }) }; }); // of: which line of the order this invoices
    const real = items.filter((_, i) => !blank(d.lines[i])), base = B.sum(real, i => i.amt), total = base + B.sum(real, i => i.gst);
    if (!(d.who || '').trim()) wrong.push(['who', 'Say who it is for.']);
    if (gst.wrong) wrong.push(['gstin', gst.wrong]);
    if (d.who && !state) wrong.push(['state', 'Add their GST number, or choose their state. It decides the kind of GST.']);
    if (d.who && gst.value && !(p.address || '').trim()) wrong.push(['address', 'Add their address. A GST invoice needs it.']);
    if (!real.length) wrong.push(['what', 'Add what you sold and its price.']);
    if (real.some(i => !i.what)) wrong.push(['what', 'Say what each line is for.']);
    if (real.some(i => i.amt <= 0)) wrong.push(['price', 'Each line needs a quantity and a price above zero.']);
    const off = offRate(s, real); if (off !== undefined) wrong.push(['rate', offText(off)]);
    if (gst.value && real.some(i => !/^(\d{4}|\d{6}|\d{8})$/.test(i.code))) wrong.push(['code', 'Add the HSN or SAC code to each line, with 4, 6 or 8 digits. Businesses need it on their invoice.']);
    if (!d.date || d.date > s.today) wrong.push(['date', 'The date can’t be in the future.']);
    else if (d.date < earliest(s)) wrong.push(['date', `The date can’t be before your last invoice, on ${long(earliest(s))}. Numbers have to run in date order.`]);
    else if (B.isClosed(s, d.date)) wrong.push(['date', `${B.monthName(d.date.slice(0, 7))} is closed. Choose a date in an open month.`]);
    const from = d.from && B.entry(s, d.from);
    if (from && B.paidOf(from) && total !== B.totalOf(from)) wrong.push(['price', `${rs(B.totalOf(from))} is already recorded as received for this, so the total has to be the same.`]);
    const rate = (s.contacts[B.person(s, (d.who || '').trim())] || {}).tds, due = d.date ? addDays(d.date, +d.terms || 0) : '';
    return { items, real, base, total, inter, state, taxes: taxRows(real, inter), wrong, words: words(total), due, no: nextNumber(s), first: B.isClosed(s, earliest(s)) ? B.addMonths(s.closed, 1) + '-01' : earliest(s), expect: rate && total ? { rate, tds: Math.round(base * rate / 100), amt: total - Math.round(base * rate / 100) } : null, gstWrong: gst.wrong || '' };
  }

  /* ---- a bill: the owner types the total printed on it, and the rest is worked out ---- */
  const long = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  const tdsDue = month => month.endsWith('-03') ? `${month.slice(0, 4)}-04-30` : B.addMonths(month, 1) + '-07';
  const sameWho = (s, a, b) => same(B.person(s, a), B.person(s, b));
  function tdsOn(s, { who, what, date, base, id, person }) {
    const set = TDS.filter(t => t.from <= date).pop(), rule = set && set.on[what];
    if (!rule || !base) return null;
    const rate = rule.person && isPerson(person) ? rule.person : rule.rate, span = rule.month ? B.period(date.slice(0, 7)) : year(date), limit = rule.month || rule.year, when = rule.month ? 'this month' : 'this year';
    const before = s.entries.filter(e => e.kind === 'spend' && !e.gone && e.id !== id && e.what === what && sameWho(s, e.who, who) && e.date >= span.from && e.date <= date);
    const billed = B.sum(before, e => e.base), kept = B.sum(before, e => B.sum(e.adj.filter(a => a.type === 'tds'), a => a.amt)), near = n => Math.round(n / 100) * 100; // whole rupees
    const over = billed + base > limit, crossing = over && billed <= limit, once = rule.once && base > rule.once;
    if (!over && !once) return { rate, amt: 0, why: `No TDS yet. ${rs(billed + base)} billed ${when}, and it starts above ${rs(limit)}.` };
    const amt = crossing ? Math.max(0, near((billed + base) * rate / 100) - kept) : near(base * rate / 100), missed = over && !crossing ? Math.max(0, near(billed * rate / 100) - kept) : 0;
    return { rate, amt, missed, due: tdsDue(date.slice(0, 7)),
      why: crossing && billed ? `${rate}% of ${rs(billed + base)}. This bill takes ${who} over ${rs(limit)} ${when}, so earlier bills count too.` : `${rate}% of ${rs(base)}, the price before GST.` };
  }
  const plain = t => (t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  function bill(s, d) {
    const p = d.person || {}, gst = gstNumber(p.gstin), who = (d.who || '').trim(), wrong = [], own = d.entry && B.entry(s, d.entry);
    const items = d.parts.map(x => { const total = paise(x.total), g = 2 * Math.round(total * +x.rate / (100 + +x.rate) / 2); return { rate: +x.rate, amt: total - g, gst: g }; }), real = items.filter(i => i.amt > 0);
    const base = B.sum(real, i => i.amt), gstAmt = B.sum(real, i => i.gst), total = base + gstAmt, inter = !!gst.state && gst.state !== s.us.state, paid = own ? B.paidOf(own) : 0, credited = own ? B.credited(own) : 0;
    const blocked = B.NO_CREDIT.includes(d.what), ref = plain(d.ref);
    if (!who) wrong.push(['who', 'Say who the bill is from.']);
    if (!d.what) wrong.push(['what', 'Choose what it was for.']);
    if (gst.wrong) wrong.push(['gstin', gst.wrong]);
    if (!d.date || d.date > s.today) wrong.push(['date', 'The date can’t be in the future.']);
    else if (d.date < s.start) wrong.push(['date', `Your books start on ${long(s.start)}. Give older bills to your accountant.`]);
    if (!real.length) wrong.push(['total', 'Add the total printed on the bill.']);
    if (gstAmt && !gst.value && !gst.wrong) wrong.push(['gstin', 'Add the supplier’s GST number from the bill. Only a registered supplier can charge GST.']);
    if (gstAmt && !ref) wrong.push(['ref', 'Add the bill number. You need it to claim the GST back.']);
    const off = offRate(s, real, own ? (own.items || [own]).map(i => i.rate) : []); if (off !== undefined) wrong.push(['total', offText(off)]); // a bill already here keeps its rate
    const twin = ref && d.date && s.entries.find(e => e.kind === 'spend' && !e.gone && e !== own && sameWho(s, e.who, who) && plain(e.ref) === ref && year(e.date).key === year(d.date).key);
    if (twin) wrong.push(['ref', `You already have bill ${twin.ref} from ${who}, for ${rs(B.totalOf(twin))}.`]);
    if (paid && total && total !== paid) wrong.push(['total', `You paid ${rs(paid)} for this, but the bill comes to ${rs(total)}. Check the total, or record it as a separate bill.`]);
    if (credited && total && credited > total) wrong.push(['total', `Their credit notes already take ${rs(credited)} off this bill, so it can’t be less than that.`]);
    const rule = d.date ? tdsOn(s, { who, what: d.what, date: d.date, base, id: d.entry, person: p }) : null, tds = rule && rule.amt && d.keep && !paid ? rule.amt : 0;
    // Money already recorded without a bill: adding the bill again would count it twice.
    const paidFor = own || !total ? [] : s.entries.filter(e => e.kind === 'spend' && !e.gone && !e.bill && B.paidOf(e) === total && (sameWho(s, e.who, who) || Math.abs(Date.parse(e.date) - Date.parse(d.date)) <= 7 * 864e5));
    // A bill that turns up after its month was closed keeps its own date, but counts from today.
    const counts = !d.date ? s.today : own && B.isClosed(s, own.date) ? own.date : !B.isClosed(s, d.date) ? d.date : own ? own.date : s.today;
    if (rule && counts !== d.date) rule.due = tdsDue(counts.slice(0, 7));
    return { counts, late: !own && counts !== d.date ? B.monthName(d.date.slice(0, 7)) : '', items: real, base, gst: gstAmt, total, inter, paid, taxes: taxRows(real, inter), wrong, rule, tds, credited, pay: Math.max(0, total - tds - paid - credited), blocked, claim: !!gstAmt && d.claim && !blocked, noPan: !!(rule && rule.amt && !gst.value && !p.pan), due: d.due || (d.date ? addDays(d.date, (s.contacts[who] || {}).terms ?? 15) : ''), paidFor,
      cash: d.cash && total - tds - credited > CASH.pay ? `Paying more than ${rs(CASH.pay)} in cash can mean the cost doesn’t count for income tax. A bank payment is safer.` : '' };
  }
  /* ---- settings ---- */
  const isIfsc = t => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(t);
  function company(s, d) {
    const wrong = [], n = gstNumber(d.gstin), prefix = (d.prefix || '').toUpperCase(), next = +d.next;
    if (!d.name.trim()) wrong.push(['name', 'Add your company’s name.']);
    if (n.none) wrong.push(['gstin', 'Add your GST number. Your invoices need it.']); else if (n.wrong) wrong.push(['gstin', n.wrong]);
    if (!d.address.trim()) wrong.push(['address', 'Add your address. Your invoices need it.']);
    if (!/^[A-Z0-9\/-]*$/.test(prefix)) wrong.push(['prefix', 'Invoice numbers can only use letters, digits, - and /.']);
    else if (!(Number.isInteger(next) && next > 0)) wrong.push(['next', 'The next number has to be a whole number.']);
    else if (next <= used(s, prefix)) wrong.push(['next', `${prefix}${String(used(s, prefix)).padStart(3, '0')} is already used, so the next one has to be higher.`]);
    else if ((prefix + String(next).padStart(3, '0')).length > 16) wrong.push(['prefix', 'An invoice number can have at most 16 characters.']);
    return { wrong, prefix, next, state: n.state || '', sample: prefix + String(next || 1).padStart(3, '0') };
  }
  g.Invoicing = { isIfsc, company, used, STATES, GST_RATES, ratesOn, CASH, addDays, paise, same, long, year, checkLetter, gstNumber, words, taxRows, nextNumber, nextNote, invoice, bill, tdsOn, tdsDue };
})(globalThis);
