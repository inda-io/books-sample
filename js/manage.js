Vue.createApp({
  data: () => ({ key: when.key, dues: [], files: [], said: '', closing: { closed: '', next: {} } }),
  computed: { ready() { const n = this.closing.next; return n.over && !n.stop.length; } },
  async created() { this.dues = await api.dues(); this.closing = await api.closing(); await this.load(); },
  methods: {
    ...ui,
    async load() { this.files = (await api.statements()).accounts.flatMap(a => a.imports.map(i => ({ ...i, account: a.name }))).sort((a, b) => a.at < b.at ? 1 : -1); },
    async remove(i) { await api.removeStatement(i.id); await this.load(); this.said = `Removed ${i.file} and its lines. Anything matched to them is open again.`; },
  },
}).mount('#app');
