// Datos en la nube con Firebase. Cualquiera ve la liga sin iniciar sesión;
// solo los organizadores, con nick y contraseña, pueden registrar. Por debajo
// se usa el inicio de sesión con correo de Firebase con un correo interno
// (nick@liga-commander.app) que nadie ve. El registro sigue siendo solo de
// agregar: las reglas prohíben editar o borrar entradas.
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, onSnapshot, setDoc, updateDoc, writeBatch, arrayUnion, arrayRemove,
} from 'firebase/firestore';
import { validateBackup } from './store.js';

const DOMAIN = 'liga-commander.app';
const NICK = /^[a-z0-9._-]{3,20}$/;

export const cleanNick = (nick) => String(nick ?? '').trim().toLowerCase();
export const nickOf = (email) => String(email ?? '').split('@')[0];
const emailOf = (nick) => `${cleanNick(nick)}@${DOMAIN}`;

function checkCredentials(nick, password) {
  if (!NICK.test(cleanNick(nick))) throw new Error('El nick debe tener de 3 a 20 letras, números, punto, guion o guion bajo, sin espacios.');
  if (String(password ?? '').length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
}

function friendly(err) {
  const code = err?.code ?? '';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(code)) return new Error('Nick o contraseña incorrectos.');
  if (code === 'auth/too-many-requests') return new Error('Demasiados intentos. Espera unos minutos.');
  if (code === 'auth/network-request-failed') return new Error('Sin conexión. Intenta de nuevo.');
  if (code === 'auth/email-already-in-use') return new Error('Ese nick ya existe.');
  if (code === 'permission-denied') return new Error('No tienes permiso para hacer esto.');
  return err instanceof Error ? err : new Error(String(err));
}

// Firestore no admite listas anidadas (las mesas de una ronda lo son): el
// contenido de cada entrada se guarda como texto JSON en `data`.
const pack = (e, at, i, by) => {
  const { seq, at: _at, by: _by, _id, ...rest } = e;
  return { type: e.type, at, i, by, data: JSON.stringify(rest) };
};
const unpack = (d) => {
  const raw = d.data();
  let body = {};
  try { body = JSON.parse(raw.data ?? '{}'); } catch { /* entrada dañada: queda sin contenido */ }
  return { ...body, id: d.id, type: raw.type, at: raw.at, i: raw.i, by: raw.by };
};

function ordered(docs) {
  return docs
    .map(unpack)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : (a.i ?? 0) - (b.i ?? 0) || (a.id < b.id ? -1 : 1)))
    .map(({ id, i, ...e }, n) => ({ ...e, _id: id, seq: n + 1 }));
}

/**
 * Conecta con Firebase. `onState` recibe:
 *  { status: 'loading' }
 *  { status: 'no-space' }                 (aún no se creó la liga en la nube)
 *  { status: 'ready', role, nick, owner, editors, store, ready }
 *      role: 'viewer' | 'editor' | 'owner'
 *  { status: 'error', message }
 */
export function connectCloud(config, spaceId, onState) {
  const fb = initializeApp(config);
  const auth = getAuth(fb);
  const db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const spaceRef = doc(db, 'spaces', spaceId);
  const logRef = collection(spaceRef, 'log');

  let onWriteError = () => {};
  let email = null;
  let log = [];
  let space = undefined; // undefined = cargando, null = no existe
  let logReady = false;

  const role = () => {
    if (!space || !email) return 'viewer';
    if (space.owner === email) return 'owner';
    return (space.editors ?? []).includes(email) ? 'editor' : 'viewer';
  };

  const store = {
    get log() { return log; },
    onWriteError(cb) { onWriteError = cb; },
    async append(entries) {
      if (role() === 'viewer') throw new Error('Inicia sesión como organizador para registrar.');
      const at = new Date().toISOString();
      const list = [].concat(entries);
      const batch = writeBatch(db);
      list.forEach((e, i) => {
        batch.set(doc(logRef), pack(e, at, i, email));
      });
      // Sin esperar al servidor: sin conexión, la escritura queda en cola y
      // la vista local se actualiza al instante.
      batch.commit().catch((err) => onWriteError(friendly(err)));
      return list;
    },
    /** Elimina de la nube entradas que ya no aportan (ver prunable). */
    async prune(seqs) {
      if (role() === 'viewer' || !seqs.size) return;
      const ids = log.filter((e) => seqs.has(e.seq)).map((e) => e._id).filter(Boolean);
      // Primero lo oculto y al final las marcas de borrado: si se corta a medias, sigue oculto.
      const markers = new Set(log.filter((e) => seqs.has(e.seq) && e.type === 'league-delete').map((e) => e._id));
      const ordered = [...ids.filter((id) => !markers.has(id)), ...ids.filter((id) => markers.has(id))];
      for (let k = 0; k < ordered.length; k += 400) {
        const batch = writeBatch(db);
        for (const id of ordered.slice(k, k + 400)) batch.delete(doc(logRef, id));
        await batch.commit();
      }
    },
    /** Sube un registro completo (copia o datos locales) a una nube vacía. */
    async restore(data) {
      if (role() === 'viewer') throw new Error('Inicia sesión como organizador.');
      if (log.length) throw new Error('La liga en la nube ya tiene datos.');
      const entries = validateBackup(data);
      for (let k = 0; k < entries.length; k += 400) {
        const batch = writeBatch(db);
        entries.slice(k, k + 400).forEach((e, j) => {
          batch.set(doc(logRef), pack(e, e.at ?? new Date(0).toISOString(), k + j, email));
        });
        await batch.commit();
      }
    },
  };

  const publish = () => {
    if (space === undefined) return onState({ status: 'loading' });
    if (space === null) return onState({ status: 'no-space', nick: email && nickOf(email) });
    onState({
      status: 'ready',
      role: role(),
      nick: email && nickOf(email),
      owner: nickOf(space.owner),
      editors: (space.editors ?? []).map(nickOf),
      store,
      ready: logReady,
    });
  };

  onAuthStateChanged(auth, (user) => {
    email = user?.email ?? null;
    publish();
  });

  onSnapshot(spaceRef, (snap) => {
    space = snap.exists() ? snap.data() : null;
    publish();
  }, (err) => onState({ status: 'error', message: friendly(err).message }));

  onSnapshot(logRef, (q) => {
    log = ordered(q.docs);
    logReady = true;
    publish();
  }, (err) => onState({ status: 'error', message: friendly(err).message }));

  return {
    async signIn(nick, password) {
      checkCredentials(nick, password);
      try {
        await signInWithEmailAndPassword(auth, emailOf(nick), password);
      } catch (err) {
        throw friendly(err);
      }
    },
    signOut: () => signOut(auth),
    /** Primera vez: crea al dueño y el espacio de la liga. */
    async createSpace(nick, password) {
      checkCredentials(nick, password);
      try {
        try {
          await createUserWithEmailAndPassword(auth, emailOf(nick), password);
        } catch (err) {
          if (err.code !== 'auth/email-already-in-use') throw err;
          await signInWithEmailAndPassword(auth, emailOf(nick), password);
        }
        const me = emailOf(nick);
        await setDoc(spaceRef, { owner: me, editors: [me], createdAt: new Date().toISOString() });
      } catch (err) {
        throw friendly(err);
      }
    },
    /**
     * El dueño crea la cuenta de otro organizador. Se usa una segunda
     * instancia de Firebase para no cerrar la sesión del dueño.
     */
    async addEditor(nick, password) {
      checkCredentials(nick, password);
      const target = emailOf(nick);
      const sec = initializeApp(config, `alta-${Date.now()}`);
      let existed = false;
      try {
        await createUserWithEmailAndPassword(getAuth(sec), target, password);
      } catch (err) {
        if (err.code !== 'auth/email-already-in-use') throw friendly(err);
        existed = true; // el nick ya existía (p. ej. se había quitado): conserva su contraseña
      } finally {
        await signOut(getAuth(sec)).catch(() => {});
        await deleteApp(sec).catch(() => {});
      }
      try {
        await updateDoc(spaceRef, { editors: arrayUnion(target) });
      } catch (err) {
        throw friendly(err);
      }
      return { existed };
    },
    async removeEditor(nick) {
      try {
        await updateDoc(spaceRef, { editors: arrayRemove(emailOf(nick)) });
      } catch (err) {
        throw friendly(err);
      }
    },
  };
}
