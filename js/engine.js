/* The bookkeeping behind the screens. Fixed rules only: the same input always gives the same answer.
   Debits are positive and credits negative. Nothing here knows about the screen.
   Bank accounts, cards and cash are all just accounts. Only cash has no statement to match. */
(function (g) {
  const NO_CREDIT = ['Staff food']; // GST on these can't be claimed back
  const CATS = ['Printing', 'Rent', 'Salaries', 'Freelancers', 'Software', 'Travel', 'Electricity', 'Office supplies', 'Staff food', 'Bank and gateway fees'];
  // Moves other than between two of your own accounts. dir 1: money comes in. dir -1: money goes out.
  const MOVES = {
    'Loan received': { acct: 'Loans', dir: 1 }, 'Loan repaid': { acct: 'Loans', dir: -1 },
    'Owner put money in': { acct: "Owner's account", dir: 1 }, 'Owner took money out': { acct: "Owner's account", dir: -1 },
    'GST paid': { acct: 'GST due', dir: -1 }, 'TDS paid': { acct: 'TDS we deducted', dir: -1 },
  };
  /* Every account an accountant may post to by hand, by kind. Banks, cards, cash and what people owe are left out on purpose:
     those only move through a statement line or an entry, so they always agree with the bank and with each name. */
  const KINDS = ['Income', 'Costs', 'What the company owns', 'What the company owes', 'Owners’ money'];
  const CHART = [['Sales', 'Interest earned', 'Other income'],
    [...CATS, 'Depreciation', 'Interest on loans', 'Audit and legal fees', 'Bad debts', 'Income tax', 'Rounding', 'Other expenses'],
    ['Equipment', 'Paid in advance', 'Deposits given', 'TDS customers deducted', 'CGST on purchases', 'SGST on purchases', 'IGST on purchases'],
    ['Costs not billed yet', 'Loans', 'TDS we deducted', 'GST due', 'CGST collected', 'SGST collected', 'IGST collected'],
    ['Share capital', "Owner's account", 'Retained earnings', 'Opening balances to check']].flatMap((names, i) => names.map(name => ({ name, kind: KINDS[i] })));
  const chart = s => CHART.concat(s.heads);
  const TDS_RATES = [10, 2, 1, 5], GST_HEADS = ['CGST', 'SGST', 'IGST'].flatMap(h => [`${h} collected`, `${h} on purchases`]);
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
  const transfer = e => e.kind === 'move' && !!e.from;
  const gstOf = e => e.items ? sum(e.items, i => i.gst) : Math.round(e.base * (e.rate || 0) / 100); // items carry their own GST, so an invoice can mix rates
  const totalOf = e => e.base + gstOf(e);
  const adjOf = e => sum(e.adj, a => a.amt);
  const credited = e => sum(e.adj.filter(a => a.type === 'credit'), a => a.amt);
  const settledMove = e => e.paid.length === (transfer(e) ? 2 : 1);
  const paidOf = e => e.kind === 'move' ? (settledMove(e) ? totalOf(e) : 0) : sum(e.paid, p => p.amt);
  const balance = e => e.gone ? 0 : totalOf(e) - adjOf(e) - paidOf(e); // nothing is due on something taken out of the books
  const open = l => l.links.length === 0;
  const entry = (s, id) => s.entries.find(e => e.id === id);
  const account = (s, id) => s.accounts.find(a => a.id === id);
  // People know an account by its bank and last 4 digits: ICICI Account 4417, HDFC Card 3310.
  const accountName = (bank, type, no) => [bank.trim(), type === 'card' ? 'Card' : 'Account', no].filter(Boolean).join(' '), shortName = name => name.replace(/ account\b/i, '');
  const ledgerName = (s, id) => (account(s, id) || { name: id }).name;
  const sign = e => e.kind === 'earn' ? 1 : e.kind === 'spend' ? -1 : transfer(e) ? 0 : MOVES[e.what].dir;

  /* ---- time: a month (2026-11), a quarter (2026-Q3) or a financial year (2026-FY), April to March ---- */
  const pad = n => String(n).padStart(2, '0');
  const addMonths = (m, n) => { const i = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(i / 12)}-${pad(i % 12 + 1)}`; };
  const lastDay = m => `${m}-${pad(new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate())}`;
  const monthName = m => new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  function period(key) {
    const y = +key.slice(0, 4), t = key.slice(5);
    if (t === 'FY') return { key, from: `${y}-04-01`, to: `${y + 1}-03-31`, label: `${y}–${pad((y + 1) % 100)}`, prev: `${y - 1}-FY`, next: `${y + 1}-FY`, months: 12 };
    if (t[0] === 'Q') {
      const q = +t[1], first = addMonths(`${y}-04`, (q - 1) * 3), short = m => new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month: 'short' });
      return { key, from: first + '-01', to: lastDay(addMonths(first, 2)), label: `${short(first)} to ${short(addMonths(first, 2))} ${addMonths(first, 2).slice(0, 4)}`, prev: q > 1 ? `${y}-Q${q - 1}` : `${y - 1}-Q4`, next: q < 4 ? `${y}-Q${q + 1}` : `${y + 1}-Q1`, months: 3 };
    }
    return { key, from: key + '-01', to: lastDay(key), label: monthName(key), prev: addMonths(key, -1), next: addMonths(key, 1), months: 1 };
  }

  /* ---- closed months: nothing may post on or before the last day of the last closed month ---- */
  const isClosed = (s, d) => !!s.closed && d <= lastDay(s.closed) && !s.reopened.includes(d.slice(0, 7));
  const closedText = s => !s.closed ? '' : monthName(s.closed) + (s.reopened.length ? `, except ${s.reopened.map(monthName).join(' and ')}` : '');
  /* ---- audited years: final. Nothing reopens them; a change is a credit note, dated in a year that is still open ---- */
  const isAudited = (s, d) => !!s.audited && d <= lastDay(s.audited);
  const FINAL = 'These books are audited, so they never change. If the amount was wrong, use a credit note: yours to a customer, or one from the supplier. It counts in the current year.';
  function auditYear(s) { // the first year not audited yet
    const from = s.audited ? addMonths(s.audited, 1) : s.start.slice(0, 7), y = +from.slice(0, 4) - (+from.slice(5, 7) < 4 ? 1 : 0), p = period(`${y}-FY`);
    return { label: p.label, end: p.to.slice(0, 7), ready: s.closed >= p.to.slice(0, 7) && !s.reopened.some(m => m <= p.to.slice(0, 7)) };
  }
  function audit(s, by) {
    const y = auditYear(s);
    if (!y.ready) return { wrong: [['by', `Close every month up to ${monthName(y.end)} first.`]] };
    if (!(by || '').trim()) return { wrong: [['by', 'Say who audited the books.']] };
    s.audited = y.end; stamp(s, `Marked ${y.label} as audited by ${by.trim()}. The year is final`);
    return { label: y.label };
  }
  const nextToClose = s => s.reopened.length ? s.reopened[0] : s.closed ? addMonths(s.closed, 1) : s.start.slice(0, 7);
  /* Everything a closed month holds, by month, with ids in place of names so a rename is not a change */
  function finished(s) {
    const out = {}, put = (d, x) => { if (isClosed(s, d)) (out[d.slice(0, 7)] ||= []).push(x); };
    if (!s.closed) return out;
    journal({ ...s, accounts: s.accounts.map(a => ({ ...a, name: a.id })) }).forEach(j => put(j.date, [j.date, j.ref, j.rows]));
    s.lines.forEach(l => put(l.date, [l.id, l.amt, l.links]));
    return out;
  }
  function changedMonth(a, b) { return Object.keys({ ...a, ...b }).sort().find(m => JSON.stringify(a[m]) !== JSON.stringify(b[m])) || null; }

  /* ---- the journal, worked out from entries every time ---- */
  function gstSplit(s, e, amt, side) {
    if (!amt) return [];
    if (e.inter) return [[`IGST ${side}`, amt]];
    const half = Math.round(amt / 2);
    return [[`CGST ${side}`, half], [`SGST ${side}`, amt - half]];
  }
  const headOf = e => e.kind === 'move' ? e.head || (MOVES[e.what] || {}).acct : e.kind === 'earn' ? e.head || (e.what === 'Interest' ? 'Interest earned' : 'Sales') : CATS.includes(e.what) ? e.what : e.head || 'Other expenses';
  function journal(s) {
    // An account added after April was closed opens on the first day still open.
    const out = [{ date: s.start, ref: '', text: 'Opening balances', rows: Object.entries(s.opening).filter(([a]) => !s.openedOn[a]).map(([a, n]) => [ledgerName(s, a), n]) }];
    Object.entries(s.openedOn).forEach(([a, date]) => { if (s.opening[a]) out.push({ date, ref: '', text: `Opening balance, ${ledgerName(s, a)}`, rows: [[ledgerName(s, a), s.opening[a]], ['Opening balances to check', -s.opening[a]]] }); });
    const add = (date, e, text, rows) => out.push({ date, ref: e.id, text, rows: rows.filter(r => r[1]) });
    for (const e of s.entries) {
      const total = totalOf(e), gst = gstOf(e);
      if (e.kind === 'move') {
        for (const p of e.paid) {
          const d = transfer(e) ? (p.acct === e.to ? 1 : -1) : MOVES[e.what].dir;
          add(p.date, e, transfer(e) ? `${ledgerName(s, e.from)} to ${ledgerName(s, e.to)}` : e.what, [[ledgerName(s, p.acct), d * p.amt], [transfer(e) ? 'Money on its way' : headOf(e), -d * p.amt]]);
        }
        continue;
      }
      const d = e.kind === 'earn' ? 1 : -1, due = d > 0 ? 'Customers owe us' : 'We owe suppliers', side = d > 0 ? 'collected' : 'on purchases';
      const acct = headOf(e);
      add(e.date, e, `${e.who}, ${e.what}`, [[due, d * total], ...(e.noitc ? [[acct, -d * total]] : [[acct, -d * e.base], ...gstSplit(s, e, -d * gst, side)])]);
      for (const a of e.adj) {
        const rows = [[due, -d * a.amt]];
        if (a.type === 'tds') rows.push([d > 0 ? 'TDS customers deducted' : 'TDS we deducted', d * a.amt]);
        if (a.type === 'round') rows.push(['Rounding', d * a.amt]);
        if (a.type === 'fee') rows.push(['Bank and gateway fees', a.amt - a.gst], ...gstSplit(s, {}, a.gst, 'on purchases'));
        if (a.type === 'credit') { // one taken back is the exact opposite, odd paisa included
          const way = a.amt < 0 ? -1 : 1, tax = e.noitc ? 0 : Math.round(way * a.amt * gst / total);
          rows.push([acct, d * (a.amt - way * tax)], ...gstSplit(s, e, d * tax, side).map(([h, n]) => [h, way * n]));
        }
        add(a.date, e, `${a.label}, ${e.who}`, rows);
      }
      e.paid.forEach(p => add(p.date, e, `${p.undoes ? 'Taken back, cash' : p.amt < 0 ? (d > 0 ? 'Refunded to' : 'Refund from') : d > 0 ? 'Received from' : 'Paid to'} ${e.who}`, [[ledgerName(s, p.acct), d * p.amt], [due, -d * p.amt]]));
      if (e.gone) { // taken out after its month closed: everything it posted, and any journal that corrected it, goes back today
        const t = net([...out.filter(j => j.ref === e.id), ...s.journals.filter(j => j.fixes === e.id)]);
        add(e.gone.on, e, `Taken out: ${e.who || e.what}`, Object.entries(t).map(([a, n]) => [a, -n]));
      }
    }
    // What was posted before an entry was corrected, and its reversal. Together they come to nothing, but both stay on record.
    for (const u of s.undone) out.push({ ...u, gone: true }, { ...u, text: `Reversed: ${u.text}`, rows: u.rows.map(([a, n]) => [a, -n]), gone: true });
    for (const j of s.journals) out.push({ date: j.date, ref: j.id, text: j.text, rows: j.rows, byHand: true });
    // When a month is closed, its GST becomes one amount to pay.
    for (let m = s.start.slice(0, 7); s.closed && m <= s.closed; m = addMonths(m, 1)) {
      if (s.reopened.includes(m)) continue;
      const t = {};
      out.filter(j => j.date.startsWith(m)).forEach(j => j.rows.forEach(([a, n]) => { if (GST_HEADS.includes(a)) t[a] = (t[a] || 0) + n; }));
      const rows = Object.entries(t).map(([a, n]) => [a, -n]);
      if (rows.length) out.push({ date: lastDay(m), ref: '', text: `GST for ${monthName(m)}`, setoff: true, rows: [...rows, ['GST due', sum(Object.values(t), n => n)]] });
    }
    return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  function balances(s, to = '9999') {
    const b = {};
    journal(s).filter(j => j.date <= to).forEach(j => j.rows.forEach(([a, n]) => { b[a] = (b[a] || 0) + n; }));
    return b;
  }

  /* ---- suggestions for a statement line ---- */
  const words = t => t.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/);
  // Banks shorten and change names, so a person can also be known by the name on the statement.
  // Two contacts joined into one: the old one points to the new one, and its entries keep the name they were made with.
  const person = (s, who) => { let w = who; while ((s.contacts[w] || {}).joined) w = s.contacts[w].joined; return w; };
  /* What is over on an invoice or bill: a refund owed because of a credit note, or simply more than was asked for */
  function over(e) { const extra = Math.max(0, -balance(e)), refund = Math.min(extra, credited(e)); return { refund, advance: extra - refund }; }
  const known = (s, who, text) => [...new Set([who, person(s, who)])].flatMap(p => [p, (s.contacts[p] || {}).onBank]).filter(Boolean).some(n => { const w = words(n).filter(Boolean).slice(0, 2); return w.length && w.every(x => text.includes(x)); });
  const days = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
  function candidates(s, l) {
    const text = l.text.toUpperCase().replace(/[-\/]/g, ''), dir = Math.sign(l.amt);
    return s.entries.filter(e => e.kind !== 'move' && sign(e) === dir && balance(e) > 0 && (e.date <= l.date || e.deal) // money can come before the invoice made from an order
      && ((e.no && text.includes(e.no.toUpperCase().replace(/[-\/]/g, ''))) || known(s, e.who, l.text.toUpperCase())));
  }
  const fee = gap => { const base = Math.round(gap / 1.18); return { type: 'fee', amt: gap, gst: gap - base, label: 'Gateway fee' }; };
  function explain(e, gap, l) {
    if (!gap) return { adj: null, kind: 'exact' };
    const total = totalOf(e), fresh = !adjOf(e) && !paidOf(e);
    if (Math.abs(gap) <= 500) return { kind: 'round', adj: { type: 'round', amt: gap, label: 'Rounded off' } };
    if (fresh && gap > 0) {
      for (const rate of TDS_RATES) if (Math.abs(gap - e.base * rate / 100) <= 100) return { kind: 'tds', rate, adj: { type: 'tds', rate, amt: gap, label: `TDS ${rate}%` } };
      for (const rate of TDS_RATES) if (Math.abs(gap - total * rate / 100) <= 100) return { kind: 'tdsgst', rate, usual: Math.round(e.base * rate / 100), adj: { type: 'tds', rate, amt: gap, label: `TDS ${rate}%, counted on GST too` } };
      if (/PAYGATE|GATEWAY/.test(l.text) && gap / total < .04) return { kind: 'fee', adj: fee(gap) };
    }
    return { kind: gap > 0 ? 'part' : 'over', adj: null };
  }
  function suggest(s, l) {
    const amt = Math.abs(l.amt);
    // Between two of your own accounts: the other statement may already have its side, or not yet.
    const coming = s.entries.find(e => transfer(e) && !settledMove(e) && e.base === amt && (l.amt > 0 ? e.to : e.from) === l.acct && !e.paid.some(p => p.acct === l.acct) && e.paid.every(p => days(p.date, l.date) <= 5));
    if (coming) return { kind: 'arrived', parts: [{ e: coming, amt }] };
    if (/ATM WDL/.test(l.text)) return { kind: 'transfer', to: 'cash', parts: [] };
    if (/TRF|CARD BILL|PAYMENT RECEIVED/.test(l.text)) {
      const twin = s.lines.find(x => open(x) && x.acct !== l.acct && x.amt === -l.amt && days(x.date, l.date) <= 5 && /TRF|CARD BILL|PAYMENT RECEIVED/.test(x.text));
      const named = s.accounts.find(a => a.no && a.id !== l.acct && l.text.includes(a.no)), other = twin ? twin.acct : named && named.id;
      if (other) return { kind: 'transfer', to: other, twin: twin && twin.id, parts: [] };
    }
    const move = /LOAN DISB/.test(l.text) ? 'Loan received' : /GST CHALLAN/.test(l.text) ? 'GST paid' : /TDS CHALLAN/.test(l.text) ? 'TDS paid' : null;
    if (move) return { kind: 'move', move, parts: [] };
    if (/INTEREST CREDIT/.test(l.text)) return { kind: 'interest', parts: [] };
    // Money going back after a credit note: out to a customer, or in from a supplier.
    const back = s.entries.find(e => e.kind !== 'move' && sign(e) === -Math.sign(l.amt) && balance(e) === -amt && known(s, e.who, l.text.toUpperCase()));
    if (back) return { kind: 'refund', parts: [{ e: back, amt: -amt }], gap: 0 };
    const c = candidates(s, l);
    if (!c.length) return { kind: 'unknown', parts: [] };
    const exact = c.find(e => balance(e) === amt);
    if (exact) return { kind: 'exact', parts: [{ e: exact, amt }], gap: 0 };
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++)
      if (person(s, c[i].who) === person(s, c[j].who) && balance(c[i]) + balance(c[j]) === amt) return { kind: 'split', gap: 0, parts: [c[i], c[j]].map(e => ({ e, amt: balance(e) })) };
    const ranked = c.map(e => ({ e, x: explain(e, balance(e) - amt, l) }));
    const best = ranked.find(r => !['part', 'over'].includes(r.x.kind)) || ranked[0];
    return { ...best.x, gap: balance(best.e) - amt, parts: [{ e: best.e, amt }] };
  }

  /* ---- actions: each one writes to the change log ---- */
  const stamp = (s, text) => s.log.push({ n: s.log.length + 1, at: new Date().toISOString(), who: 'You', text });
  const rs = p => '₹' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 });
  function match(s, l, parts, adj) {
    if (l.files) { (parts[0].e.files ||= []).push(...l.files); delete l.files; } // what was attached to the line goes with it
    for (const p of parts) {
      p.e.paid.push({ line: l.id, acct: l.acct, amt: p.amt, date: l.date });
      l.links.push({ id: p.e.id, amt: p.amt });
    }
    if (adj) {
      const e = parts[0].e;
      e.adj.push({ ...adj, line: l.id, date: l.date });
      if (adj.type === 'tds' && e.kind === 'earn') { const w = person(s, e.who); s.contacts[w] = { ...s.contacts[w], tds: adj.rate }; }
      stamp(s, `Added ${adj.label.toLowerCase().replace('tds', 'TDS').replace('gst', 'GST')} of ${rs(Math.abs(adj.amt))} to ${e.no || e.who + ' bill'}`);
    }
    stamp(s, `Matched "${l.text}" ${rs(Math.abs(l.amt))} in ${ledgerName(s, l.acct)} to ${parts.map(p => p.e.no || p.e.who || p.e.what).join(' and ')}`);
  }
  function create(s, d) {
    if (d.who) d = { ...d, who: person(s, d.who) };
    const n = 1 + Math.max(0, ...s.entries.map(e => +(/^[ESM]-(\d+)$/.exec(e.id) || [0, 0])[1])), { cash, ...rest } = d;
    if (NO_CREDIT.includes(d.what) && totalOf(rest) > rest.base) rest.noitc = true;
    s.entries.push({ id: (d.kind === 'earn' ? 'E-' : d.kind === 'move' ? 'M-' : 'S-') + n, no: '', who: '', rate: 0, adj: [], paid: [], inter: !!(s.contacts[d.who] || {}).inter, ...rest });
    const e = s.entries[s.entries.length - 1];
    if (cash) e.paid.push({ acct: 'cash', amt: totalOf(e), date: e.date });
    stamp(s, `Added ${e.kind}: ${e.who || e.what}, ${rs(totalOf(e))}`);
    return e;
  }
  function matchNew(s, l, d) {
    const e = create(s, { date: l.date, base: Math.abs(l.amt), ...d, fromLine: l.id });
    match(s, l, [{ e, amt: Math.abs(l.amt) }]);
    return e;
  }
  function matchTransfer(s, l, other, twinId) {
    const out = l.amt < 0, e = matchNew(s, l, { kind: 'move', what: 'Between your accounts', from: out ? l.acct : other, to: out ? other : l.acct });
    const twin = s.lines.find(x => x.id === twinId);
    if (twin) match(s, twin, [{ e, amt: e.base }]);
    else if (account(s, other).type === 'cash') e.paid.push({ acct: other, amt: e.base, date: l.date });
    return e;
  }
  function accept(s, l) {
    const x = suggest(s, l);
    if (x.kind === 'unknown') return false;
    if (x.kind === 'move') matchNew(s, l, { kind: 'move', what: x.move, ...(/paid$/.test(x.move) ? { of: addMonths(l.date.slice(0, 7), -1) } : {}) });
    else if (x.kind === 'transfer') matchTransfer(s, l, x.to, x.twin);
    else if (x.kind === 'interest') matchNew(s, l, { kind: 'earn', who: ledgerName(s, l.acct), what: 'Interest' });
    else match(s, l, x.parts, x.adj);
    return true;
  }
  /* What may match without asking. Only when there is one possible answer; anything else waits for the owner. */
  function certain(s, l) {
    const x = suggest(s, l), e = x.parts[0] && x.parts[0].e;
    if (x.kind === 'exact') return candidates(s, l).filter(c => balance(c) === Math.abs(l.amt)).length === 1 ? `Same amount as ${e.no || 'the bill'}` : null;
    if (x.kind === 'arrived') return 'The other side of your transfer';
    if (x.kind === 'transfer' && x.twin) return 'Both statements show this transfer';
    if (x.kind === 'tds' && s.entries.some(o => o !== e && person(s, o.who) === person(s, e.who) && o.kind === e.kind && o.adj.some(a => a.type === 'tds' && a.rate === x.rate))) return `${x.rate}% TDS, as usual for ${e.who}`;
    return null;
  }
  function undo(s, l) {
    const gone = new Set();
    for (const { id } of l.links) {
      const e = entry(s, id);
      if (e.fromLine) { if ((e.files || []).length) l.files = e.files; gone.add(id); s.entries.splice(s.entries.indexOf(e), 1); continue; }
      e.paid = e.paid.filter(p => p.line !== l.id);
      if (e.kind === 'earn' && e.adj.some(a => a.line === l.id && a.type === 'tds') && s.contacts[person(s, e.who)]) delete s.contacts[person(s, e.who)].tds;
      e.adj.filter(a => a.line === l.id && /^CN-\d+$/.test(a.no)).forEach(a => { s.notes = Math.max(s.notes || 0, +a.no.slice(3)); }); // a number once given is never used again
      e.adj = e.adj.filter(a => a.line !== l.id);
    }
    l.links = [];
    s.lines.forEach(x => { x.links = x.links.filter(k => !gone.has(k.id)); }); // the other side of a transfer
    stamp(s, `Reversed the match on "${l.text}" ${rs(Math.abs(l.amt))} in ${ledgerName(s, l.acct)}`);
  }
  /* ---- closing a month ---- */
  function checks(s, m) {
    const end = lastDay(m), stop = [], look = [], left = s.lines.filter(l => open(l) && l.date <= end), b = balances(s, end), n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    if (m >= s.today.slice(0, 7)) stop.push({ text: `${monthName(m)} isn’t over yet.` });
    if (left.length) stop.push({ text: `${n(left.length, 'statement line is', 'statement lines are')} still open.`, more: `Once the month is closed, ${left.length === 1 ? 'it' : 'they'} can’t be matched.`, to: 'accounts', month: left[0].date.slice(0, 7) });
    s.accounts.filter(a => a.type !== 'cash' && !a.closed).forEach(a => {
      const own = s.lines.filter(l => l.acct === a.id), last = own.filter(l => l.date <= end).pop();
      if (own.length && !own.some(l => l.date > end) && last.date < end) look.push({ text: `The last line for ${a.name} is on ${dayName(last.date)}.`, more: 'Add the rest of the month if there is more. Lines for a closed month can’t be added.', to: 'import' });
      if (!own.length) look.push({ text: `${a.name} has no statement yet.`, to: 'import' });
    });
    const bare = s.entries.filter(e => e.kind === 'spend' && !e.bill && e.date.startsWith(m));
    if (bare.length) look.push({ text: `${n(bare.length, 'payment has', 'payments have')} no bill, ${rs(sum(bare, totalOf))} in all.`, to: 'bills' });
    if (b['Money on its way']) look.push({ text: `${rs(Math.abs(b['Money on its way']))} is still on its way between two accounts at the end of the month.` });
    if (b['Opening balances to check']) look.push({ text: `${rs(Math.abs(b['Opening balances to check']))} of opening balances is still to be explained.` });
    return { stop, look };
  }
  const dayName = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  const headTotal = (s, m) => sum(journal(s).filter(j => j.date.startsWith(m) && !j.setoff), j => sum(j.rows.filter(r => GST_HEADS.includes(r[0])), r => r[1]));
  function close(s) {
    const m = nextToClose(s), gst = -headTotal(s, m), { stop } = checks(s, m);
    if (stop.length) return { wrong: stop.map(x => ['close', x.text]) };
    if (s.reopened.includes(m)) s.reopened = s.reopened.filter(x => x !== m); else s.closed = m;
    stamp(s, `Closed ${monthName(m)}. ${gst < 0 ? `${rs(-gst)} of GST credit carried forward` : `GST due ${rs(gst)}`}`);
    return { month: m };
  }
  /* Any closed month can be opened by itself; the ones after it stay closed. Only an audited year can't. */
  function reopen(s, m, why) {
    if (!isClosed(s, m + '-01')) return { wrong: [['why', 'This month is already open.']] };
    if (m <= s.audited) return { wrong: [['why', FINAL]] };
    if (!(why || '').trim()) return { wrong: [['why', 'Say why. It is kept in the change log.']] };
    s.reopened = [...s.reopened, m].sort();
    while (s.reopened.includes(s.closed)) { s.reopened = s.reopened.filter(x => x !== s.closed); s.closed = s.closed === s.start.slice(0, 7) ? '' : addMonths(s.closed, -1); }
    stamp(s, `Reopened ${monthName(m)}: ${why.trim()}`);
    return { month: m };
  }

  /* ---- journals by hand ---- */
  const nextJournal = s => 'J-' + (1 + s.journals.length);
  function postJournal(s, d) {
    const wrong = [], ok = chart(s).map(c => c.name), rows = d.rows.filter(r => r[0] || r[1]), off = sum(rows, r => r[1]);
    if (!d.date || d.date > s.today) wrong.push(['date', 'The date can’t be in the future.']);
    else if (d.date < s.start) wrong.push(['date', `The books start on ${dayName(s.start)}.`]);
    else if (isClosed(s, d.date)) wrong.push(['date', `${monthName(d.date.slice(0, 7))} is closed. Choose a date in an open month.`]);
    if (!(d.text || '').trim()) wrong.push(['text', 'Say what this is for.']);
    if (rows.some(r => !r[0])) wrong.push(['rows', 'Choose an account for each amount.']);
    else if (rows.some(r => !r[1])) wrong.push(['rows', 'Add an amount for each account.']);
    else if (rows.length < 2) wrong.push(['rows', 'A journal needs at least two rows.']);
    else if (rows.some(r => !ok.includes(r[0]))) wrong.push(['rows', 'Banks, cards, cash and what people owe can’t be changed by a journal. Use the Book, or a credit note.']);
    else if (off) wrong.push(['rows', `Debits and credits differ by ${rs(Math.abs(off))}.`]);
    if (wrong.length) return { wrong };
    const j = { id: nextJournal(s), date: d.date, text: d.text.trim(), rows, on: s.today, ...(d.fixes ? { fixes: d.fixes } : {}) };
    s.journals.push(j); stamp(s, `Posted journal ${j.id}, ${rs(sum(rows, r => Math.max(r[1], 0)))}: ${j.text}`);
    if (d.back) { // a cost counted early goes back out on the first of the next month, when its bill arrives
      const k = { id: nextJournal(s), date: addMonths(d.date.slice(0, 7), 1) + '-01', text: `Reversal of ${j.id}: ${j.text}`, rows: rows.map(([a, n]) => [a, -n]), on: s.today, reverses: j.id };
      s.journals.push(k); j.reversed = k.id; stamp(s, `Journal ${k.id} takes ${j.id} back on ${dayName(k.date)}`);
    }
    return { id: j.id };
  }
  function reverseJournal(s, id) {
    const j = s.journals.find(x => x.id === id);
    if (!j || j.reversed || j.reverses) return { wrong: [['rows', 'This journal is already reversed.']] };
    if (j.fixes) return { wrong: [['rows', 'This journal corrects an entry. Correct that entry again instead.']] };
    const date = isClosed(s, j.date) ? s.today : j.date, k = { id: nextJournal(s), date, text: `Reversal of ${id}: ${j.text}`, rows: j.rows.map(([a, n]) => [a, -n]), on: s.today, reverses: id };
    s.journals.push(k); j.reversed = k.id; stamp(s, `Reversed journal ${id} with ${k.id}`);
    return { id: k.id };
  }
  function addHead(s, name, kind) {
    const n = (name || '').trim(), low = n.toLowerCase();
    if (!n) return { wrong: [['name', 'Give the account a name.']] };
    if (!KINDS.includes(kind)) return { wrong: [['kind', 'Choose what kind of account it is.']] };
    if ([...chart(s).map(c => c.name), ...s.accounts.map(a => a.name), 'Customers owe us', 'We owe suppliers', 'Money on its way'].some(x => x.toLowerCase() === low)) return { wrong: [['name', 'That name is already used.']] };
    s.heads.push({ name: n, kind }); stamp(s, `Added the account ${n}, under ${kind.toLowerCase()}`);
    return { name: n };
  }

  /* ---- correcting an entry ----
     Month still open: the old posting is reversed on its own date and the right one takes its place.
     Month closed: the entry stays as it was, and a journal dated today carries the difference. */
  const own = (s, e) => journal(s).filter(j => j.ref === e.id && !j.gone).map(({ date, text, rows }) => ({ date, text, rows }));
  const net = list => { const t = {}; list.forEach(j => j.rows.forEach(([a, n]) => { t[a] = (t[a] || 0) + n; })); return t; };
  const taxKept = e => e.adj.some(a => a.type === 'tds');
  function fixable(s, e) {
    if (transfer(e)) return { no: 'This is a transfer between two of the company’s accounts. If it is wrong, undo its match on Accounts.' };
    if (e.kind === 'move' && /paid$/.test(e.what)) return { no: 'This pays tax to the government. If it is wrong, undo its match on Accounts.' };
    if (e.gone) return { no: `This was taken out of the books on ${dayName(e.gone.on)}.` };
    if (isAudited(s, e.date)) return { no: FINAL, audited: true };
    const spend = e.kind === 'spend', shut = own(s, e).some(j => isClosed(s, j.date)) || s.journals.some(j => j.fixes === e.id);
    return { head: true, date: spend && !shut, gst: spend && !taxKept(e) && (!e.items || e.items.length === 1), claim: spend && gstOf(e) > 0, shut, invoice: !!e.no, tds: spend && taxKept(e) };
  }
  const nowOf = e => ({ head: headOf(e), date: e.date, rate: e.items && e.items.length === 1 ? e.items[0].rate : e.rate, claim: !e.noitc, ...e.fixed });
  function apply(e, w) {
    if (w.head !== headOf(e)) { if (e.kind === 'spend') e.what = w.head; if (CATS.includes(w.head) && e.kind === 'spend') delete e.head; else e.head = w.head; }
    if (w.date !== e.date) { e.adj.filter(a => !a.line && a.date === e.date).forEach(a => { a.date = w.date; }); e.date = w.date; }
    if (e.kind !== 'spend') return;
    if (w.rate !== nowOf(e).rate) { // what was paid stays the same, so only the split between cost and GST moves
      const total = totalOf(e), gst = 2 * Math.round(total * w.rate / (100 + w.rate) / 2);
      e.base = total - gst; e.rate = w.rate; e.items = [{ rate: w.rate, amt: total - gst, gst }];
    }
    e.noitc = !!gstOf(e) && !w.claim;
  }
  /* ---- taking something back ----
     Month still open: it goes, and both the posting and its reversal stay in the journal on its own date.
     Month closed: it stays, and the opposite is posted today. Audited year: refused. */
  function retract(s, e, act) {
    const left = own(s, e); act();
    (s.entries.includes(e) ? own(s, e) : []).forEach(j => { const i = left.findIndex(x => JSON.stringify(x) === JSON.stringify(j)); if (i >= 0) left.splice(i, 1); });
    s.undone.push(...left.map(j => ({ ref: e.id, ...j })));
  }
  const needWhy = why => (why || '').trim() ? null : { wrong: 'Say why. It is kept in the change log.' };
  function takeBack(s, e, list, x, twin, text, why) {
    if (!x || x.back || x.undoes || e.gone) return { wrong: 'This is already taken back.' };
    if (isAudited(s, x.date)) return { wrong: FINAL };
    if (needWhy(why)) return needWhy(why);
    if (isClosed(s, x.date)) { x.back = s.today; e[list].push({ ...twin, amt: -x.amt, date: s.today, undoes: true }); }
    else retract(s, e, () => { e[list] = e[list].filter(y => y !== x); });
    stamp(s, `${text}: ${why.trim()}`); return { ok: true };
  }
  const named = e => e.no || (e.kind === 'spend' && e.bill ? `the bill from ${e.who}` : e.who || e.what);
  function undoCash(s, id, i, why) { const e = entry(s, id), p = e.paid[i]; return p && p.acct !== 'cash' ? { wrong: 'This came from a statement. Undo its match on Accounts.' } : takeBack(s, e, 'paid', p, { acct: 'cash' }, `Took back the cash payment of ${rs(Math.abs((p || { amt: 0 }).amt))} on ${named(e)}`, why); }
  function undoNote(s, id, i, why) {
    const e = entry(s, id), a = e.adj[i];
    if (e.kind !== 'spend' || !a || a.type !== 'credit' || a.line) return { wrong: 'Only a supplier’s credit note can be taken back here.' };
    return takeBack(s, e, 'adj', a, { type: 'credit', no: a.no, label: `Credit note ${a.no} taken back` }, `Took back credit note ${a.no} for ${rs(a.amt)} from ${e.who}`, why);
  }
  function removable(s, e) {
    if (e.kind === 'move' || e.no) return { no: e.no ? 'A sent invoice stays. Use a credit note.' : 'Undo its match on Accounts.' };
    if (e.gone) return { no: 'This is already taken out.' };
    if (own(s, e).some(j => isAudited(s, j.date))) return { no: FINAL }; // its cash may be older than the entry, whose date can be corrected
    if (e.paid.some(p => p.line)) return { no: 'A payment from the bank is matched to this. Undo that match on Accounts first.' };
    if (e.adj.some(a => a.type === 'credit' && !a.back && !a.undoes)) return { no: 'Take back their credit note first.' };
    return { later: own(s, e).some(j => isClosed(s, j.date)) || s.journals.some(j => j.fixes === e.id) };
  }
  function remove(s, id, why) {
    const e = entry(s, id), can = removable(s, e);
    if (can.no) return { wrong: can.no };
    if (needWhy(why)) return needWhy(why);
    if (can.later) e.gone = { on: s.today, why: why.trim() }; else retract(s, e, () => { s.entries = s.entries.filter(x => x !== e); });
    stamp(s, `Took out ${named(e)}, ${rs(totalOf(e))}${e.ref ? `, bill ${e.ref}` : ''}${can.later ? ', as of today' : ''}: ${why.trim()}`);
    return { ok: true, stays: !!can.later };
  }
  function fix(s, id, want, why) {
    const e = entry(s, id), can = fixable(s, e), was = nowOf(e), w = { ...was }, wrong = [];
    if (can.no) return { wrong: [['head', can.no]] };
    if (want.head) w.head = want.head;
    if (can.date && want.date) w.date = want.date;
    if (can.gst) w.rate = +(want.rate ?? was.rate);
    if (can.gst || can.claim) w.claim = !!(want.claim ?? was.claim);
    if (NO_CREDIT.includes(w.head) && e.kind === 'spend' && (w.rate || gstOf(e))) w.claim = false;
    if (!chart(s).some(c => c.name === w.head)) wrong.push(['head', 'Choose an account from the list.']);
    if (e.kind === 'spend' && GST_HEADS.includes(w.head)) wrong.push(['head', 'Change the GST below instead.']);
    if (w.date > s.today) wrong.push(['date', 'The date can’t be in the future.']);
    else if (w.date < s.start) wrong.push(['date', `The books start on ${dayName(s.start)}.`]);
    else if (w.date !== e.date && isClosed(s, w.date)) wrong.push(['date', `${monthName(w.date.slice(0, 7))} is closed.`]);
    if (wrong.length) return { wrong };
    const before = own(s, e), next = JSON.parse(JSON.stringify(e)); delete next.fixed; apply(next, w);
    const after = own({ ...s, entries: s.entries.map(x => x === e ? next : x) }, next), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let out = [], into = [], rows = null;
    if (can.shut) {
      const t = net(after); [net(before), net(s.journals.filter(j => j.fixes === id))].forEach(x => Object.entries(x).forEach(([a, n]) => { t[a] = (t[a] || 0) - n; }));
      rows = Object.entries(t).filter(r => r[1]).sort((a, b) => b[1] - a[1]);
      if (!rows.length) return { wrong: [['head', 'Nothing has changed yet.']] };
      into = [{ date: s.today, text: '', rows }];
    } else {
      // Only the part of a posting that differs matters, so a change of name in its text alone is not a correction.
      const key = j => [j.date, j.rows]; out = before.filter((j, i) => !after[i] || !same(key(j), key(after[i]))); into = after.filter((j, i) => !before[i] || !same(key(j), key(before[i])));
      if (!out.length && !into.length) return { wrong: [['head', 'Nothing has changed yet.']] };
    }
    const plan = { shut: can.shut, out, into };
    if (!(why || '').trim()) return { ...plan, wrong: [['why', 'Say why. It is kept in the change log.']] };
    const name = e.no || (e.who ? `${e.who}, ${rs(totalOf(e))}` : e.what);
    if (can.shut) {
      const r = postJournal(s, { date: s.today, text: `Correction to ${name}: ${why.trim()}`, rows, fixes: id });
      if (r.wrong) return { ...plan, wrong: r.wrong };
      e.fixed = { head: w.head, rate: w.rate, claim: w.claim }; return { ...plan, id: r.id };
    }
    Object.keys(e).forEach(k => delete e[k]); Object.assign(e, next);
    s.undone.push(...out.map(j => ({ ref: id, ...j })));
    const say = [[was.head, w.head, 'account'], [dayName(was.date), dayName(w.date), 'date'], [`${was.rate}%`, `${w.rate}%`, 'GST'], [was.claim ? 'claimed' : 'not claimed', w.claim ? 'claimed' : 'not claimed', 'GST credit']].filter(x => x[0] !== x[1]).map(x => `${x[2]} from ${x[0]} to ${x[1]}`).join(', ');
    stamp(s, `Corrected ${name}: ${say}. ${why.trim()}`);
    return { ...plan, id };
  }

  /* What an invoice says about you. Copied onto each invoice when it is sent, so old ones keep the old details. */
  function seller(s) { const a = account(s, s.us.payTo) || {}, { address, gstin, upi } = s.us; return { name: s.company, address, gstin, upi, bank: a.number || '', ifsc: a.ifsc || '' }; }
  function start() {
    const s = g.SAMPLE();
    s.entries.forEach(e => { e.inter = !!(s.contacts[e.who] || {}).inter; }); // fixed on the entry: a customer moving state later changes nothing already recorded
    s.entries.filter(e => e.no).forEach(e => { const t = s.things.find(x => x.what === e.what) || {}; e.items = [{ what: e.what, code: t.code || '', qty: 1, price: e.base, rate: e.rate, amt: e.base, gst: gstOf(e) }]; e.seller = seller(s); e.buyer = { name: e.who, ...s.contacts[e.who] }; });
    s.lines.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    s.lines.filter(l => l.auto).forEach(l => { if (open(l) && !accept(s, l)) throw new Error('Sample line not matched: ' + l.id); });
    s.log = [{ n: 1, at: '2026-12-05T03:30:00.000Z', who: 'System', text: `Read ${s.lines.length} statement lines from 3 accounts and matched ${s.lines.filter(l => !open(l)).length}` }];
    return s;
  }

  /* ---- Zoho's figures for the comparison: made up, with two differences planted in November ---- */
  function zoho(to, closed, reopened) {
    const s = start(); s.closed = closed; s.reopened = reopened;
    s.lines.filter(open).forEach(l => { if (open(l)) accept(s, l) || matchNew(s, l, { kind: 'spend', who: l.text, what: l.id === 'L15' ? 'Office supplies' : 'Travel', bill: false }); });
    const ours = balances(s, to), z = { ...ours };
    if (to >= '2026-11-30') { z['TDS customers deducted'] -= 90000; z['Customers owe us'] += 90000; z['Bank and gateway fees'] += 21240; if (isClosed(s, '2026-11-30')) z['GST due'] -= 21240; else ['CGST on purchases', 'SGST on purchases'].forEach(a => { z[a] -= 10620; }); }
    return { ours, z };
  }

  g.Books = { credited, NO_CREDIT, undoCash, undoNote, removable, remove, closedText, person, over, isAudited, auditYear, audit, FINAL, KINDS, chart, headOf, isClosed, nextToClose, finished, changedMonth, checks, headTotal, close, reopen, postJournal, reverseJournal, addHead, fixable, nowOf, fix, own, dayName, CATS, MOVES, GST_HEADS, sum, transfer, gstOf, totalOf, adjOf, paidOf, balance, open, known, entry, account, accountName, shortName, ledgerName, sign, period, addMonths, lastDay, monthName, journal, balances, candidates, explain, fee, suggest, match, matchNew, matchTransfer, create, accept, certain, undo, start, seller, zoho, stamp, rs };
})(globalThis);
