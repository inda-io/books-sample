Vue.createApp({
  data: () => ({ t: null, said: '', key: when.key }),
  async created() { when.watch(async k => { this.key = k; this.said = ''; this.t = await api.tax(k); }); this.t = await api.tax(this.key); },
  computed: {
    m() { return this.t.months.length === 1 && Books.period(this.key).months === 1 ? this.t.months[0] : null; },
    openLines() { return this.t.months.reduce((n, x) => n + x.openLines, 0); },
    tdsAll() { return this.t.tds.reduce((n, x) => n + x.amt, 0); },
    tdsSeen() { return this.t.tds.reduce((n, x) => n + x.seen, 0); },
  },
  methods: {
    ...ui,
    month(k) { when.set(k); },
    async remind(x) {
      const text = `Hello, you deducted ${this.money(x.amt)} TDS from our payments this year, but only ${this.money(x.seen)} shows in our tax records so far. Could you please check that the rest has been deposited and reported against our PAN?`;
      try { await navigator.clipboard.writeText(text); this.said = `Reminder for ${x.who} copied. Paste it into WhatsApp or email.`; } catch { this.said = text; }
    },
  },
}).mount('#app');
