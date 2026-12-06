// Datos en la nube con Firebase: Firestore guarda el registro de la liga y
// Authentication identifica a los organizadores con su cuenta de Google.
// El registro sigue siendo solo de agregar: las reglas prohíben editar o
// borrar entradas.
import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, onSnapshot, setDoc, updateDoc, writeBatch, arrayUnion, arrayRemove,
} from 'firebase/firestore';
import { validateBackup } from './store.js';

const norm = (email) => String(email ?? '').trim().toLowerCase();

function ordered(docs) {
  return docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : (a.i ?? 0) - (b.i ?? 0) || (a.id < b.id ? -1 : 1)))
    .map(({ id, i, ...e }, n) => ({ ...e, seq: n + 1 }));
}

/**
 * Conecta con Firebase. `onState` recibe:
 *  { status: 'signed-out' }
 *  { status: 'loading', email }
 *  { status: 'no-space', email }            (nadie ha creado la liga aún)
 *  { status: 'denied', email }              (la cuenta no es organizadora)
 *  { status: 'ready', email, owner, editors, store }
 *  { status: 'error', message }
 */
export function connectCloud(config, spaceId, onState) {
  const fb = initializeApp(config);
  const auth = getAuth(fb);
  const db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const spaceRef = doc(db, 'spaces', spaceId);
  const logRef = collection(spaceRef, 'log');

  let stopSpace = null;
  let stopLog = null;
  let listeners = new Set();
  let onWriteError = () => {};
  let email = null;
  let log = [];
  let space = null;
  let logReady = false;

  const stopAll = () => {
    stopSpace?.(); stopLog?.();
    stopSpace = stopLog = null;
    logReady = false;
    log = [];
  };

  const store = {
    get log() { return log; },
    get email() { return email; },
    onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    onWriteError(cb) { onWriteError = cb; },
    async append(entries) {
      const at = new Date().toISOString();
      const list = [].concat(entries);
      const batch = writeBatch(db);
      list.forEach((e, i) => {
        const { seq, ...clean } = e;
        batch.set(doc(logRef), { ...clean, at, i, by: email });
      });
      // Sin esperar al servidor: sin conexión, la escritura queda en cola y
      // la vista local se actualiza al instante.
      batch.commit().catch((err) => onWriteError(err));
      return list;
    },
    /** Sube un registro completo (copia o datos locales) a una nube vacía. */
    async restore(data) {
      if (log.length) throw new Error('La liga en la nube ya tiene datos.');
      const entries = validateBackup(data);
      for (let k = 0; k < entries.length; k += 400) {
        const batch = writeBatch(db);
        entries.slice(k, k + 400).forEach((e, j) => {
          const { seq, ...clean } = e;
          batch.set(doc(logRef), { ...clean, at: e.at ?? new Date(0).toISOString(), i: k + j, by: email });
        });
        await batch.commit();
      }
    },
  };

  const publish = () => {
    if (!space) return;
    onState({ status: 'ready', email, owner: space.owner, editors: space.editors ?? [], store, ready: logReady });
  };

  onAuthStateChanged(auth, (user) => {
    stopAll();
    email = user ? norm(user.email) : null;
    if (!user) { space = null; onState({ status: 'signed-out' }); return; }
    onState({ status: 'loading', email });
    stopSpace = onSnapshot(spaceRef, (snap) => {
      if (!snap.exists()) { space = null; stopLog?.(); stopLog = null; onState({ status: 'no-space', email }); return; }
      space = snap.data();
      if (!(space.editors ?? []).includes(email)) { onState({ status: 'denied', email }); return; }
      if (!stopLog) {
        stopLog = onSnapshot(logRef, (q) => {
          log = ordered(q.docs);
          logReady = true;
          publish();
          listeners.forEach((cb) => cb());
        }, (err) => onState({ status: 'error', message: err.message }));
      }
      publish();
    }, (err) => {
      if (err.code === 'permission-denied') onState({ status: 'denied', email });
      else onState({ status: 'error', message: err.message });
    });
  });

  return {
    async signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, provider);
      } catch (err) {
        if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, provider);
        else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') throw err;
      }
    },
    signOut: () => signOut(auth),
    /** El primer organizador crea el espacio y queda como dueño. */
    createSpace: () => setDoc(spaceRef, { owner: email, editors: [email], createdAt: new Date().toISOString() }),
    addEditor: (e) => updateDoc(spaceRef, { editors: arrayUnion(norm(e)) }),
    removeEditor: (e) => updateDoc(spaceRef, { editors: arrayRemove(norm(e)) }),
  };
}
