/* Reads a bank's file into statement lines. Pure rules: rows of text in, lines and doubts out. Belongs in the Domain project later.
   Banks differ in every way possible, so nothing is trusted: the running balance has to prove that each line was read correctly. */
(function (g) {
  const ROLES = { date: 'Date', text: 'Details', out: 'Money out', in: 'Money in', amount: 'Amount', side: 'Dr or Cr', balance: 'Balance', '': 'Ignore' };
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const clean = c => String(c ?? '').replace(/\s+/g, ' ').trim();

  /* ---- one cell ---- */
  function amount(c) { // paise, and the side if the cell says so
    const t = clean(c); if (!t) return null;
    const m = /^(\()?\s*([-−+])?\s*(?:₹|rs\.?|inr)?\s*([-−])?\s*([\d,]*\.?\d+)\s*\)?\s*\(?(cr|dr)?\.?\)?$/i.exec(t);
    if (!m) return undefined;
    const n = Math.round(parseFloat(m[4].replace(/,/g, '')) * 100), minus = m[1] && !m[5] || /[-−]/.test((m[2] || '') + (m[3] || ''));
    return { n: minus ? -n : n, side: (m[5] || '').toLowerCase() };
  }
  function date(c, monthFirst) {
    const t = clean(c), iso = (y, m, d) => { y = +y < 100 ? 2000 + +y : +y; const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === +d ? x.toISOString().slice(0, 10) : null; };
    let m;
    if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(t))) return iso(m[1], +m[2], m[3]);
    if ((m = /^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4}|\d{2})(?!\d)/.exec(t))) return monthFirst ? iso(m[3], +m[1], m[2]) : iso(m[3], +m[2], m[1]);
    if ((m = /^(\d{1,2})[-\/. ]?([a-z]{3})[a-z]*[-\/., ]*(\d{4}|\d{2})(?!\d)/i.exec(t))) { const i = MONTHS.indexOf(m[2].toLowerCase()); return i < 0 ? null : iso(m[3], i + 1, m[1]); }
    if (/^\d{5}(\.\d+)?$/.test(t) && +t > 40000 && +t < 60000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5).toISOString().slice(0, 10); // Excel's own dates
    return null;
  }

  /* ---- which row holds the headings, and what each column is ---- */
  function role(h) {
    const t = clean(h).toLowerCase(); if (!t || t.length > 40) return '';
    if (/balance/.test(t)) return 'balance';
    if (/^(dr ?[\/|] ?cr|cr ?[\/|] ?dr|debit ?\/ ?credit|type|dr\.?\/cr\.?)/.test(t)) return 'side';
    if (/date|^dt$/.test(t)) return 'date';
    if (/withdraw|debit|paid out|money out|^dr\b/.test(t)) return 'out';
    if (/deposit|credit|paid in|money in|^cr\b/.test(t)) return 'in';
    if (/narration|description|particular|details|remarks/.test(t)) return 'text';
    if (/amount|^amt/.test(t)) return 'amount';
    return '';
  }
  function detect(rows) {
    for (let i = 0; i < Math.min(rows.length, 60); i++) {
      const seen = new Set(), roles = rows[i].map(c => { const r = role(c); if (!r || seen.has(r)) return ''; seen.add(r); return r; });
      if (seen.has('date') && (seen.has('amount') || (seen.has('out') && seen.has('in')))) return { header: i, roles };
    }
    return { header: -1, roles: Array.from({ length: Math.max(...rows.map(r => r.length)) }, () => '') };
  }

  /* ---- the lines ---- */
  function read(rows, { header, roles }, { card = false } = {}) {
    const at = r => roles.indexOf(r), cell = (row, r) => at(r) < 0 ? '' : clean(row[at(r)]);
    const need = [];
    if (at('date') < 0) need.push('the date');
    if (at('text') < 0) need.push('the details');
    if (at('amount') < 0 && (at('out') < 0 || at('in') < 0)) need.push('money out and money in, or the amount');
    if (need.length) return { need, lines: [], unread: [], breaks: [] };
    const body = rows.slice(header + 1), first = body.map(r => /^(\d{1,2})[-\/. ](\d{1,2})[-\/. ]\d{2,4}/.exec(cell(r, 'date'))).filter(Boolean);
    const monthFirst = first.some(m => +m[2] > 12) && !first.some(m => +m[1] > 12);
    let lines = []; const unread = [];
    body.forEach((row, i) => {
      const n = header + 2 + i, d = date(cell(row, 'date'), monthFirst), text = cell(row, 'text');
      if (!d) {
        const filled = row.filter(c => clean(c)).length;
        if (text && filled === 1 && lines.length) lines[lines.length - 1].text += ' ' + text; // details that ran on to a second row
        else if (/\d/.test(cell(row, 'date')) && filled > 2) unread.push({ n, why: 'The date can’t be read' });
        return;
      }
      let amt;
      if (at('amount') >= 0) {
        const a = amount(cell(row, 'amount')), side = (/^(c|d)/i.exec(cell(row, 'side')) || [])[1] || (a && a.side[0]);
        if (a) amt = side ? Math.abs(a.n) * (side.toLowerCase() === 'c' ? 1 : -1) : card ? -a.n : a.n;
      } else {
        const o = amount(cell(row, 'out')), c = amount(cell(row, 'in'));
        if (o !== undefined && c !== undefined && (o || c)) amt = Math.abs(c ? c.n : 0) - Math.abs(o ? o.n : 0);
      }
      const b = amount(cell(row, 'balance')), balance = b ? (b.side === 'dr' ? -Math.abs(b.n) : b.n) : null;
      if (!amt) { if (!/opening|b\/f|brought forward|closing/i.test(text)) unread.push({ n, why: 'The amount can’t be read' }); return; }
      lines.push({ n, date: d, text, amt, balance });
    });
    // Some banks put the newest first. The order that makes the balances work is the right one.
    const back = [...lines].reverse(), older = lines.length > 1 && lines[0].date > lines[lines.length - 1].date;
    if (older || (lines.length > 1 && lines[0].date === lines[lines.length - 1].date && broken(back).length < broken(lines).length)) lines = back;
    lines.forEach(l => { l.text ||= 'No details'; });
    const breaks = broken(lines), proof = lines.length > 1 && lines.every(l => l.balance !== null);
    const swapped = proof && breaks.length > 0 && !broken(lines.map(l => ({ ...l, amt: -l.amt }))).length;
    return { need, lines, unread, breaks, proof, swapped, opening: lines.length && lines[0].balance !== null ? lines[0].balance - lines[0].amt : null };
  }
  function broken(lines) { return lines.filter((l, i) => i && l.balance !== null && lines[i - 1].balance !== null && lines[i - 1].balance + l.amt !== l.balance); }

  /* ---- repeats: a second file may overlap the first, yet two equal payments on one day are both real ---- */
  const keyOf = l => [l.date, l.amt, l.text.toUpperCase().replace(/[^A-Z0-9]/g, '')].join('|');
  function repeats(existing, lines) {
    const have = {}; existing.forEach(l => { const k = keyOf(l); have[k] = (have[k] || 0) + 1; });
    return lines.map(l => { const k = keyOf(l); if (have[k]) { have[k]--; return true; } return false; });
  }

  /* ---- text and files into rows ---- */
  function table(text) {
    text = text.replace(/^\uFEFF/, '');
    const head = text.split(/\r?\n/).slice(0, 40).join('\n'), sep = ['\t', ',', ';', '|'].map(s => [s, head.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [[]]; let cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
      else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows;
  }
  async function unzip(buf, wanted) {
    const v = new DataView(buf), td = new TextDecoder(), out = {};
    let end = buf.byteLength - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('zip');
    for (let n = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true); n--;) {
      const size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), name = td.decode(new Uint8Array(buf, p + 46, nl)), at = v.getUint32(p + 42, true);
      if (wanted(name)) {
        const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = new Uint8Array(buf, from, size);
        out[name] = v.getUint16(p + 10, true) ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : td.decode(data);
      }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return out;
  }
  async function workbook(buf) {
    const z = await unzip(buf, n => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(n)), xml = t => new DOMParser().parseFromString(t, 'text/xml');
    const all = (n, t) => [...n.getElementsByTagNameNS('*', t)], words = n => all(n, 't').map(x => x.textContent).join('');
    const shared = z['xl/sharedStrings.xml'] ? all(xml(z['xl/sharedStrings.xml']), 'si').map(words) : [];
    const sheet = Object.keys(z).filter(n => n.includes('sheet')  && n.includes('worksheets')).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0];
    const out = [];
    all(xml(z[sheet]), 'row').forEach((r, k) => {
      const row = [];
      all(r, 'c').forEach((c, i) => {
        const ref = (c.getAttribute('r') || '').replace(/\d/g, ''), col = ref ? [...ref].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : i, t = c.getAttribute('t'), val = all(c, 'v')[0];
        row[col] = t === 's' ? shared[+val.textContent] : t === 'inlineStr' ? words(c) : val ? val.textContent : '';
      });
      out[+(r.getAttribute('r') || k + 1) - 1] = Array.from(row, x => x ?? '');
    });
    return Array.from(out, r => r || []); // blank rows stay, so row numbers match the file
  }
  const sorry = text => Object.assign(new Error(text), { said: true });
  async function rowsFrom(file) {
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf, 0, Math.min(8, buf.byteLength)), sig = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    if (!buf.byteLength) throw sorry('This file is empty. Download it from your bank again.');
    if (sig.startsWith('25504446')) throw sorry('This is a PDF. Download the same statement as Excel or CSV from your bank’s website.');
    if (sig.startsWith('d0cf11e0')) throw sorry('This is an old Excel file, or it has a password. Open it in Excel, save it as .xlsx without a password, and choose that file.');
    let rows;
    if (sig.startsWith('504b')) { try { rows = await workbook(buf); } catch { throw sorry('This Excel file can’t be read. Open it in Excel, save it as CSV, and choose that file.'); } }
    else {
      const text = new TextDecoder().decode(buf);
      // Many banks name a web page or a text file .xls
      rows = /^\s*</.test(text) ? [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('tr')].map(r => [...r.cells].map(c => c.textContent)) : table(text);
    }
    return tidy(rows);
  }
  function tidy(rows) {
    if (rows.filter(r => r.some(c => clean(c))).length < 2) throw sorry('No statement lines were found in this file.');
    return rows;
  }
  g.Statement = { ROLES, amount, date, detect, read, repeats, table: t => tidy(table(t)), rowsFrom, clean };
})(globalThis);
