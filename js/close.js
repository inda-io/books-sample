Vue.createApp({
  data: () => ({ d: null, said: '', why: '', by: '', wrong: '', at: null, go: { accounts: 'Go to Accounts', import: 'Add a statement', bills: 'See the bills' } }),
  computed: { months() { return [...this.d.months].reverse(); } },
  async created() { this.d = await api.closing(); },
  methods: {
    ...ui,
    link(x) { return x.to === 'accounts' ? `accounts.html?p=${x.month}` : x.to + '.html'; },
    async close() { const m = this.d.next.label, r = await api.closeMonth(); this.d = await api.closing(); this.said = r.wrong ? r.wrong[0][1] : `${m} is closed.`; scrollTo(0, 0); },
    async audit() { const r = await api.audit(this.by); if (r.wrong) { this.wrong = r.wrong[0][1]; return; } this.$refs.final.close(); this.d = await api.closing(); this.said = `${r.label} is audited and final.`; scrollTo(0, 0); },
    ask(m) { this.at = m; this.why = ''; this.wrong = ''; this.$refs.box.showModal(); },
    async reopen() { const m = this.at.label, r = await api.reopenMonth(this.at.key, this.why); if (r.wrong) { this.wrong = r.wrong[0][1]; return; } this.$refs.box.close(); this.d = await api.closing(); this.said = `${m} is open again.`; scrollTo(0, 0); },
  },
}).mount('#app');
