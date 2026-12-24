Vue.createApp({
  components: { TakeBack: Papers.parts.TakeBack },
  data: () => ({ d: null, found: null, text: '', w: {}, reason: '', plan: null, wrong: [], said: '', taking: null, whys: Papers.WHYS }),
  computed: { claimable() { return (this.d.can.gst ? this.w.rate : this.d.can.claim) && !this.d.blocked.includes(this.w.head); } },
  async created() {
    const id = new URLSearchParams(location.search).get('id');
    if (id) { this.d = await api.fixForm(id); if (this.d) { this.w = { ...this.d.now }; return; } this.said = 'That entry is no longer in the books.'; }
    await this.look();
  },
  methods: {
    ...ui,
    why(k) { return (this.wrong.find(x => x[0] === k) || [])[1]; },
    async look() { this.found = await api.entries(this.text); },
    async look2() { // shows what would be posted, before anything is
      const r = await api.fixPreview(this.d.e.id, this.w);
      this.plan = r.into ? r : null; this.wrong = r.wrong.filter(x => x[0] !== 'why' && !/^Nothing/.test(x[1]));
    },
    async takeOut(why) { const r = await api.remove(this.d.e.id, why); if (r.wrong) { this.taking.wrong = r.wrong; return; } this.said = r.stays ? 'Taken out from today. The entry stays on record.' : 'Taken out. It’s kept in the change log.'; this.d = this.plan = this.taking = null; history.replaceState(null, '', 'fix.html'); await this.look(); scrollTo(0, 0); },
    async save() {
      const r = await api.fix(this.d.e.id, this.w, this.reason);
      this.wrong = r.wrong || []; if (r.wrong) return;
      this.said = r.shut ? `Posted ${r.id} with the correction. The entry itself is unchanged.` : 'Corrected. What was there before is kept in the journal.';
      this.d = null; this.plan = null; this.reason = ''; history.replaceState(null, '', 'fix.html'); await this.look(); scrollTo(0, 0);
    },
  },
}).mount('#app');
