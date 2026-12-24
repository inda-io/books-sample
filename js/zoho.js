/* Connecting Zoho, in the sample: the keys are made up and can't be typed over, as this page may be public. */
Vue.createApp({
  data: () => ({ d: null, form: false, keys: { clientId: '1000.SAMPLE0000MADEUP', clientSecret: 'not-a-real-secret', code: '1000.not-a-real-code' }, said: '', copied: false }),
  async created() { await this.load(); },
  methods: {
    ...ui,
    async load() { this.d = { connected: await api.zoho(), access: ['settings', 'contacts', 'invoices', 'customerpayments', 'creditnotes', 'expenses', 'bills', 'debitnotes', 'vendorpayments', 'banking', 'accountants'].map(x => `ZohoBooks.${x}.READ`).join(',') }; },
    open() { this.said = ''; this.form = true; },
    close() { this.form = false; },
    async copy() { await navigator.clipboard.writeText(this.d.access); this.copied = true; setTimeout(() => { this.copied = false; }, 2000); },
    async connect() { const again = !!this.d.connected; await api.connectZoho(); this.form = false; await this.load(); this.said = again ? 'Replaced. The old keys are deleted.' : 'Connected.'; scrollTo(0, 0); },
    ask() { this.said = 'It works. Zoho answered just now.'; },
    async disconnect() { await api.dropZoho(); this.$refs.box.close(); await this.load(); this.said = 'Disconnected. The keys are deleted and no longer work.'; scrollTo(0, 0); },
  },
}).mount('#app');
