// Кімната: <ROOMS>/{CODE}. Кожен гравець пише лише свій документ <ROOMS>/{CODE}/players/{uid}.
// ?mock в адресі вмикає MockDB: localStorage замість Firebase, кожна вкладка є окремим гравцем.
{
const MOCK = new URLSearchParams(location.search).has('mock');
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
const script = src => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(Error('sdk')); };
  document.head.append(s);
});
const limit = (p, ms = 15000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('timeout')), ms))]);

async function fire() {
  if (!window.firebase) await script(SDK + 'app-compat.js');
  if (!firebase.auth) await script(SDK + 'auth-compat.js');
  if (!firebase.firestore) await script(SDK + 'firestore-compat.js');
  if (!firebase.apps.length) {
    firebase.initializeApp(FIREBASE_CONFIG);
    firebase.firestore().settings({ ignoreUndefinedProperties: true, experimentalAutoDetectLongPolling: true, merge: true });
  }
  const auth = firebase.auth(), db = firebase.firestore();
  const user = await limit(new Promise((ok, no) => {
    const off = auth.onAuthStateChanged(u => { off(); u ? ok(u) : auth.signInAnonymously().then(r => ok(r.user), no); }, no);
  }));
  const room = c => db.collection(ROOMS).doc(c), mine = c => room(c).collection('players').doc(user.uid);
  return {
    uid: user.uid,
    get: c => limit(room(c).get({ source: 'server' })).then(s => s.exists ? s.data() : null),
    create: (c, data) => limit(room(c).set(data)),
    patch: (c, data) => room(c).update(data),
    async join(c, data) {
      const old = await limit(mine(c).get());
      await limit(mine(c).set(old.exists ? data : { ...data, joinedAt: Date.now(), acts: [] }, { merge: true }));
    },
    leave: c => mine(c).set({ left: true }, { merge: true }),
    act: (c, a) => mine(c).set({ acts: firebase.firestore.FieldValue.arrayUnion(a) }, { merge: true }),
    sub(c, cb, fail) {
      // Поки сервер не відповів хоча б раз, кеш може бути неповним (лише власні ходи), тож його не показуємо.
      // Третій аргумент cb: чи дані зараз звірені із сервером.
      let r, p, rOk = false, pOk = false, live = false;
      const go = () => rOk && pOk && r && cb(r, p, live), all = { includeMetadataChanges: true };
      const a = room(c).onSnapshot(all, s => { if (!s.metadata.fromCache) rOk = true; if (s.exists) r = s.data(); go(); }, fail);
      const b = room(c).collection('players').onSnapshot(all, s => { live = !s.metadata.fromCache; if (live) pOk = true; p = s.docs.map(d => ({ ...d.data(), id: d.id })); go(); }, fail);
      return () => { a(); b(); };
    },
    wake: () => db.disableNetwork().then(() => db.enableNetwork()).catch(() => {})
  };
}

function mock() {
  let uid = sessionStorage.getItem('mock.uid');
  if (!uid) sessionStorage.setItem('mock.uid', uid = 'u' + Math.random().toString(36).slice(2, 10));
  const pre = 'mockdb/' + ROOMS + '/', read = k => JSON.parse(localStorage.getItem(pre + k) || 'null');
  const subs = new Set();
  const write = (k, v) => { localStorage.setItem(pre + k, JSON.stringify(v)); setTimeout(() => subs.forEach(f => f())); };
  const mine = c => c + '/players/' + uid;
  return Promise.resolve({
    uid,
    get: async c => read(c),
    create: async (c, d) => write(c, d),
    patch: async (c, d) => write(c, { ...read(c), ...d }),
    join: async (c, d) => write(mine(c), { joinedAt: Date.now(), acts: [], ...read(mine(c)), ...d }),
    leave: async c => write(mine(c), { ...read(mine(c)), left: true }),
    act: async (c, a) => { const d = read(mine(c)); write(mine(c), { ...d, acts: [...d.acts, a] }); },
    sub(c, cb) {
      const f = () => {
        const at = pre + c + '/players/';
        cb(read(c), Object.keys(localStorage).filter(k => k.startsWith(at)).map(k => ({ ...JSON.parse(localStorage[k]), id: k.slice(at.length) })), true);
      };
      const st = e => { if (e.key?.startsWith(pre + c)) f(); };
      subs.add(f); addEventListener('storage', st); setTimeout(f);
      return () => { subs.delete(f); removeEventListener('storage', st); };
    },
    wake() {}
  });
}
let ready;
window.Net = { MOCK, open: () => ready ||= (MOCK ? mock() : fire()).catch(e => { ready = null; throw e; }) };
}
