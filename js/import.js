Vue.createApp({
  data: () => ({
    step: 'choose', over: false, pasting: false, sorry: '', said: '', have: { accounts: [], start: '' }, names: Statement.ROLES,
    samples: [['icici-4417-december.csv', 'ICICI account'], ['idfc-9082-december.xlsx', 'IDFC account, in Excel'], ['hdfc-card-3310-december.csv', 'HDFC credit card'], ['icici-4417-missing-days.csv', 'One with missing days']],
    file: '', rows: [], header: -1, roles: [], acct: '', fresh: { bank: '', no: '', type: 'bank' }, got: { need: [], lines: [], unread: [], breaks: [] }, plan: null, result: null,
  }),
  async created() { this.have = await api.statements(); },
  computed: {
    ready() { return this.acct && !this.got.need.length && this.got.lines.length && (this.acct === 'new' ? this.fresh.bank.trim() && /^\d{4}$/.test(this.fresh.no) : this.plan && this.plan.fresh && !this.plan.closed); },
    view() { // the file's own rows, beside what we made of them
      const by = {}, bad = {};
      (this.plan ? this.plan.lines : this.got.lines).forEach(l => { by[l.n] = l; }); this.got.unread.forEach(u => { bad[u.n] = u; });
      const wrong = new Set(this.got.breaks.map(l => l.n));
      return this.rows.map((cells, i) => ({ cells, n: i + 1 })).slice(this.header + 1).filter(r => r.cells.some(c => Statement.clean(c))).map(({ cells, n }) => {
        const l = by[n], said = l ? `${ui.day(l.date)}, ${ui.money(l.amt, true)}` : bad[n] ? bad[n].why : 'Not a line';
        return { cells, says: l && l.state === 'again' ? said + ', already here' : l && l.state === 'early' ? said + ', too early' : l && l.state === 'closed' ? said + ', month closed' : said, state: bad[n] || wrong.has(n) ? 'bad' : l ? l.state : 'early' };
      });
    },
    span() { const l = this.got.lines, a = this.longDay(l[0].date), b = this.longDay(l[l.length - 1].date); return a === b ? a : `${a} to ${b}`; },
    button() {
      if (!this.got.lines.length) return 'Add lines';
      const n = this.plan ? this.plan.fresh : this.got.lines.length;
      return n ? `Add ${n} ${n === 1 ? 'line' : 'lines'}` : 'Nothing new to add';
    },
    auto() { return this.result.rows.filter(r => !r.open); },
    todo() { return this.result.rows.filter(r => r.open); },
  },
  methods: {
    ...ui,
    longDay: d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
    heading(i) { return this.header < 0 ? '' : Statement.clean(this.rows[this.header][i]); },
    async sample(name) { const r = await fetch('samples/' + name); this.open(new File([await r.blob()], name)); },
    async open(file) {
      if (!file) return;
      this.sorry = '';
      try { await this.take(file.name, await Statement.rowsFrom(file)); } catch (e) { if (!e.said) console.error(e); this.sorry = e.said ? e.message : 'This file can’t be read. Save it as CSV in Excel and choose that file.'; }
    },
    async paste(ev) { ev.preventDefault(); this.sorry = ''; try { await this.take('Pasted rows', Statement.table(ev.clipboardData.getData('text'))); } catch (e) { this.sorry = e.message; } },
    async take(name, rows) {
      this.file = name; this.rows = rows; this.said = '';
      const d = Statement.detect(rows); this.header = d.header;
      const width = Math.max(...rows.slice(Math.max(0, d.header)).map(r => r.length)); this.roles = Array.from({ length: width }, (_, i) => d.roles[i] || '');
      // The account number is usually printed above the lines. Failing that, use the account you came from.
      const top = rows.slice(0, Math.max(1, d.header)).flat().join(' ') + ' ' + name, found = this.have.accounts.filter(a => a.no && top.includes(a.no));
      const from = new URLSearchParams(location.search).get('a');
      this.acct = found.length === 1 ? found[0].id : this.have.accounts.some(a => a.id === from) ? from : '';
      const last = this.acct && await api.layout(this.acct), heads = this.roles.map((_, i) => this.heading(i));
      if (last && JSON.stringify(last.heads) === JSON.stringify(heads)) this.roles = last.roles;
      this.step = 'check'; await this.reread(); scrollTo(0, 0);
    },
    async reread() {
      const a = this.have.accounts.find(x => x.id === this.acct);
      this.got = Statement.read(this.rows, { header: this.header, roles: this.roles }, { card: a ? a.type === 'card' : this.fresh.type === 'card' });
      this.plan = a && this.got.lines.length ? await api.preview(a.id, this.got) : null;
    },
    setRole(i, r) { this.roles = this.roles.map((x, j) => j === i ? r : r && x === r ? '' : x); this.reread(); },
    swap() { this.roles = this.roles.map(r => r === 'in' ? 'out' : r === 'out' ? 'in' : r); this.reread(); },
    async add() {
      if (this.acct === 'new') {
        this.acct = await api.addAccount({ ...this.fresh, opening: this.got.opening || 0 });
        this.have = await api.statements(); await this.reread();
        if (!this.plan.fresh || this.plan.closed) return;
      }
      const lines = this.plan.lines.filter(l => l.state === 'new').map(({ date, text, amt }) => ({ date, text, amt }));
      this.result = await api.addStatement(this.acct, this.file, lines, { heads: this.roles.map((_, i) => this.heading(i)), roles: [...this.roles] });
      this.step = 'done'; this.said = ''; scrollTo(0, 0);
    },
    async undo(r) { await api.undo(r.id); this.result = await api.imported(this.result.id); this.said = 'Match undone. The change is kept in the log.'; },
    async remove(i) { await api.removeStatement(i.id); await this.restart(); this.said = `Removed ${i.file} and its lines. Anything matched to them is open again.`; },
    async restart() { this.have = await api.statements(); this.step = 'choose'; this.sorry = ''; this.said = ''; this.pasting = false; this.fresh = { bank: '', no: '', type: 'bank' }; },
  },
}).mount('#app');
