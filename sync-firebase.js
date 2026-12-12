/*
 * Topic Draw: optional sync through Firebase.
 *
 * Signing in with Google keeps a visitor's topics, history and notes in
 * their own corner of a Firestore database:
 *
 *   users/{their id}/items/{item id}
 *     kind       'entry' (one drawn topic) or 'library' (their domains and topics)
 *     updatedAt  when the item last changed, by the clock of the device that changed it
 *     deleted    true once the item has been removed
 *     json       the item itself, as text
 *     syncedAt   when the database received it, by the database's clock
 *
 * The database rules in firestore.rules let each person read and write only
 * their own items. app.js decides what to send and which version wins; this
 * file only signs people in and moves items back and forth.
 *
 * FIREBASE_CONFIG is the web app config from the Firebase console
 * (Project settings, Your apps). It identifies the project and is meant to
 * be public: what protects the data is the database rules and the list of
 * authorized domains, not this. Set it to null to switch sync off.
 *
 * SYNC_HOSTS mirrors the authorized domains in the Firebase console
 * (Authentication, Settings). Google sign-in is refused anywhere else, so
 * the site only offers it on these addresses and stays local-only on others.
 */
(function () {
  'use strict';

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAgWu_YSraCY4EBXolFAlXPag-63QdZ5PY',
    authDomain: 'topic-draw.firebaseapp.com',
    projectId: 'topic-draw',
    storageBucket: 'topic-draw.firebasestorage.app',
    messagingSenderId: '726424035615',
    appId: '1:726424035615:web:2319f1aaf427865c0b102a'
  };

  const SYNC_HOSTS = ['lanash-1.github.io', 'localhost'];

  const SDK = 'https://www.gstatic.com/firebasejs/12.4.0/';
  const BATCH_ITEMS = 200;          // items written per request
  const BATCH_CHARS = 1500000;      // and a ceiling on their combined size

  async function start() {
    if (!FIREBASE_CONFIG || SYNC_HOSTS.indexOf(location.hostname) < 0) return null;

    const [appSdk, authSdk, store] = await Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore-lite.js')
    ]);

    const app = appSdk.initializeApp(FIREBASE_CONFIG);
    const auth = authSdk.getAuth(app);
    const db = store.getFirestore(app);
    const itemsOf = (uid) => store.collection(db, 'users', uid, 'items');

    return {
      // Tells the site who is signed in, now and whenever that changes.
      onUser(callback) {
        authSdk.onAuthStateChanged(auth, (user) => {
          callback(user ? { uid: user.uid, name: user.displayName || '', email: user.email || '' } : null);
        });
      },

      signIn() {
        const provider = new authSdk.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        return authSdk.signInWithPopup(auth, provider);
      },

      signOut() {
        return authSdk.signOut(auth);
      },

      // Everything in the account that the database received after `since`.
      async pull(uid, since) {
        const found = await store.getDocs(store.query(
          itemsOf(uid),
          store.where('syncedAt', '>', store.Timestamp.fromMillis(since))
        ));
        const items = [];
        found.forEach((snap) => {
          const d = snap.data();
          items.push({
            id: snap.id,
            kind: d.kind,
            updatedAt: Number(d.updatedAt) || 0,
            deleted: d.deleted === true,
            json: typeof d.json === 'string' ? d.json : '',
            syncedAt: d.syncedAt && typeof d.syncedAt.toMillis === 'function' ? d.syncedAt.toMillis() : 0
          });
        });
        return { items: items };
      },

      // Writes items to the account, a batch at a time.
      async push(uid, items) {
        let i = 0;
        while (i < items.length) {
          const batch = store.writeBatch(db);
          let count = 0;
          let chars = 0;
          while (i < items.length && count < BATCH_ITEMS && (count === 0 || chars + items[i].json.length <= BATCH_CHARS)) {
            const it = items[i++];
            batch.set(store.doc(itemsOf(uid), it.id), {
              kind: it.kind,
              updatedAt: it.updatedAt,
              deleted: it.deleted,
              json: it.json,
              syncedAt: store.serverTimestamp()
            });
            count++;
            chars += it.json.length;
          }
          await batch.commit();
        }
      }
    };
  }

  window.TOPIC_SYNC = { start: start };
})();
