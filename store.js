// One private Firestore document per account: users/{uid}. Demo mode without config.
const Store = {
  key: 'gprec-demo2', cloud: !!FIREBASE_CONFIG.apiKey, user: null,
  empty: () => ({ profile: null, settings: { join: '', start: '' },
    subjects: [], slots: [], records: {}, holidays: {}, history: [] }),
  doc() { return firebase.firestore().collection('users').doc(this.user.uid); },
  init(done) {
    if (!this.cloud) {
      let data = null;
      try { data = JSON.parse(sessionStorage.getItem(this.key)); } catch {}
      this.user = data ? { uid: 'demo' } : null;
      return done(data || this.empty());
    }
    firebase.initializeApp(FIREBASE_CONFIG);
    firebase.auth().onAuthStateChanged(async user => {
      this.user = null;
      if (!user) return done(this.empty());
      try {
        this.user = user;
        const snap = await this.doc().get();
        done({ ...this.empty(), ...snap.data() });
      } catch (e) { this.user = null; alert('Could not load your data: ' + e.message + ' Reload to retry.'); }
    });
  },
  save(data) {
    if (!this.user) return;
    if (this.cloud) this.doc().set(JSON.parse(JSON.stringify(data))).catch(e => alert('Not saved: ' + e.message));
    else try { sessionStorage.setItem(this.key, JSON.stringify(data)); } catch {}
  }
};
