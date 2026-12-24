/* Made-up company, people and amounts. Money is held in paise, as whole numbers.
   April to October is ordinary and already matched. November is where the work is, and December has just begun. */
(function (g) {
  const r = n => Math.round(n * 100);
  const earn = (no, date, who, what, base, rate = 18) => ({ id: no, no, kind: 'earn', date, who, what, base: r(base), rate, adj: [], paid: [] });
  const spend = (id, date, who, what, base, rate, x = {}) => ({ id, no: '', kind: 'spend', date, who, what, base: r(base), rate, bill: true, adj: [], paid: [], ...x });
  const line = (id, acct, date, text, amt, auto = false) => ({ id, acct, date, text, amt: r(amt), auto, links: [] });

  g.SAMPLE = () => {
    const entries = [], lines = [];
    let inv = 21, bill = 1, n = 1, gstDue = 52000;
    const add = (acct, date, text, amt) => lines.push(line('G' + n++, acct, date, text, amt, true));
    const months = [['04', 90, 20, 6480], ['05', 110, 30, 7150], ['06', 140, 25, 7320], ['07', 80, 15, 6610], ['08', 150, 40, 6240], ['09', 120, 30, 6390], ['10', 130, 35, 6570]];
    for (const [m, signs, print, power] of months) {
      const d = day => `2026-${m}-${day}`, no = () => 'INV-0' + inv++, b = () => 'B-0' + String(bill++).padStart(2, '0');
      entries.push(earn(no(), d('01'), 'Coral Bay Resorts', 'Monthly design', 200000), earn(no(), d('05'), 'Saffron Lane Retail', 'Store signs', signs * 1000),
        spend(b(), d('01'), 'Lakshmi Estates', 'Rent', 60000, 18), spend(b(), d('05'), 'Cloudnest Software', 'Software', 12000, 18), spend(b(), d('08'), 'Arun Prints', 'Printing', print * 1000, 18),
        spend(b(), d('14'), 'Electricity board', 'Electricity', power, 0), spend(b(), d('28'), 'Team of 4', 'Salaries', 260000, 0));
      entries.push(spend(b(), d('24'), 'Tea and snacks', 'Staff food', 900 + print * 10, 0, { bill: false, cashOn: d('24') }));
      add('cur', d('03'), 'NEFT DR LAKSHMI ESTATES RENT', -64800); add('cur', d('07'), 'TDS CHALLAN', -6000);
      add('card', d('06'), 'CLOUDNEST SOFTWARE', -14160); add('cur', d('08'), 'CARD BILL 3310', -14160); add('card', d('08'), 'PAYMENT RECEIVED', 14160);
      add('cur', d('10'), 'NEFT CR CORAL BAY RESORTS', 216000); add('cur', d('12'), 'IMPS ARUN PRINTS', -print * 1180); add('cur', d('15'), 'BILLPAY ELECTRICITY BOARD', -power);
      add('cur', d('18'), 'NEFT CR SAFFRON LANE RETAIL', signs * 1180); add('cur', d('19'), 'GST CHALLAN', -gstDue); add('cur', d('28'), 'SALARY BATCH TEAM OF 4', -260000);
      if (['04', '07'].includes(m)) add('cur', d('20'), 'ATM WDL MG ROAD', -5000);
      let big = 0;
      if (m === '08') { big = 500; entries.push(earn(no(), d('10'), 'Meghdoot Logistics', 'Brand identity', 500000)); add('cur', d('24'), 'RTGS MEGHDOOT LOGISTICS', 540000); add('cur', d('26'), 'TRF TO 9082', -300000); add('res', d('26'), 'TRF FROM 4417', 300000); }
      if (['06', '09'].includes(m)) add('res', d('30'), 'INTEREST CREDIT', m === '06' ? 3420 : 4110);
      gstDue = (200 + signs + big - 60 - 12 - print) * 180;
    }
    lines.push(line('L0', 'cur', '2026-10-28', 'UPI KRISHNA CABS', -3200));

    entries.push(
      earn('INV-039', '2026-11-01', 'Meghdoot Logistics', 'Website', 400000), earn('INV-041', '2026-11-01', 'Coral Bay Resorts', 'Brochure', 60000),
      earn('INV-042', '2026-11-02', 'Nilgiri Foods', 'Packaging design', 100000), earn('INV-043', '2026-11-04', 'Saffron Lane Retail', 'Store signs', 40000),
      earn('INV-044', '2026-11-11', 'Saffron Lane Retail', 'Menu cards', 39000), earn('INV-045', '2026-11-12', 'Ritu Menon', 'Brand kit, online', 50000),
      earn('INV-046', '2026-11-16', 'Tara Dental Clinic', 'Signboard', 29999), earn('INV-047', '2026-11-18', 'Banyan Homes', 'Sales brochure', 50000),
      earn('INV-048', '2026-11-27', 'Nilgiri Foods', 'Festive labels', 75000), earn('INV-049', '2026-12-01', 'Coral Bay Resorts', 'Monthly design', 200000),
      spend('B-101', '2026-11-01', 'Lakshmi Estates', 'Rent', 60000, 18), spend('B-102', '2026-11-05', 'Cloudnest Software', 'Software', 12000, 18),
      spend('B-103', '2026-11-09', 'Arun Prints', 'Printing', 35000, 18), spend('B-104', '2026-11-14', 'Electricity board', 'Electricity', 6840, 0),
      spend('B-105', '2026-11-20', 'Divya Rao', 'Freelancers', 40000, 0), spend('B-106', '2026-11-30', 'Team of 4', 'Salaries', 260000, 0),
      spend('B-107', '2026-11-28', 'Arun Prints', 'Printing', 18000, 18), spend('B-108', '2026-12-01', 'Lakshmi Estates', 'Rent', 60000, 18));
    lines.push(
      line('L1', 'cur', '2026-11-03', 'NEFT CR CORAL BAY RESORTS INV041', 70800, true), line('L2', 'cur', '2026-11-04', 'NEFT DR LAKSHMI ESTATES RENT', -64800),
      line('L3', 'cur', '2026-11-06', 'NEFT CR NILGIRI FOODS PVT LTD', 108000), line('L4', 'card', '2026-11-07', 'CLOUDNEST SOFTWARE', -14160, true),
      line('L18', 'cur', '2026-11-07', 'TDS CHALLAN', -6000, true), line('L19', 'cur', '2026-11-08', 'CARD BILL 3310', -14160, true), line('L20', 'card', '2026-11-08', 'PAYMENT RECEIVED', 14160, true),
      line('L5', 'cur', '2026-11-10', 'IMPS ARUN PRINTS', -41300, true), line('L6', 'cur', '2026-11-11', 'ATM WDL MG ROAD', -20000),
      line('L7', 'cur', '2026-11-13', 'PAYGATE SETTLEMENT INV045', 57607.6), line('L8', 'cur', '2026-11-15', 'BILLPAY ELECTRICITY BOARD', -6840, true),
      line('L9', 'cur', '2026-11-16', 'TERM LOAN DISB 88120', 1000000), line('L10', 'cur', '2026-11-17', 'UPI TARA DENTAL CLINIC', 35399),
      line('L11', 'cur', '2026-11-18', 'NEFT CR SAFFRON LANE RETAIL', 93220), line('L12', 'cur', '2026-11-19', 'GST CHALLAN', -gstDue),
      line('L13', 'cur', '2026-11-21', 'IMPS DIVYA RAO', -40000, true), line('L21', 'card', '2026-11-22', 'SKYWAY AIRLINES', -8940), line('L14', 'cur', '2026-11-23', 'RTGS MEGHDOOT LOGISTICS', 300000),
      line('L15', 'cur', '2026-11-24', 'UPI SWATHI STORES', -2360), line('L22', 'cur', '2026-11-25', 'TRF TO 9082', -500000), line('L23', 'res', '2026-11-25', 'TRF FROM 4417', 500000),
      line('L16', 'cur', '2026-11-26', 'NEFT CR BANYAN HOMES LLP', 53100), line('L17', 'cur', '2026-11-30', 'SALARY BATCH TEAM OF 4', -260000, true), line('L24', 'res', '2026-11-30', 'INTEREST CREDIT', 5260),
      line('L25', 'cur', '2026-12-02', 'NEFT DR LAKSHMI ESTATES RENT', -64800), line('L26', 'cur', '2026-12-03', 'NEFT CR NILGIRI FOODS PVT LTD', 81000), line('L27', 'cur', '2026-12-04', 'TRF TO 9082', -100000));

    entries.filter(e => e.cashOn).forEach(e => { e.paid.push({ acct: 'cash', amt: e.base, date: e.cashOn }); delete e.cashOn; });
    const opening = { cur: r(900000), res: r(500000), card: -r(14160), cash: r(6000), Equipment: r(410000), 'GST due': -r(52000), 'TDS we deducted': -r(6000), 'Share capital': -r(100000) };
    opening['Retained earnings'] = -Object.values(opening).reduce((t, x) => t + x, 0);
    return {
      today: '2026-12-05', start: '2026-04-01', closed: '2026-08', audited: '', reopened: [], journals: [], undone: [], heads: [], openedOn: {}, company: 'Kaveri Design Studio Pvt Ltd', opening,
      accounts: [{ id: 'cur', name: 'Current account 4417', short: 'Current 4417', no: '4417', number: '000100004417', ifsc: 'MADE0000123', type: 'bank' }, { id: 'res', name: 'Savings account 9082', short: 'Savings 9082', no: '9082', number: '000100009082', ifsc: 'MADE0000123', type: 'bank' }, { id: 'card', name: 'Credit card 3310', short: 'Card 3310', no: '3310', type: 'card' }, { id: 'cash', name: 'Cash', short: 'Cash', no: '', type: 'cash' }],
      // PANs with 0000 are never issued, so none of these GST numbers can belong to anyone.
      us: { state: '29', gstin: '29AAACK0000K1ZZ', address: '14 Lake View Road, Bengaluru 560001', email: 'accounts@kaveri.example', upi: 'kaveri@example', payTo: 'cur', prefix: 'INV-', next: 1, terms: 15, gst: [5, 18] },
      contacts: {
        'Coral Bay Resorts': { gstin: '29AAACC0000C1ZO', address: '3 Beach Road, Mangaluru 575001', email: 'bills@coralbay.example', terms: 15 }, 'Saffron Lane Retail': { gstin: '29AAACS0000S1ZB', address: '88 Market Street, Mysuru 570001', email: 'shop@saffronlane.example', terms: 15 },
        'Meghdoot Logistics': { gstin: '29AAACM0000M1ZT', address: 'Plot 9, Peenya, Bengaluru 560058', email: 'finance@meghdoot.example', terms: 30 }, 'Nilgiri Foods': { gstin: '29AAACN0000N1ZQ', address: '21 Mill Road, Hubballi 580020', email: 'accounts@nilgiri.example', terms: 15 },
        'Ritu Menon': { state: '29', address: 'Bengaluru', email: 'ritu@menon.example', terms: 0 }, 'Tara Dental Clinic': { state: '29', address: 'Bengaluru', email: 'hello@taradental.example', terms: 7 },
        'Banyan Homes': { inter: true, gstin: '27AAACB0000B1ZV', address: '5 Hill Road, Pune 411001', email: 'projects@banyan.example', terms: 15 },
        'Cloudnest Software': { inter: true, gstin: '27AAACC0000S1ZV' }, 'Lakshmi Estates': { gstin: '29AAAFL0000L1ZQ' }, 'Arun Prints': { gstin: '29AAAFA0000A1ZO' }, 'Divya Rao': { pan: 'AAAPR0000D', state: '29' },
      },
      things: [{ what: 'Monthly design', code: '9983', price: r(200000), rate: 18 }, { what: 'Brand identity', code: '9983', price: r(500000), rate: 18 }, { what: 'Brochure', code: '9983', price: r(60000), rate: 18 }, { what: 'Packaging design', code: '9983', price: r(100000), rate: 18 }, { what: 'Store signs', code: '9405', price: r(40000), rate: 18 }, { what: 'Menu cards', code: '4911', price: r(39000), rate: 18 }],
      drafts: [],
      reported: { 'Coral Bay Resorts': r(120000), 'Meghdoot Logistics': r(20000) }, // TDS seen so far in the company's tax records
      entries, lines, log: [],
    };
  };
})(globalThis);
