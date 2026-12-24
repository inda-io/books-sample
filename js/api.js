/* Stands in for the server's /api. Pages call only this, and never work out money themselves.
   In the real app each function becomes a fetch(), and engine.js becomes C# in the Domain project. */
(function (g) {
  const B = g.Books, KEY = 'books-ux-13', rs = B.rs;
  let s;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* start afresh */ }
  const D = g.Deals;
  if (!s) s = D.sample(B.start());
  s.imports ||= []; s.openers ||= [{ id: 'u1', name: 'Asha Rao', phone: '5000000001', you: true }, { id: 'u2', name: 'Ravi Menon', phone: '5000000002' }]; s.layouts ||= {}; s.deals ||= [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ } };
  const copy = x => JSON.parse(JSON.stringify(x));
  const abs = Math.abs, line = id => s.lines.find(l => l.id === id);
  const name = id => B.ledgerName(s, id), short = id => B.account(s, id).short, stated = a => a.type !== 'cash', within = (d, p) => d >= p.from && d <= p.to;
  const label = e => e.no || (B.transfer(e) ? `${short(e.from)} to ${short(e.to)}` : e.what);
  const long = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  const moveWords = {
    'Loan received': ['This is a loan, not income.', 'It goes to what you owe, so it won’t count as profit.', 'Record loan'],
    'GST paid': ['This pays last month’s GST.', 'It clears what you already owed, so it isn’t an expense.', 'Record GST payment'],
    'TDS paid': ['This pays last month’s TDS.', 'It clears what you already owed, so it isn’t an expense.', 'Record TDS payment'],
  };

  function question(l) {
    const x = B.suggest(s, l), amt = abs(l.amt), e = x.parts[0] && x.parts[0].e, gap = x.gap || 0;
    const q = { kind: x.kind, gap, entries: x.parts.map(p => p.e.id), books: x.parts.map(p => label(p.e)).join(' and '), who: e ? e.who : '', total: B.sum(x.parts, p => B.balance(p.e)) };
    const what = e && (e.kind === 'earn' ? e.no : 'this bill');
    const set = (title, why, button, gapName) => Object.assign(q, { title, why, button, gapName });
    if (x.kind === 'move') { const w = moveWords[x.move]; q.books = x.move; q.total = amt; set(...w); }
    if (x.kind === 'transfer') {
      const other = B.account(s, x.to); q.books = `${l.amt < 0 ? 'To' : 'From'} ${other.name}`; q.total = amt;
      if (other.type === 'cash') set('Cash taken out of the bank.', 'It moves to your cash. Record what you spend it on in the book.', 'Move to cash');
      else if (other.type === 'card' || B.account(s, l.acct).type === 'card') set('This pays your credit card bill.', 'The card purchases are already counted, so this isn’t spending.' + (x.twin ? ' Both statements show it.' : ''), x.twin ? 'Match both sides' : 'Record card payment');
      else set('You moved money between your own accounts.', 'It isn’t earning or spending. ' + (x.twin ? 'Both statements show it.' : `The ${other.name} statement hasn’t shown it yet. It will match by itself when it does.`), x.twin ? 'Match both sides' : 'Record transfer');
    }
    if (x.kind === 'arrived') set('This is the other side of your transfer.', '', 'Match');
    if (x.kind === 'interest') { q.books = 'Interest'; q.total = amt; set('This is interest from the bank.', 'It counts as income, with no GST.', 'Record interest'); }
    // An open order for exactly this amount explains it better than a part payment or an advance on another invoice.
    if (['unknown', 'part', 'over'].includes(x.kind)) {
      if (x.kind === 'unknown') set('What was this?', 'Nothing in your book matches it yet. Pick one and it’s added for you.');
      const side = l.amt > 0 ? 'sell' : 'buy', open = s.deals.filter(d => d.side === side && !['done', 'ended'].includes(D.state(s, d))), tds = d => (s.contacts[d.who] || {}).tds || 0;
      const same = d => { const n = D.left(s, d).total, y = D.latest(d); return n === amt || (tds(d) && Math.abs(n - y.base * tds(d) / 100 * n / y.total - amt) <= 100); };
      const theirs = open.filter(d => B.known(s, d.who, l.text.toUpperCase())), d = theirs.find(same) || (x.kind === 'unknown' && (theirs[0] || open.find(same)));
      if (d) { Object.assign(q, { kind: 'unknown', gap: 0, entries: [], books: '', who: '' }); const y = D.latest(d); q.deal = { id: d.id, side, no: y.no }; set(same(d) ? `This looks like payment for ${y.no}.` : `${d.who} has ${y.no} open.`, side === 'sell' ? 'Make its invoice, for all of it or a part, and this payment will match.' : 'Add their bill and this payment will match.'); }
    }
    if (x.kind === 'refund') { q.total = amt; const { refund } = B.over(e); set(e.kind === 'earn' ? `This gives ${e.who} their money back.` : `This is your money back from ${e.who}.`, refund === amt ? `It settles the credit note on ${what}.` : refund ? `It settles the credit note and the extra paid on ${what}.` : `It returns the advance on ${what}.`, 'Match'); }
    if (x.kind === 'exact') set('This matches exactly.', '', 'Match');
    if (x.kind === 'split') set(`This pays ${x.parts.length} invoices.`, x.parts.map(p => `${label(p.e)} is ${rs(p.amt)}`).join(', ') + '.', 'Match both');
    if (x.kind === 'round') set(`${rs(abs(gap))} ${gap > 0 ? 'less' : 'more'} than ${what}.`, 'They rounded the amount.', 'Round it off', 'Rounding');
    if (x.kind === 'part' && !q.deal) set(`Looks like a part payment from ${e.who}.`, `${rs(gap)} stays due on ${what}.`, `Match, keep ${rs(gap)} due`, 'Still due');
    if (x.kind === 'over' && !q.deal) set(`${rs(abs(gap))} more than ${what}.`, 'The extra can stay as an advance.', 'Match, keep the advance', 'Advance');
    if (x.kind === 'fee') set(`${rs(gap)} short. Looks like the gateway kept its fee.`, `That’s ${rs(gap - x.adj.gst)} plus ${rs(x.adj.gst)} GST, and you can claim the GST back.`, `Add fee to ${what}`, 'Gateway fee');
    if (x.kind === 'tds' && e.kind === 'earn') set(`${rs(gap)} short. Looks like ${e.who} deducted ${x.rate}% TDS.`, `That’s ${x.rate}% of ${rs(e.base)}, the price before GST. It counts towards your income tax.`, `Add TDS to ${what}`, `TDS ${x.rate}%`);
    if (x.kind === 'tds' && e.kind === 'spend') set(`You paid ${rs(gap)} less than the bill. Looks like you deducted ${x.rate}% TDS.`, `You now owe that ${rs(gap)} to the government, by ${long(Invoicing.tdsDue(l.date.slice(0, 7)))}.`, 'Add TDS to this bill', `TDS ${x.rate}%`);
    if (x.kind === 'tdsgst') set(`${rs(gap)} short. Looks like ${e.who} deducted ${x.rate}% TDS on the GST too.`, `The usual amount is ${rs(x.usual)}, on the price before GST. All ${rs(gap)} counts towards your income tax once they report it.`, `Add TDS to ${what}`, `TDS ${x.rate}%`);
    return q;
  }
  function row(l) {
    const r = { files: filesOf(holder(l.id)), id: l.id, acct: l.acct, account: name(l.acct), date: l.date, text: l.text, amt: l.amt, open: B.open(l), closed: B.isClosed(s, l.date) ? B.monthName(l.date.slice(0, 7)) : '' };
    if (r.open) return { ...r, q: question(l) };
    const es = l.links.map(k => B.entry(s, k.id)), notes = es.flatMap(e => e.adj.filter(a => a.line === l.id).map(a => `${a.label} ${rs(abs(a.amt))}`));
    es.forEach(e => { if (e.kind !== 'move' && B.balance(e) > 0) notes.push(`${rs(B.balance(e))} still due`); if (e.kind === 'spend' && !e.bill) notes.push('Bill missing'); if (B.transfer(e) && B.balance(e)) notes.push('Other side not seen yet'); });
    return { ...r, books: es.map(label).join(' and '), who: es[0].kind === 'move' ? '' : es[0].who, notes, entries: es.map(e => e.id) };
  }
  function view(e) {
    const tds = (s.contacts[B.person(s, e.who)] || {}).tds, off = B.credited(e), bal = B.balance(e), move = e.kind === 'move';
    return { ...copy(e), closed: B.own(s, e).some(j => B.isClosed(s, j.date)), label: label(e), accts: [...new Set(B.transfer(e) ? [e.from, e.to] : e.paid.map(p => p.acct))], where: B.transfer(e) ? '' : [...new Set(e.paid.map(p => short(p.acct)))].join(', '), gst: B.gstOf(e), total: B.totalOf(e), less: B.adjOf(e), paidSum: B.paidOf(e), balance: bal, inter: !!e.inter,
      locked: !!(e.gone || e.no || e.items || e.paid.length || e.adj.length || move), expect: !move && e.kind === 'earn' && tds && !B.paidOf(e) ? { rate: tds, amt: bal - Math.round(e.base * (1 - off / B.totalOf(e)) * tds / 100) } : null };
  }
  /* ---- invoices and bills ---- */
  const I = g.Invoicing, invoiceLike = e => e.kind === 'earn' && !!e.no, billLike = e => e.kind === 'spend' && e.what !== 'Salaries' && (e.bill || !B.paidOf(e));
  const dueOn = e => e.due || I.addDays(e.date, (s.contacts[e.who] || {}).terms ?? 15);
  /* Money on a statement that looks like it settles this, still waiting for the owner to match it */
  function seen() {
    const by = {}, t = copy(s); // tried on a copy, one line after another, so two payments never point at the same bill
    t.lines.filter(B.open).forEach(l => { const x = B.suggest(t, l); if (x.parts.length) { x.parts.forEach(p => { by[p.e.id] ||= { amt: abs(l.amt), date: l.date, acct: l.acct }; }); B.match(t, l, x.parts, x.adj); } });
    return by;
  }
  function paper(e, bank = seen()) {
    const v = view(e), due = dueOn(e), late = Math.round((Date.parse(s.today) - Date.parse(due)) / 864e5), c = s.contacts[e.who] || {}, credited = B.credited(e), can = B.removable(s, e);
    const items = e.items && e.kind === 'earn' ? e.items : [{ what: e.what, code: '', qty: 1, price: e.base, rate: e.rate, amt: e.base, gst: B.gstOf(e) }];
    const at = bank[e.id], state = e.gone ? 'gone' : !v.balance ? (credited === v.total ? 'cancelled' : 'settled') : v.balance < 0 ? (B.over(e).refund ? 'back' : 'advance') : at ? 'seen' : late > 0 ? 'late' : 'due';
    return { ...v, audited: B.isAudited(s, e.date), out: can, over: B.over(e), now: B.person(s, e.who) === e.who ? '' : B.person(s, e.who), room: e.gone ? 0 : v.total - credited, counts: e.date, date: e.billDate || e.date, due, late, state, at: at || null, credited, files: filesOf(e), trail: e.deal ? trail(D.deal(s, e.deal)) : null, items: copy(items), taxes: I.taxRows(e.items || items, e.inter), words: I.words(v.total), buyer: copy(e.buyer || { name: e.who, ...c }), seller: copy(e.seller || B.seller(s)), adj: e.adj.map((a, i) => ({ ...a, can: e.kind === 'spend' && a.type === 'credit' && !a.line && !a.back && !a.undoes && !e.gone && !B.isAudited(s, a.date) ? i : null })), paid: e.paid.map((p, i) => ({ ...p, can: p.acct === 'cash' && !p.back && !p.undoes && !e.gone && !B.isAudited(s, p.date) ? i : null })), stateName: I.STATES[(e.buyer || c).state || ((e.buyer || c).gstin || '').slice(0, 2)] || '' };
  }
  /* Customers and suppliers: everyone in the book, and anyone added in Settings */
  /* ---- before the invoice or bill ---- */
  const holder = id => { const l = line(id); return D.deal(s, id) || B.entry(s, id) || (l && !B.open(l) ? B.entry(s, l.links[0].id) : l); }; // a statement line holds its own until it has an entry
  const filesOf = x => copy([...(x.docs || !x.deal ? [] : (x.deal ? D.deal(s, x.deal).files.map(f => ({ ...f, own: false })) : [])), ...(x.files || []).map(f => ({ ...f, own: !f.sent && !(x.adj && B.own(s, x).some(j => B.isClosed(s, j.date))) }))]);
  const trail = d => D.PATH[d.side].map(k => { const n = d.docs.map(x => x.stage).lastIndexOf(k); return { stage: k, name: D.STAGES[k].name, no: n < 0 ? '' : d.docs[n].no, doc: n, made: ['invoice', 'bill'].includes(k) ? s.entries.filter(e => e.deal === d.id).map(e => ({ id: e.id, no: e.no || e.ref || 'Bill' })) : [] }; });
  function dealRow(d) {
    const x = D.latest(d), state = D.state(s, d), rest = D.left(s, d).total, buy = d.side === 'buy', word = buy ? 'bill' : 'invoice';
    const status = { ended: D.made(s, d).length ? `Closed, nothing more to ${word}` : 'Not going ahead', done: buy ? 'Billed in full' : 'Invoiced in full', part: buy ? 'Partly billed' : 'Partly invoiced', expired: `Expired on ${long(x.until)}`, open: { quote: `Open until ${long(x.until || x.date)}`, proforma: 'Waiting for payment', order: 'To invoice', purchase: 'Waiting for their bill' }[x.stage] }[state];
    return { id: d.id, side: d.side, who: d.who, stage: x.stage, name: D.STAGES[x.stage].name, no: x.no, date: x.date, what: x.items[0].what + (x.items.length > 1 ? ` and ${x.items.length - 1} more` : ''), total: x.total, left: rest, state, status, over: ['done', 'ended'].includes(state) };
  }
  const dealRows = side => s.deals.filter(d => d.side === side).map(dealRow).sort((a, b) => a.over - b.over || (a.date < b.date ? 1 : -1));
  const draftRow = d => ({ id: d.id, who: d.who, name: D.STAGES[d.stage || 'invoice'].name, page: d.stage ? 'deal.html' : 'invoices.html', what: d.lines.map(l => l.what).filter(Boolean).join(', '), total: I.invoice(s, d).total });
  function sendFiles(x, at) { x.files.forEach(f => { if (f.share && !f.sent) f.sent = at; }); }
  const roleOf = e => e.kind === 'earn' && e.what !== 'Interest' ? 'customer' : e.kind === 'spend' && e.what !== 'Salaries' && e.who !== 'Cash count' ? 'supplier' : '';
  const names = role => [...new Set([...s.entries.filter(e => e.who && roleOf(e) === role).map(e => B.person(s, e.who)), ...Object.keys(s.contacts).filter(w => s.contacts[w].role === role && !s.contacts[w].joined)])].sort((a, b) => a.localeCompare(b));
  const freshInvoice = x => ({ id: null, who: '', person: { gstin: '', state: '', address: '', email: '' }, date: s.today, terms: s.us.terms, ref: '', files: [], lines: [{ what: '', code: '', qty: 1, price: '', rate: 18 }], from: null, ...x });
  const personOf = who => { const c = s.contacts[who] || {}; return { gstin: c.gstin || '', state: c.state || '', address: c.address || '', email: c.email || '', pan: c.pan || '' }; };
  const asLine = i => ({ what: i.what, code: i.code, qty: i.qty, price: ui.plain(i.price), rate: i.rate });
  function keepPerson(who, p, x = {}) {
    const n = I.gstNumber(p.gstin), state = n.state || p.state || '', c = { ...s.contacts[who], ...copy(p), gstin: n.value || '', state, inter: !!state && state !== s.us.state, ...x };
    Object.keys(c).forEach(k => { if (c[k] === '') delete c[k]; });
    s.contacts[who] = c;
  }
  /* Zoho's sample figures carry the first names of accounts, so follow any renaming */
  function renamed(both) { const first = g.SAMPLE().accounts, fix = o => Object.fromEntries(Object.entries(o).map(([k, v]) => { const a = first.find(x => x.name === k); return [a ? name(a.id) : k, v]; })); return { ours: fix(both.ours), z: fix(both.z) }; }
  /* An opening balance is parked where the accountant will see it. Once April is closed, a new account opens on the first open day. */
  function openWith(id, amt) {
    const had = s.opening[id];
    if (had === undefined && B.isClosed(s, s.start)) s.openedOn[id] = B.addMonths(s.closed, 1) + '-01';
    s.opening[id] = amt;
    if (!s.openedOn[id] && amt !== (had || 0)) s.opening['Opening balances to check'] = (s.opening['Opening balances to check'] || 0) - amt + (had || 0);
  }
  const done = v => { save(); return Promise.resolve(copy(v)); };

  g.api = {
    today: () => s.today,
    company: () => s.company,
    reset() { s = D.sample(B.start()); s.imports = []; s.layouts = {}; save(); },
    /* Opens on last month until it is finished, then on this month. */
    startPeriod() { const last = B.addMonths(s.today.slice(0, 7), -1); return s.lines.some(l => B.open(l) && l.date.startsWith(last)) ? last : s.today.slice(0, 7); },
    hasAccount: id => !!B.account(s, id),
    limits: () => ({ first: s.start, last: s.today }),
    accounts(key) {
      const p = B.period(key), b = B.balances(s, p.to), left = f => s.lines.filter(l => B.open(l) && f(l));
      const list = s.accounts.filter(a => !a.closed || b[a.name] || s.lines.some(l => l.acct === a.id && within(l.date, p))).map(a => ({ ...a, stated: stated(a), books: b[a.name] || 0, statement: stated(a) ? (p.to < (s.openedOn[a.id] || '') ? 0 : s.opening[a.id]) + B.sum(s.lines.filter(l => l.acct === a.id && l.date <= p.to), l => l.amt) : b[a.name] || 0,
        left: left(l => l.acct === a.id && within(l.date, p)).length, unmatched: B.sum(left(l => l.acct === a.id && l.date <= p.to), l => abs(l.amt)) }));
      const elsewhere = {};
      left(l => !within(l.date, p)).forEach(l => { const m = l.date.slice(0, 7), w = elsewhere[m] = elsewhere[m] || { key: m, label: B.monthName(m), n: {} }; w.n[l.acct] = (w.n[l.acct] || 0) + 1; });
      let run = s.opening.cash;
      const cash = B.journal(s).filter(j => j.ref && !j.gone).flatMap(j => j.rows.filter(r => r[0] === name('cash')).map(r => ({ date: j.date, id: j.ref, text: label(B.entry(s, j.ref)), who: B.entry(s, j.ref).who, amt: r[1], run: run += r[1] }))).filter(r => within(r.date, p));
      return done({ list, rows: s.lines.filter(l => within(l.date, p)).map(row), cash, elsewhere: Object.values(elsewhere).sort((a, c) => a.key < c.key ? -1 : 1), cats: B.CATS, moves: B.MOVES, current: within(s.today, p) });
    },
    /* You counted your cash. What the book is short or over by becomes one entry. */
    cashFix(diff, what) {
      if (diff < 0 && what !== 'Personal') B.create(s, { kind: 'spend', date: s.today, who: 'Cash count', what, base: -diff, bill: false, cash: true });
      else B.create(s, { kind: 'move', date: s.today, what: diff < 0 ? 'Owner took money out' : 'Owner put money in', base: abs(diff), cash: true });
      return done(true);
    },
    accept(id) { B.accept(s, line(id)); return done(row(line(id))); },
    undo(id) { B.undo(s, line(id)); return done(row(line(id))); },
    openEntries(id) { const d = Math.sign(line(id).amt); return done(s.entries.filter(e => e.kind !== 'move' && B.sign(e) === d && B.balance(e) > 0).map(view)); },
    matchTo(id, entryId, reason, rate) {
      const l = line(id), e = B.entry(s, entryId), gap = B.balance(e) - abs(l.amt);
      const note = Invoicing.nextNote(s), adj = !gap || reason === 'due' ? null : reason === 'tds' ? { type: 'tds', rate, amt: gap, label: `TDS ${rate}%` } : reason === 'fee' ? B.fee(gap)
        : reason === 'credit' ? { type: 'credit', ...(e.kind === 'earn' ? { no: note } : {}), amt: gap, label: e.kind === 'earn' ? `Credit note ${note}` : 'Price reduced' } : { type: 'round', amt: gap, label: 'Rounded off' };
      B.match(s, l, [{ e, amt: abs(l.amt) }], adj);
      return done(row(l));
    },
    transferFromLine(id, other) { const l = line(id); B.matchTransfer(s, l, other); return done(row(l)); },
    addFromLine(id, d) { // d: kind, who, what, rate, bill. The bank amount includes GST.
      const l = line(id), total = abs(l.amt), base = d.rate ? Math.round(total * 100 / (100 + d.rate)) : total;
      const e = B.create(s, { date: l.date, who: '', bill: false, ...d, base, fromLine: id });
      const off = B.totalOf(e) - total;
      B.match(s, l, [{ e, amt: total }], off ? { type: 'round', amt: off, label: 'Rounded off' } : null);
      return done(row(l));
    },
    book(key) {
      const p = B.period(key), all = s.entries.map(view).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      return done({ rates: I.ratesOn(s), rows: all.filter(e => within(e.date, p)), due: all.filter(e => e.kind !== 'move' && e.balance && e.date <= p.to), accounts: s.accounts.filter(a => !a.closed || s.entries.some(e => e.paid.some(x => x.acct === a.id))), cats: B.CATS, moves: Object.keys(B.MOVES), people: [...new Set(s.entries.map(e => e.who).filter(Boolean))],
        date: within(s.today, p) || s.today < p.from ? s.today : p.to });
    },
    /* ---- statements ---- */
    statements: () => done({
      accounts: s.accounts.filter(a => stated(a) && !a.closed).map(a => { const own = s.lines.filter(l => l.acct === a.id); return { ...a, lines: own.length, to: own.length ? own[own.length - 1].date : null, imports: s.imports.filter(i => i.acct === a.id) }; }), start: s.start,
    }),
    layout: acct => done(s.layouts[acct] || null),
    /* What adding these lines would do, before anything is added */
    preview(acct, read) {
      const own = s.lines.filter(l => l.acct === acct), again = Statement.repeats(own, read.lines), first = read.lines[0] && read.lines[0].date;
      const lines = read.lines.map((l, i) => ({ ...l, state: l.date < s.start ? 'early' : again[i] ? 'again' : B.isClosed(s, l.date) ? 'closed' : 'new' }));
      const had = first ? (s.opening[acct] || 0) + B.sum(own.filter(l => l.date < first), l => l.amt) : 0, prior = own.filter(l => l.date < first).pop();
      return done({ lines, fresh: lines.filter(l => l.state === 'new').length, closed: lines.filter(l => l.state === 'closed').length, closedTo: B.closedText(s), again: lines.filter(l => l.state === 'again').length, early: lines.filter(l => l.state === 'early').length,
        // The file starts from a different balance than the one we ended on: something in between is missing.
        gap: read.opening !== null && first >= s.start && own.length ? read.opening - had : 0, since: prior ? prior.date : null });
    },
    addAccount(d) { // the opening balance is parked where the accountant will see it
      const id = 'a' + (s.accounts.length + 1), name = B.accountName(d.bank, d.type, d.no);
      s.accounts.splice(s.accounts.length - 1, 0, { id, name, short: B.shortName(name), no: d.no, type: d.type });
      openWith(id, d.opening);
      B.stamp(s, `Added account ${name}, opening balance ${rs(d.opening)}`);
      return done(id);
    },
    addStatement(acct, file, lines, layout) {
      const top = Math.max(0, ...s.lines.map(l => +(/^N(\d+)$/.exec(l.id) || [0, 0])[1])), id = 'I' + (1 + Math.max(0, ...s.imports.map(i => +i.id.slice(1))));
      const added = lines.map((l, i) => ({ id: 'N' + (top + i + 1), acct, date: l.date, text: l.text, amt: l.amt, links: [], file: id }));
      s.lines.push(...added); s.lines.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      if (added.length && added[added.length - 1].date > s.today) s.today = added[added.length - 1].date;
      s.layouts[acct] = layout;
      s.imports.push({ id, acct, file, at: new Date().toISOString(), lines: added.length, from: added[0].date, to: added[added.length - 1].date });
      B.stamp(s, `Added ${added.length} lines to ${name(acct)} from ${file}`);
      const ids = new Set(added.map(l => l.id));
      for (const l of s.lines.filter(x => ids.has(x.id))) if (B.open(l)) { const why = B.certain(s, l); if (why && B.accept(s, l)) s.lines.filter(x => x.links.some(k => l.links.some(m => m.id === k.id))).forEach(x => { x.why = why; }); }
      return this.imported(id);
    },
    imported(id) {
      const i = s.imports.find(x => x.id === id);
      return done({ ...i, account: name(i.acct), rows: s.lines.filter(l => l.file === id).map(l => ({ ...row(l), why: l.why })) });
    },
    removeStatement(id) {
      const i = s.imports.find(x => x.id === id);
      s.lines.filter(l => l.file === id && !B.open(l)).forEach(l => B.undo(s, l));
      s.lines = s.lines.filter(l => l.file !== id); s.imports = s.imports.filter(x => x !== i);
      B.stamp(s, `Removed ${i.file} and its ${i.lines} lines from ${name(i.acct)}`);
      return done(true);
    },
    entry: id => done({ ...view(B.entry(s, id)), company: s.company }),
    add: d => done(view(B.create(s, d))),
    change(id, field, value) {
      if (field === 'who') value = B.person(s, value);
      const e = B.entry(s, id), was = e[field], posted = B.own(s, e), show = v => field === 'base' ? rs(v) : field === 'rate' ? v + '%' : field === 'bill' ? (v ? 'received' : 'missing') : v || 'empty';
      if (was === value) return done(view(e));
      e[field] = value; if (field === 'what') delete e.head;
      if (e.kind === 'spend' && B.NO_CREDIT.includes(e.what)) e.noitc = !!B.gstOf(e);
      if (field === 'who') e.inter = !!(s.contacts[value] || {}).inter;
      const now = B.own(s, e), facts = j => j && JSON.stringify([j.date, j.rows]);
      s.undone.push(...posted.filter((j, i) => facts(j) !== facts(now[i])).map(j => ({ ref: id, ...j })));
      B.stamp(s, `Changed ${{ base: 'amount', rate: 'GST', who: 'who', what: 'what for', date: 'date', bill: 'bill' }[field]} on ${e.no || e.who || e.id} from ${show(was)} to ${show(value)}`);
      return done(view(e));
    },
    /* ---- invoices ---- */
    invoices(key) {
      const p = B.period(key), bank = seen(), all = s.entries.filter(invoiceLike).map(e => paper(e, bank)).sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.no < b.no ? 1 : -1), unpaid = all.filter(e => e.balance).sort((a, b) => a.due < b.due ? -1 : 1);
      return done({ unpaid, rows: all.filter(e => within(e.date, p)), drafts: s.drafts.filter(d => d.stage !== 'purchase').map(draftRow), deals: dealRows('sell'),
        sums: { due: B.sum(unpaid, e => Math.max(e.balance, 0)), back: B.sum(unpaid, e => e.over.refund), advance: B.sum(unpaid, e => e.over.advance), late: B.sum(unpaid.filter(e => e.state === 'late'), e => e.balance), seen: unpaid.filter(e => e.state === 'seen').length } });
    },
    us: () => B.seller(s),
    states: () => I.STATES,
    paper: id => { const e = B.entry(s, id); return done(e ? paper(e) : null); },
    lists: () => done({ customers: names('customer'), suppliers: names('supplier'), things: s.things, cats: B.CATS.filter(c => c !== 'Salaries').concat('Other'), rates: I.ratesOn(s) }),
    person: said => { const who = B.person(s, said); return done(s.contacts[who] ? { who, ...personOf(who), terms: s.contacts[who].terms ?? s.us.terms, last: (s.entries.filter(e => e.kind === 'spend' && e.who === who).pop() || {}).what || '', rate: (s.entries.filter(e => e.who === who).pop() || {}).rate } : null); },
    draft({ id, copy: like, from, deal }) {
      const saved = s.drafts.find(d => d.id === id || (deal && !d.stage && d.deal === deal)), it = deal && D.deal(s, deal), e = B.entry(s, like || from);
      if (saved) return done(saved);
      if (it) { // everything not invoiced yet; the owner can lower the quantities to invoice a part
        const x = D.latest(it), rest = D.left(s, it).lines, who = B.person(s, it.who), p = personOf(who);
        return done(freshInvoice({ who, person: { ...p, address: p.address || x.buyer.address || '', email: p.email || x.buyer.email || '' }, terms: x.terms, ref: x.ref, deal, lines: rest.filter(l => l.qty).map(l => ({ ...asLine(x.items[l.of]), qty: l.qty, of: l.of })) }));
      }
      if (!e) return done(freshInvoice());
      return done(freshInvoice({ who: B.person(s, e.who), person: personOf(B.person(s, e.who)), terms: (s.contacts[B.person(s, e.who)] || {}).terms ?? s.us.terms, lines: paper(e).items.map(asLine), from: from || null }));
    },
    quote(d) {
      const q = I.invoice(s, d), it = d.deal && D.deal(s, d.deal); if (!it) return done(q);
      const now = D.left(s, it).lines, x = D.latest(it), used = of => B.sum(q.real.filter(i => i.of === of), i => i.qty);
      return done({ ...q, deal: { id: it.id, no: x.no, files: filesOf(it).map(f => ({ ...f, own: false })), over: now.some(l => used(l.of) > l.qty + 1e-6), rest: Math.round(B.sum(now, l => { const i = x.items[l.of]; return (i.amt + i.gst) * Math.max(0, l.qty - used(l.of)) / i.qty; })) } });
    },
    saveDraft(d) {
      const x = copy(d);
      if (!x.id) x.id = 'D' + (1 + Math.max(0, ...s.drafts.map(o => +o.id.slice(1))));
      const i = s.drafts.findIndex(o => o.id === x.id);
      i < 0 ? s.drafts.push(x) : s.drafts[i] = x;
      return done(x.id);
    },
    dropDraft(id) { s.drafts = s.drafts.filter(d => d.id !== id); return done(true); },
    /* The number is given only now, so a draft that is thrown away never leaves a hole in the numbers. */
    send(d, how) {
      const q = I.invoice(s, d); if (q.wrong.length) return done({ wrong: q.wrong });
      const who = B.person(s, d.who.trim()), rates = [...new Set(q.real.map(i => i.rate))];
      keepPerson(who, d.person, { terms: +d.terms });
      const e = (d.from && B.entry(s, d.from)) || { id: q.no, kind: 'earn', adj: [], paid: [] };
      Object.assign(e, { no: q.no, date: d.date, due: q.due, who, what: q.real[0].what + (q.real.length > 1 ? ` and ${q.real.length - 1} more` : ''), base: q.base, rate: rates.length === 1 ? rates[0] : null, items: q.real, inter: q.inter, seller: B.seller(s), buyer: { name: who, ...copy(d.person), gstin: I.gstNumber(d.person.gstin).value || '', state: q.state }, sent: [{ on: s.today, how }], ref: (d.ref || '').trim(), files: [...(e.files || []), ...copy(d.files || []).map(f => ({ ...f, at: q.no }))], ...(d.deal ? { deal: d.deal } : {}) });
      sendFiles(e, q.no);
      delete e.fromLine;
      if (!s.entries.includes(e)) s.entries.push(e);
      s.drafts = s.drafts.filter(x => x.id !== d.id);
      B.stamp(s, `Sent invoice ${q.no} to ${who}, ${rs(q.total)}, ${{ email: 'by email', whatsapp: 'on WhatsApp', self: 'to hand over yourself' }[how]}`);
      return done({ id: e.id });
    },
    resend(id, how) { const e = B.entry(s, id); (e.sent ||= []).push({ on: s.today, how }); if (e.files) sendFiles(e, e.no); B.stamp(s, `Sent ${e.no} again`); return done(paper(e)); },
    message(d) { // the words that go with an invoice, before or after it has a number
      const e = d.no ? d : { ...I.invoice(s, d), who: d.who };
      return done(d.no && d.late > 0 ? `Hello, a reminder that invoice ${e.no} for ${rs(e.total)} was due on ${long(e.due)}. ${rs(e.balance)} is still to be paid. If you have already paid, please share the payment reference.\n\n${s.company}`
        : `Hello, here is invoice ${e.no} for ${rs(e.total)}. Please pay by ${long(e.due)}${s.us.upi ? ` to UPI ${s.us.upi}, or` : ''} to the bank account on the invoice.\n\n${s.company}`);
    },
    /* Yours to a customer gets the next number. A supplier's carries the number printed on it. Always dated today, so a closed year is never touched. */
    credit(id, amt, why, theirs) {
      const e = B.entry(s, id), mine = e.kind === 'earn', no = mine ? I.nextNote(s) : (theirs || '').trim(), left = e.gone ? 0 : B.totalOf(e) - B.credited(e);
      if (!mine && !no) return done({ wrong: 'Add the number printed on their credit note.' });
      // Like bill numbers, a supplier may start their numbers again each year.
      if (!mine && s.entries.some(x => x.kind === 'spend' && B.person(s, x.who) === B.person(s, e.who) && x.adj.some(a => a.type === 'credit' && I.same(a.no, no) && I.year(a.date).key === I.year(s.today).key && !a.back && !a.undoes))) return done({ wrong: `You already have credit note ${no} from ${e.who} this year.` });
      if (!(amt > 0) || amt > left) return done({ wrong: `Enter an amount up to ${rs(left)}.` });
      e.adj.push({ type: 'credit', no, amt, label: `Credit note ${no}`, why, date: s.today });
      B.stamp(s, `Credit note ${no} for ${rs(amt)} ${mine ? `on ${e.no}` : `from ${e.who}`}: ${why}`);
      return done({ no, back: Math.max(0, -B.balance(e)) });
    },
    payCash(id) { const e = B.entry(s, id), amt = B.balance(e); e.paid.push({ acct: 'cash', amt, date: s.today }); B.stamp(s, `${(e.kind === 'earn') === (amt > 0) ? 'Received' : 'Paid'} ${rs(abs(amt))} in cash for ${e.no || e.who}`); return done(paper(e)); },
    undoCash: (id, i, why) => done(B.undoCash(s, id, i, why)),
    undoNote: (id, i, why) => done(B.undoNote(s, id, i, why)),
    remove: (id, why) => done(B.remove(s, id, why)),
    cashNote: amt => amt >= I.CASH.take ? `The law doesn’t allow taking ${rs(I.CASH.take)} or more in cash. Ask for a bank payment.` : '',
    /* ---- quotes, proformas, sales orders and purchase orders ---- */
    stages: () => D.STAGES,
    draftStage: id => (s.drafts.find(d => d.id === id) || {}).stage,
    deal(id) {
      const d = D.deal(s, id); if (!d) return done(null);
      const r = dealRow(d), n = D.PATH[d.side].indexOf(r.stage);
      return done({ ...r, docs: d.docs.map(x => ({ ...x, name: D.docName(x), stateName: I.STATES[x.buyer.state] || '', who: x.buyer.name })), files: filesOf(d), trail: trail(d), next: r.over ? [] : r.state === 'part' ? D.PATH[d.side].slice(-1) : D.PATH[d.side].slice(n + 1),
        made: s.entries.filter(e => e.deal === id).map(e => ({ id: e.id, no: e.no || e.ref || 'Bill', date: e.date, total: B.totalOf(e), cancelled: !D.made(s, d).includes(e) })) });
    },
    /* Starting one: new, the next stage of a deal, a change to the stage it is at, or another like it */
    dealDraft({ id, stage, deal, copy: like }) {
      const saved = s.drafts.find(d => d.id === id || (deal && d.deal === deal && d.stage === stage)); if (saved) return done(saved);
      const it = D.deal(s, deal || like), blank = { ...freshInvoice(), stage: stage || (it ? D.latest(it).stage : 'quote'), valid: 15, by: '', cat: '' };
      if (!it) return done(blank);
      const x = D.latest(it), who = B.person(s, it.who);
      return done({ ...blank, who, person: { ...personOf(who), ...(s.contacts[who] ? {} : x.buyer) }, terms: x.terms, cat: x.cat, lines: x.items.map(asLine), ...(deal ? { deal, ref: x.ref, by: x.by } : {}) });
    },
    dealQuote: d => done(D.paper(s, d)),
    sendDeal(d, how) {
      const who = B.person(s, d.who.trim()), n = I.gstNumber(d.person.gstin), r = D.send(s, d, how, { who, seller: B.seller(s), buyer: { name: who, ...copy(d.person), gstin: n.value || '' } });
      if (r.wrong) return done(r);
      const had = s.contacts[who]; keepPerson(who, d.person, { ...(d.stage === 'purchase' ? {} : { terms: +d.terms }), ...(had ? {} : { role: d.stage === 'purchase' ? 'supplier' : 'customer' }) });
      r.deal.files.push(...copy(d.files || []).map(f => ({ ...f, at: D.latest(r.deal).no }))); sendFiles(r.deal, D.latest(r.deal).no);
      s.drafts = s.drafts.filter(x => x.id !== d.id && x.deal !== r.deal.id); // drafts of a later stage were made from the old document
      B.stamp(s, `Sent ${D.STAGES[d.stage].name.toLowerCase()} ${r.no} to ${who}, ${rs(D.latest(r.deal).total)}`);
      return done({ id: r.deal.id });
    },
    resendDeal(id, how) { const d = D.deal(s, id), x = D.latest(d); x.sent.push({ on: s.today, how }); sendFiles(d, x.no); B.stamp(s, `Sent ${x.no} again`); return done(true); },
    endDeal(id, on) { const d = D.deal(s, id), x = D.latest(d); d.ended = on ? s.today : ''; if (on) s.drafts = s.drafts.filter(y => y.deal !== id); B.stamp(s, `${on ? 'Closed' : 'Opened again'} ${x.no}, ${d.who}`); return done(true); },
    dealMessage(d) {
      const q = d.docs ? D.latest(d) : { ...D.paper(s, d), stage: d.stage }, t = `${q.no} for ${rs(q.total)}`;
      return done({ quote: `Hello, here is our quote ${t}. It is open until ${long(q.until || s.today)}. Tell us if you would like to go ahead.`, proforma: `Hello, here is proforma invoice ${t}. Please pay${s.us.upi ? ` to UPI ${s.us.upi}, or` : ''} to the bank account on it. The tax invoice follows.`,
        order: `Hello, thank you for your order. Here is our confirmation ${t}.`, purchase: `Hello, please see our purchase order ${t}. Write ${q.no} on your bill.` }[q.stage] + `\n\n${s.company}`);
    },
    /* ---- attachments: any number, on a draft, a stage, an invoice or a bill. They are only for you unless marked to go along. ---- */
    newFiles(list, at) { return done(list.map(name => ({ id: 'F' + (s.fileNo = (s.fileNo || 0) + 1), name, at: at || '', on: s.today, share: false, sent: '' }))); },
    attach(id, list) { const x = holder(id), at = x.docs ? D.latest(x).no : x.no || ''; (x.files ||= []).push(...list.map(name => ({ id: 'F' + (s.fileNo = (s.fileNo || 0) + 1), name, at, on: s.today, share: false, sent: '' }))); B.stamp(s, `Attached ${list.join(', ')} to ${at || x.who || x.what || x.text}`); return done(filesOf(x)); },
    detach(id, f) { const x = holder(id), it = filesOf(x).find(y => y.id === f); if (!it || !it.own) return done(filesOf(x)); x.files = x.files.filter(y => y.id !== f); B.stamp(s, `Removed the attachment ${it.name}`); return done(filesOf(x)); },
    share(id, f, on) { const x = D.deal(s, id) || B.entry(s, id), it = (x.files || []).find(y => y.id === f); if (it && !it.sent) it.share = on; return done(filesOf(x)); },
    /* ---- bills ---- */
    bills(key) {
      const p = B.period(key), bank = seen(), all = s.entries.filter(billLike).map(e => paper(e, bank)).sort((a, b) => a.date < b.date ? 1 : -1), unpaid = all.filter(e => e.balance).sort((a, b) => a.due < b.due ? -1 : 1);
      return done({ unpaid, rows: all.filter(e => within(e.date, p)), deals: dealRows('buy'), drafts: s.drafts.filter(d => d.stage === 'purchase').map(draftRow), missing: s.entries.filter(e => e.kind === 'spend' && !e.bill && !e.gone).map(view).reverse(),
        sums: { due: B.sum(unpaid, e => Math.max(e.balance, 0)), back: B.sum(unpaid, e => e.over.refund), advance: B.sum(unpaid, e => e.over.advance), late: B.sum(unpaid.filter(e => e.state === 'late'), e => e.balance), seen: unpaid.filter(e => e.state === 'seen').length } });
    },
    billForm(id, deal) {
      const e = B.entry(s, id), base = { entry: null, who: '', person: personOf(''), what: '', ref: '', date: s.today, due: '', parts: [{ total: '', rate: 18 }], keep: true, claim: true, cash: false, file: '', files: [], deal: '' }, it = D.deal(s, deal);
      if (it) { const x = D.latest(it), part = D.left(s, it).share, by = {}; x.items.forEach(i => { by[i.rate] = (by[i.rate] || 0) + i.amt + i.gst; }); return done({ ...base, deal, who: it.who, person: personOf(it.who), what: x.cat, parts: Object.entries(by).map(([rate, amt]) => ({ total: ui.plain(Math.round(amt * part)), rate: +rate })) }); }
      if (!e) return done(base);
      return done({ ...base, entry: e.id, who: e.who, person: personOf(e.who), what: B.CATS.includes(e.what) ? e.what : 'Other', ref: e.ref || '', date: e.billDate || e.date, due: e.due || '', parts: e.items ? e.items.map(i => ({ total: ui.plain(i.amt + i.gst), rate: i.rate })) : [{ total: ui.plain(B.totalOf(e)), rate: e.bill ? e.rate : 0 }], claim: !e.noitc, file: e.file || '', files: copy(e.files || []), deal: e.deal || '' });
    },
    billQuote(d) {
      const q = I.bill(s, d), it = d.deal && D.deal(s, d.deal), rest = it && D.left(s, it, d.entry).total;
      return done({ ...q, po: it ? { files: filesOf(it).map(f => ({ ...f, own: false })), id: it.id, no: D.latest(it).no, total: D.latest(it).total, left: rest, diff: q.total - rest } : null,
        orders: it || !d.who.trim() ? [] : dealRows('buy').filter(r => !r.over && B.person(s, r.who) === B.person(s, d.who.trim())) });
    },
    saveBill(d) {
      const q = I.bill(s, d); if (q.wrong.length) return done({ wrong: q.wrong });
      const old = d.entry && B.entry(s, d.entry), who = old && old.who === d.who.trim() ? old.who : B.person(s, d.who.trim()), rates = [...new Set(q.items.map(i => i.rate))], had = old && old.bill, was = old && B.totalOf(old);
      keepPerson(who, d.person);
      const e = old || B.create(s, { kind: 'spend', date: q.counts, who, what: d.what, base: q.base, items: q.items });
      Object.assign(e, { who, what: d.what, date: q.counts, due: q.due, ref: d.ref.trim(), base: q.base, rate: rates.length === 1 ? rates[0] : null, items: q.items, inter: q.inter, bill: true, noitc: !!q.gst && !q.claim, file: d.file, files: copy(d.files || []), ...(d.deal ? { deal: d.deal } : {}) });
      delete e.fromLine; if (q.counts !== d.date) e.billDate = d.date; else delete e.billDate;
      e.adj = q.paid ? [] : e.adj.filter(a => a.type !== 'tds');
      if (q.tds) e.adj.push({ type: 'tds', rate: q.rule.rate, amt: q.tds, label: `TDS ${q.rule.rate}%`, why: q.rule.why, date: q.counts });
      if (q.late) B.stamp(s, `The bill from ${who} is dated ${long(d.date)}, in a closed month, so it counts from ${long(q.counts)}`);
      if (d.cash && !q.paid && q.pay) e.paid.push({ acct: 'cash', amt: q.pay, date: s.today });
      if (old) B.stamp(s, had ? `Changed the bill from ${who}: ${rs(was)} to ${rs(q.total)}` : `Added the missing bill from ${who}, ${rs(q.total)}`);
      if (q.tds) B.stamp(s, `Kept back ${rs(q.tds)} TDS from ${who}`);
      return done({ id: e.id });
    },
    tax(key) {
      const p = B.period(key), b = B.balances(s, p.to), j = B.journal(s).filter(x => x.ref), by = {}, months = [];
      const gst = (m, side) => B.sum(j.filter(x => x.date.startsWith(m)), x => B.sum(x.rows.filter(r => B.GST_HEADS.includes(r[0]) && r[0].endsWith(side)), r => r[1]));
      for (let m = p.from.slice(0, 7); m <= p.to.slice(0, 7) && m <= s.today.slice(0, 7); m = B.addMonths(m, 1)) {
        const next = B.addMonths(m, 1), paid = what => { const e = s.entries.find(x => x.what === what && x.of === m && B.paidOf(x)); return e ? `Paid ${ui.day(e.date)}` : null; };
        const due = day => { const d = day === '07' ? Invoicing.tdsDue(m) : `${next}-${day}`; return `${d < s.today ? 'Was due' : 'Due'} ${long(d)}`; };
        const collected = -gst(m, 'collected'), purchases = gst(m, 'on purchases');
        months.push({ key: m, label: B.monthName(m), over: m < s.today.slice(0, 7), collected, purchases, gst: collected - purchases, gstDue: paid('GST paid') || due('20'), gstPaid: !!paid('GST paid'), gstBy: `${next}-20`, tdsBy: Invoicing.tdsDue(m),
          tds: B.sum(s.entries.filter(e => e.kind === 'spend'), e => B.sum(e.adj.filter(a => a.type === 'tds' && a.date.startsWith(m)), a => a.amt) - (e.gone && e.gone.on.startsWith(m) ? B.sum(e.adj.filter(a => a.type === 'tds'), a => a.amt) : 0)), tdsDue: paid('TDS paid') || due('07'), tdsPaid: !!paid('TDS paid'), check: `Checked against suppliers’ returns on ${long(next + '-14')}`,
          openLines: s.lines.filter(l => B.open(l) && l.date.startsWith(m)).length });
      }
      s.entries.filter(e => e.kind === 'earn').forEach(e => e.adj.filter(a => a.type === 'tds' && a.date <= p.to).forEach(a => { const p = B.person(s, e.who), w = by[p] = by[p] || { who: p, amt: 0 }; w.amt += a.amt; }));
      Object.values(by).forEach(w => { w.seen = Math.min(w.amt, B.sum(Object.keys(s.reported).filter(n => B.person(s, n) === w.who), n => s.reported[n])); });
      return done({ label: p.label, months, tds: Object.values(by).sort((a, c) => (c.amt - c.seen) - (a.amt - a.seen)), missing: s.entries.filter(e => e.kind === 'spend' && !e.bill && !e.gone && within(e.date, p)).map(view) });
    },
    /* Tax that is late or due within a week. A challan already on a statement counts as paid. */
    async dues() {
      const { months } = await this.tax(I.year(s.today).key), soon = I.addDays(s.today, 7);
      const sent = new Set(s.lines.filter(B.open).map(l => [B.suggest(s, l).move, B.addMonths(l.date.slice(0, 7), -1)].join()));
      return done(months.filter(m => m.over).flatMap(m => [['TDS', m.tds, m.tdsPaid, m.tdsBy], ['GST', m.gst, m.gstPaid, m.gstBy]].filter(([what, amt, paid, by]) => amt > 0 && !paid && by <= soon && !sent.has(`${what} paid,${m.key}`))
        .map(([what, amt, , by]) => ({ what, amt, by, late: by < s.today, month: m.key, label: m.label, soFar: m.openLines > 0 }))));
    },
    /* ---- settings: nothing here changes an invoice already sent, and every change is in the log ---- */
    settings: () => done({ company: { name: s.company, gstin: s.us.gstin, address: s.us.address, email: s.us.email, upi: s.us.upi, payTo: s.us.payTo, prefix: s.us.prefix, next: Math.max(I.used(s, s.us.prefix) + 1, s.us.next || 1), terms: s.us.terms },
      accounts: s.accounts.map(a => ({ ...a, balance: B.balances(s)[a.name] || 0, opening: s.opening[a.id] || 0, left: s.lines.filter(l => l.acct === a.id && B.open(l)).length })), things: s.things, start: s.start, last: s.entries.filter(e => e.no).map(e => e.no).pop() }),
    companyCheck: d => done({ ...I.company(s, d), stateName: I.STATES[I.company(s, d).state] || '' }),
    saveCompany(d) {
      const q = I.company(s, d); if (q.wrong.length) return done({ wrong: q.wrong });
      const old = { name: s.company, ...s.us }, now = { ...s.us, gstin: I.gstNumber(d.gstin).value, state: q.state, address: d.address.trim(), email: d.email.trim(), upi: d.upi.trim(), payTo: d.payTo, prefix: q.prefix, next: q.next, terms: +d.terms };
      s.company = d.name.trim(); s.us = now;
      Object.values(s.contacts).forEach(c => { const st = c.state || (c.gstin || '').slice(0, 2); if (st) c.inter = st !== q.state; });
      const words = { name: 'name', gstin: 'GST number', address: 'address', email: 'email', upi: 'UPI', payTo: 'bank account on invoices', prefix: 'start of invoice numbers', next: 'next invoice number', terms: 'usual days to pay' };
      const shown = (k, v) => k === 'payTo' ? name(v) : v === '' ? 'empty' : v;
      Object.keys(words).forEach(k => { const a = old[k], b = k === 'name' ? s.company : now[k]; if (a !== b && k !== 'next') B.stamp(s, `Changed your ${words[k]} from ${shown(k, a)} to ${shown(k, b)}`); });
      return done({ ok: true });
    },
    gstRates: () => done(I.GST_RATES.map(r => ({ ...r, on: s.us.gst.includes(r.rate) }))),
    setRate(rate, on) { // only what can be picked from now on; nothing recorded changes
      const using = s.things.filter(t => t.rate === rate).map(t => t.what);
      if (!on && using.length) return done({ wrong: `${using.slice(0, 3).join(', ')}${using.length > 3 ? ` and ${using.length - 3} more` : ''} in What you sell ${using.length === 1 ? 'uses' : 'use'} ${rate}%. Change that first.` });
      s.us.gst = on ? [...new Set([...s.us.gst, rate])].sort((a, b) => a - b) : s.us.gst.filter(r => r !== rate);
      B.stamp(s, `Turned ${on ? 'on' : 'off'} GST ${rate}%`); return done(true);
    },
    saveMoney(d) { // a bank account, card or cash
      const wrong = [], old = d.id && B.account(s, d.id), digits = (d.number || '').replace(/\s/g, ''), type = old ? old.type : d.type, nm = old ? d.name.trim() : d.name.trim() && B.accountName(d.name, type, digits.slice(-4)), ifsc = (d.ifsc || '').trim().toUpperCase(), sum = ui.paise(d.opening) * (type === 'card' ? -1 : 1);
      if (!nm) wrong.push(['name', old ? 'Give the account a name.' : 'Which bank is it with?']);
      else if (s.accounts.some(a => a !== old && I.same(a.name, nm)) || Object.keys(B.balances(s)).some(k => I.same(k, nm) && !(old && k === old.name))) wrong.push(['name', old ? 'That name is already used. Choose another.' : `You already have ${nm}.`]);
      if (type !== 'cash' && !/^\d{4,18}$/.test(digits)) wrong.push(['number', type === 'card' ? 'Add the last 4 digits of the card.' : 'Add the account number, or at least its last 4 digits.']);
      if (type === 'card' && digits.length > 4) wrong.push(['number', 'Only the last 4 digits of a card, please. Never store the full number.']);
      if (ifsc && !I.isIfsc(ifsc)) wrong.push(['ifsc', 'An IFSC has 11 characters: 4 letters, a zero, then 6 more.']);
      if (wrong.length) return done({ wrong });
      const a = old || { id: 'a' + (s.accounts.length + 1), type }, was = old && { ...old, opening: s.opening[old.id] || 0 };
      Object.assign(a, { name: nm, short: B.shortName(nm), no: digits.slice(-4), ...(type === 'bank' ? { number: digits, ifsc } : {}) });
      if (!old) s.accounts.splice(s.accounts.findIndex(x => x.type === 'cash'), 0, a);
      const diff = sum - (s.opening[a.id] || 0);
      openWith(a.id, sum);
      if (!old) B.stamp(s, `Added account ${nm}, opening balance ${rs(sum)}`);
      else { if (was.name !== nm) B.stamp(s, `Renamed account ${was.name} to ${nm}`); if (was.no !== a.no || was.number !== a.number || was.ifsc !== a.ifsc) B.stamp(s, `Changed the account number or IFSC of ${nm}`); if (diff) B.stamp(s, `Changed the opening balance of ${nm} from ${rs(was.opening)} to ${rs(sum)}`); }
      return done({ id: a.id });
    },
    closeMoney(id, closed) {
      const a = B.account(s, id), left = s.lines.filter(l => l.acct === id && B.open(l)).length, bal = B.balances(s)[a.name] || 0, coming = s.entries.some(e => B.transfer(e) && B.balance(e) && [e.from, e.to].includes(id));
      if (closed) {
        const why = bal < 0 ? `You still owe ${rs(-bal)} on it. Pay that first.` : bal ? `It still has ${rs(bal)}. Move that out first.` : left ? `It still has ${left} open ${left === 1 ? 'line' : 'lines'}. Match them first.` : coming ? 'A transfer to or from it isn’t finished yet.' : s.us.payTo === id ? 'Your invoices ask customers to pay into it. Choose another account in Company details first.' : '';
        if (why) return done({ wrong: [['close', why]] });
      }
      a.closed = closed; B.stamp(s, `${closed ? 'Closed' : 'Reopened'} account ${a.name}`);
      return done({ ok: true });
    },
    people(role) {
      return done(names(role).map(who => { const c = s.contacts[who] || {}, es = s.entries.filter(e => B.person(s, e.who) === who && roleOf(e) === role); return { who, gstin: c.gstin || '', state: I.STATES[c.state || (c.gstin || '').slice(0, 2)] || '', year: B.sum(es, e => e.base), due: B.sum(es, B.balance), entries: es.length }; }));
    },
    personForm(who) { const c = s.contacts[who] || {}; return done({ was: who || '', who: who || '', ...personOf(who), onBank: c.onBank || '', terms: c.terms ?? s.us.terms, tds: c.tds || 0, joined: Object.keys(s.contacts).filter(w => s.contacts[w].joined === who), entries: [...s.entries, ...s.deals].filter(e => B.person(s, e.who) === who).length }); },
    savePerson(d, role, join) {
      const wrong = [], who = d.who.trim(), n = I.gstNumber(d.gstin), pan = (d.pan || '').trim().toUpperCase(), old = d.was;
      if (!who) wrong.push(['who', 'Add a name.']);
      else if (who !== old && (s.contacts[who] || {}).joined) wrong.push(['who', `${who} is joined with ${B.person(s, who)}. Separate them there first.`]);
      if (n.wrong) wrong.push(['gstin', n.wrong]);
      if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) wrong.push(['pan', 'A PAN has 10 characters, such as ABCDE1234F.']);
      if (wrong.length) return done({ wrong });
      const all = [...new Set([...names('customer'), ...names('supplier')])], twin = all.find(x => x !== old && I.same(x, who));
      const theirs = twin && (s.contacts[twin] || {}).gstin;
      if (old && theirs && n.value && theirs !== n.value) return done({ wrong: [['who', `${twin} is already in your list with a different GST number, so they can’t be joined. Use a name that tells them apart.`]] });
      if (twin && !join) return done(old ? { twin } : { wrong: [['who', `${twin} is already in your list.`]] });
      if (old && twin) { // a link, not a move: entries already made keep the old name, so audited years aren't touched
        s.contacts[old] = { ...s.contacts[old], joined: twin }; [...s.drafts, ...s.deals].filter(x => x.who === old).forEach(x => { x.who = twin; });
        if (!(s.contacts[twin] || {}).tds && (s.contacts[old] || {}).tds) s.contacts[twin] = { ...s.contacts[twin], tds: s.contacts[old].tds };
        B.stamp(s, `Joined ${old} with ${twin}`); return done({ who: twin });
      }
      const to = who, base = s.contacts[old] || {}, tds = +d.tds;
      if (old && old !== to) {
        s.entries.filter(e => e.who === old).forEach(e => { if (e.no && !e.buyer.name) e.buyer.name = old; e.who = to; });
        [...s.drafts, ...s.deals].filter(x => x.who === old).forEach(x => { x.who = to; });
        if (s.reported[old]) { s.reported[to] = (s.reported[to] || 0) + s.reported[old]; delete s.reported[old]; }
        delete s.contacts[old]; Object.values(s.contacts).filter(c => c.joined === old).forEach(c => { c.joined = to; });
      }
      s.contacts[to] = { ...base };
      keepPerson(to, { gstin: d.gstin, state: d.state, address: d.address.trim(), email: d.email.trim(), pan, onBank: d.onBank.trim() }, { terms: +d.terms });
      const c = s.contacts[to];
      if (old && old !== to && !c.onBank) c.onBank = old; // statements still use the old name
      if (tds) c.tds = tds; else delete c.tds;
      if (!old) c.role = role;
      B.stamp(s, !old ? `Added ${role} ${to}` : old !== to ? `Renamed ${old} to ${to}` : `Changed the details of ${to}`);
      return done({ who: to });
    },
    separate(who) { const from = s.contacts[who].joined; delete s.contacts[who].joined; B.stamp(s, `Separated ${who} from ${from}`); return done(true); },
    dropPerson(who) { if ([...s.entries, ...s.deals].some(e => B.person(s, e.who) === who) || Object.values(s.contacts).some(c => c.joined === who)) return done({ wrong: true }); delete s.contacts[who]; B.stamp(s, `Removed ${who}`); return done(true); },
    saveThing(was, d) {
      const wrong = [], what = d.what.trim(), code = d.code.trim(), price = ui.paise(d.price);
      if (!what) wrong.push(['what', 'Say what you sell.']);
      else if (s.things.some(t => t.what !== was && I.same(t.what, what))) wrong.push(['what', 'This is already in your list.']);
      if (code && !/^(\d{4}|\d{6}|\d{8})$/.test(code)) wrong.push(['code', 'An HSN or SAC code has 4, 6 or 8 digits.']);
      if (price < 0) wrong.push(['price', 'The price can’t be below zero.']);
      if (wrong.length) return done({ wrong });
      const t = { what, code, price, rate: +d.rate }, i = s.things.findIndex(x => x.what === was);
      i < 0 ? s.things.push(t) : s.things[i] = t;
      B.stamp(s, `${i < 0 ? 'Added' : 'Changed'} ${what} in what you sell: ${rs(price)}, GST ${t.rate}%`);
      return done({ ok: true });
    },
    dropThing(what) { s.things = s.things.filter(t => t.what !== what); B.stamp(s, `Removed ${what} from what you sell`); return done(true); },
    /* Who may open the books. The phone is what they sign in with. */
    openers: () => done([...s.openers].sort((a, b) => a.name.localeCompare(b.name))),
    addOpener(d) {
      const wrong = [], name = d.name.trim(), phone = d.phone.replace(/[\s().-]/g, '').replace(/^(?:\+?91|0)([1-9]\d{9})$/, '$1'), same = s.openers.find(p => p.phone === phone);
      if (!name) wrong.push(['name', 'Give their name.']);
      if (!/^([1-9]\d{9}|\+(?!91)[1-9]\d{7,14})$/.test(phone)) wrong.push(['phone', 'Give the phone number as 10 digits, or with + and the country code.']);
      else if (same) wrong.push(['phone', `${same.name} already uses this number.`]);
      if (wrong.length) return done({ wrong });
      s.openers.push({ id: 'u' + Date.now(), name, phone }); B.stamp(s, `Let ${name} open the books`);
      return done({ ok: true });
    },
    /* The keys themselves are never kept, not even here: only what the real page may show. */
    zoho: () => done(s.zoho ? copy(s.zoho) : null),
    connectZoho() { const again = !!s.zoho; s.zoho = { organization: 'Sample Company (made up)', by: s.openers.find(p => p.you).name, since: s.today }; B.stamp(s, again ? 'Replaced the keys for Zoho' : `Connected Zoho, ${s.zoho.organization}`); return done(true); },
    dropZoho() { const was = s.zoho; delete s.zoho; if (was) B.stamp(s, `Disconnected Zoho, ${was.organization}`); return done(true); },
    dropOpener(id) { const p = s.openers.find(x => x.id === id); if (!p || p.you) return done({ wrong: true }); s.openers = s.openers.filter(x => x !== p); B.stamp(s, `${p.name} can no longer open the books`); return done(true); },
    /* ---- the accountant's tools ---- */
    closing() {
      const next = B.nextToClose(s), months = [];
      for (let m = s.start.slice(0, 7); m <= s.today.slice(0, 7); m = B.addMonths(m, 1)) months.push({ key: m, label: B.monthName(m), state: B.isClosed(s, m + '-01') ? 'closed' : m === next ? 'next' : 'later', over: m < s.today.slice(0, 7), gst: -B.headTotal(s, m), open: s.lines.filter(l => B.open(l) && l.date.startsWith(m)).length, again: s.reopened.includes(m), can: B.isClosed(s, m + '-01') && m > s.audited, audited: m <= s.audited });
      return done({ months, next: { key: next, label: B.monthName(next), gst: -B.headTotal(s, next), over: next < s.today.slice(0, 7), ...B.checks(s, next) }, closed: B.closedText(s), year: B.auditYear(s) });
    },
    audit: by => done(B.audit(s, by)),
    closeMonth: () => done(B.close(s)),
    reopenMonth: (m, why) => done(B.reopen(s, m, why)),
    journals: () => done({ list: [...s.journals].reverse().map(j => ({ ...j, total: B.sum(j.rows, r => Math.max(r[1], 0)), later: j.date > s.today })), chart: B.chart(s), kinds: B.KINDS, first: s.closed ? B.nextToClose(s) + '-01' : s.start, today: s.today }),
    postJournal: d => done(B.postJournal(s, d)),
    reverseJournal: id => done(B.reverseJournal(s, id)),
    addHead: (n, kind) => done(B.addHead(s, n, kind)),
    entries(text) {
      const f = text.trim().toLowerCase().replace(/[₹,]/g, '');
      const all = s.entries.filter(e => { const f = B.fixable(s, e); return !f.no || f.audited; }).map(view).sort((a, b) => a.date < b.date ? 1 : -1).filter(e => [e.id, e.no, e.who, e.what, e.ref, e.total / 100, e.base / 100].join(' ').toLowerCase().includes(f));
      return done({ total: all.length, rows: all.slice(0, 30).map(e => ({ ...e, head: B.nowOf(e).head })) });
    },
    fixForm(id) {
      const e = B.entry(s, id); if (!e) return done(null);
      return done({ e: view(e), can: B.fixable(s, e), out: B.removable(s, e), blocked: B.NO_CREDIT, now: B.nowOf(e), chart: B.chart(s).filter(c => !B.GST_HEADS.includes(c.name) && c.name !== 'GST due'), kinds: B.KINDS, rates: I.ratesOn(s), month: B.monthName((B.own(s, e)[0] || e).date.slice(0, 7)), today: s.today,
        posted: B.journal(s).filter(j => j.ref === id || s.journals.some(x => x.id === j.ref && x.fixes === id)) });
    },
    fixPreview: (id, want) => done(B.fix(copy(s), id, want, '')),
    fix: (id, want, why) => done(B.fix(s, id, want, why)),
    accountant(key) {
      const p = B.period(key), b = B.balances(s, p.to < s.today ? p.to : s.today), { ours, z } = renamed(B.zoho(p.to, s.closed, s.reopened)), to = p.to < s.today ? p.to : s.today, n = s.lines.filter(l => B.open(l) && l.date <= p.to).length;
      const notes = {
        'TDS customers deducted': ['Zoho needs fixing', 'Banyan Homes deducted ₹5,900. Zoho recorded ₹5,000.'], 'Customers owe us': ['Zoho needs fixing', 'Zoho still shows ₹900 due from Banyan Homes.'],
        'Bank and gateway fees': ['Zoho needs fixing', 'Zoho booked the gateway’s GST as a cost.'], 'GST due': ['Zoho needs fixing', '₹212.40 of GST credit on the gateway fee wasn’t claimed.'],
      };
      const names = [...new Set([...Object.keys(b), ...Object.keys(z)])].filter(a => b[a] || z[a]).sort(), journal = B.journal(s).filter(j => j.date <= to), byHand = {};
      s.journals.filter(j => j.date <= to).forEach(j => j.rows.forEach(r => { byHand[r[0]] = `Journal ${j.id}`; }));
      s.undone.filter(u => u.date <= to).forEach(u => {
        const e = B.entry(s, u.ref), was = new Map(u.rows), now = new Map(e && B.own(s, e).length ? B.own(s, e)[0].rows : []);
        [...was.keys(), ...now.keys()].filter(a => was.get(a) !== now.get(a)).forEach(a => { byHand[a] ||= `A correction to ${u.ref}`; });
      });
      ['CGST on purchases', 'SGST on purchases'].forEach(a => { notes[a] = ['Zoho needs fixing', '₹106.20 of GST credit on the gateway fee wasn’t claimed.']; });
      return done({ to, closed: B.closedText(s), closedKey: s.closed, accounts: names.filter(a => b[a]).map(a => ({ name: a, amt: b[a] })), before: journal.filter(j => j.date < p.from), journal: journal.filter(j => within(j.date, p)), log: [...s.log].reverse(), openLines: n,
        compare: names.map(a => { const o = b[a] || 0, zz = z[a] || 0; return { name: a, ours: o, zoho: zz, diff: o - zz, note: o === zz ? null : o === (ours[a] || 0) && notes[a] ? notes[a] : byHand[a] ? ['Corrected here', `${byHand[a]} changed this account. Make the same change in Zoho.`] : n ? ['Not matched yet', `Waiting on your ${n} open line${n === 1 ? '' : 's'}.`] : ['Recorded differently', 'This was entered one way here and another way in Zoho. See the change log.'] }; }) });
    },
  };

  /* A closed month never changes, whichever screen asks. The database does this in the real app: here every action that writes
     is tried, and taken back if a closed month would come out different. */
  const writes = ['cashFix', 'accept', 'undo', 'matchTo', 'transferFromLine', 'addFromLine', 'addAccount', 'addStatement', 'removeStatement', 'add', 'change', 'send', 'credit', 'undoCash', 'undoNote', 'remove', 'payCash', 'saveBill', 'saveCompany', 'saveMoney', 'closeMoney', 'savePerson', 'postJournal', 'reverseJournal', 'fix'];
  // An entry a journal has corrected stays as it is, or the correction would no longer fit it.
  const corrected = () => Object.fromEntries(s.journals.filter(j => j.fixes).map(j => { const e = B.entry(s, j.fixes), first = e && B.own(s, e)[0]; return [j.id, first ? JSON.stringify([first.date, first.rows]) : 'gone']; }));
  for (const w of writes) {
    const act = g.api[w];
    g.api[w] = function (...args) {
      const edits = w === 'change' ? args[0] : w === 'saveBill' ? args[0].entry : null, e = edits && B.entry(s, edits);
      if (e && B.isAudited(s, e.date)) return Promise.reject(Object.assign(new Error(`${B.period(`${I.year(e.date).key}`).label} is audited`), { refused: true, more: B.FINAL }));
      const was = JSON.stringify(s), before = B.finished(s), tied = corrected(), result = act.apply(this, args), month = B.changedMonth(before, B.finished(s)), now = corrected(), by = Object.keys(tied).find(k => tied[k] !== now[k]);
      if (!month && !by) return result;
      s = JSON.parse(was); save();
      return Promise.reject(Object.assign(new Error(month ? `${B.monthName(month)} is ${month <= s.audited ? 'audited' : 'closed'}` : `Journal ${by} corrects this entry`), { refused: true, more: month && month <= s.audited ? B.FINAL : month ? 'To change it, reopen the month under Manage, then close it again. If its GST return is already filed, a correction in an open month is usually better.' : 'Changing the entry as well would count the correction twice. Correct it again under Manage instead.' }));
    };
  }
})(globalThis);
