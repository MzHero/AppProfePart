// Sesión con Firebase Auth (email y contraseña) + perfil en Firestore (users/{uid}).
// El perfil lo crea la Cloud Function createProfile justo después de registrarse, y todas las
// ediciones pasan por funciones (validan los datos y actualizan los chats con el nombre/foto).
import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { Platform } from 'react-native';

import type { User } from '@/types/models';
import type { AuthService } from '../types';
import { auth, call, db, requireUserId, storage } from './client';
import { toAppError } from './errors';
import { forgetGoogleAccount, nativeGoogleAvailable, pickGoogleAccount } from './google';
import { toUser } from './mappers';

/** Último perfil cargado (lo usan otros servicios para armar datos del usuario actual). */
let cachedProfile: User | null = null;
export const getCachedProfile = () => cachedProfile;

async function hasProfile(uid: string): Promise<boolean> {
  try {
    return (await getDoc(doc(db(), 'users', uid))).exists();
  } catch (e) {
    throw toAppError(e);
  }
}

/** Cuenta de Auth recién creada que no llegó a tener perfil: se borra para no dejarla huérfana. */
async function discardAuthUser() {
  const user = auth().currentUser;
  if (user) await deleteUser(user).catch(() => firebaseSignOut(auth()));
  await forgetGoogleAccount();
}

async function loadProfile(): Promise<User> {
  const uid = requireUserId();
  let snap;
  try {
    snap = await getDoc(doc(db(), 'users', uid));
  } catch (e) {
    throw toAppError(e);
  }
  if (!snap.exists()) throw new Error('No encontramos tu perfil');
  cachedProfile = toUser(uid, snap.data());
  return cachedProfile;
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export const firebaseAuthService: AuthService = {
  async getSession() {
    // La sesión guardada se restaura de forma asíncrona al abrir la app.
    await auth().authStateReady();
    if (!auth().currentUser) return null;
    try {
      return await loadProfile();
    } catch {
      return null;
    }
  },

  onAuthChange(callback) {
    // La primera llamada es el estado inicial (eso lo resuelve getSession): se ignora.
    let initial = true;
    return onAuthStateChanged(auth(), (user) => {
      if (initial) {
        initial = false;
        return;
      }
      if (!user) {
        cachedProfile = null;
        callback(null);
        return;
      }
      // Al registrarse, el perfil todavía no existe en este momento: signUp lo devuelve después.
      loadProfile()
        .then(callback)
        .catch(() => {});
    });
  },

  async signIn(email, password) {
    try {
      await signInWithEmailAndPassword(auth(), email.trim().toLowerCase(), password);
    } catch (e) {
      throw toAppError(e);
    }
    return loadProfile();
  },

  async signUp({ name, email, password, role }) {
    try {
      await createUserWithEmailAndPassword(auth(), email.trim().toLowerCase(), password);
    } catch (e) {
      throw toAppError(e);
    }
    try {
      await call('createProfile', { name: name.trim(), role });
    } catch (e) {
      // Sin perfil la cuenta no sirve: se borra para que pueda volver a registrarse.
      await discardAuthUser();
      throw e;
    }
    // Firebase no exige confirmar el email para ingresar (se puede pedir más adelante).
    return { user: await loadProfile(), needsEmailConfirmation: false };
  },

  googleAvailable: Platform.OS === 'web' || nativeGoogleAvailable,

  async signInWithGoogle({ role } = {}) {
    try {
      if (Platform.OS === 'web') {
        await signInWithPopup(auth(), new GoogleAuthProvider());
      } else {
        const idToken = await pickGoogleAccount();
        if (!idToken) return null; // cerró el selector
        await signInWithCredential(auth(), GoogleAuthProvider.credential(idToken));
      }
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      throw code ? toAppError(e) : e; // los errores de google.ts ya vienen en español
    }

    const user = auth().currentUser;
    if (!user) throw new Error('No se pudo ingresar con Google. Probá de nuevo');
    if (!(await hasProfile(user.uid))) {
      if (!role) {
        await discardAuthUser();
        throw new Error(
          'Todavía no tenés una cuenta con ese Google. Tocá "Registrarse" y elegí si sos alumno o profesor.',
        );
      }
      try {
        await call('createProfile', { name: user.displayName ?? '', role });
      } catch (e) {
        await discardAuthUser();
        throw e;
      }
    }
    // Si ya tenía cuenta, entra con su rol de siempre (aunque en el registro haya elegido otro).
    return loadProfile();
  },

  async signOut() {
    cachedProfile = null;
    await forgetGoogleAccount();
    await firebaseSignOut(auth()).catch(() => {});
  },

  async updateProfile(changes) {
    await call('updateMyProfile', {
      ...(changes.name !== undefined && { name: changes.name }),
      ...(changes.bio !== undefined && { bio: changes.bio || null }),
      ...(changes.birthDate !== undefined && { birthDate: changes.birthDate || null }),
      ...(changes.cv !== undefined && { cv: changes.cv || null }),
      ...(changes.hourlyRate !== undefined && { hourlyRate: changes.hourlyRate ?? null }),
      ...(changes.subjects !== undefined && { subjects: changes.subjects }),
    });
    return loadProfile();
  },

  async uploadAvatar(localUri) {
    const uid = requireUserId();
    const ext = (localUri.split('?')[0].split('.').pop() ?? 'jpg').toLowerCase();
    const contentType = MIME_BY_EXT[ext] ?? 'image/jpeg';
    const path = `avatars/${uid}/avatar-${Date.now()}.${contentType.split('/')[1]}`;
    try {
      const blob = await fetch(localUri).then((r) => r.blob());
      await uploadBytes(ref(storage(), path), blob, { contentType });
    } catch (e) {
      throw toAppError(e, 'No pudimos subir la foto. Probá de nuevo');
    }
    // La función valida la foto, guarda la URL en el perfil y borra las anteriores.
    await call('setMyAvatar', { path });
    return loadProfile();
  },

  async deleteAccount() {
    await call('deleteMyAccount');
    cachedProfile = null;
    // La cuenta ya no existe en el servidor: solo limpiar la sesión local.
    await firebaseSignOut(auth()).catch(() => {});
  },
};
