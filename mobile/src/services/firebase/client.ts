// Cliente de Firebase (JS SDK). Solo lo importan los archivos de services/firebase/.
//
// Configuración (mobile/.env.local, ver .env.example): EXPO_PUBLIC_FIREBASE_* con los datos de
// la app web del proyecto (Consola de Firebase -> Configuración del proyecto -> Tus apps).
// Son datos públicos: la seguridad la dan las reglas de Firestore/Storage y las Cloud Functions.
// Si faltan, la app usa Supabase (si está configurado) o los datos mock (services/index.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { Platform } from 'react-native';

import { toAppError } from './errors';

// Acceso directo (no dinámico) para que Expo inyecte las variables en el bundle.
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

/** Región de las Cloud Functions (la misma que Firestore). */
const FUNCTIONS_REGION = 'southamerica-east1';

let app: FirebaseApp | null = null;
let authInstance: FirebaseAuth.Auth | null = null;

function firebaseApp(): FirebaseApp {
  if (!app) {
    if (!isFirebaseConfigured) throw new Error('Firebase no está configurado');
    app = getApps().length ? getApp() : initializeApp(config);
  }
  return app;
}

/**
 * Auth con la sesión guardada en AsyncStorage (si no, se pierde al cerrar la app).
 * `getReactNativePersistence` solo existe en el build de React Native del SDK (Metro lo elige
 * solo); los tipos de TypeScript son los del build web, por eso se lee así. En web, el default.
 */
export function auth(): FirebaseAuth.Auth {
  if (authInstance) return authInstance;
  const a = firebaseApp();
  const rnPersistence = (
    FirebaseAuth as unknown as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
    }
  ).getReactNativePersistence;
  if (Platform.OS === 'web' || !rnPersistence) {
    authInstance = FirebaseAuth.getAuth(a);
  } else {
    try {
      authInstance = FirebaseAuth.initializeAuth(a, { persistence: rnPersistence(AsyncStorage) });
    } catch {
      // Ya inicializado (recarga en caliente durante el desarrollo).
      authInstance = FirebaseAuth.getAuth(a);
    }
  }
  return authInstance;
}

export const db = (): Firestore => getFirestore(firebaseApp());
export const storage = (): FirebaseStorage => getStorage(firebaseApp());
const functions = (): Functions => getFunctions(firebaseApp(), FUNCTIONS_REGION);

/** Llama a una Cloud Function "callable" y traduce los errores al español. */
export async function call<T = unknown>(name: string, data?: Record<string, unknown>): Promise<T> {
  try {
    const res = await httpsCallable<Record<string, unknown> | undefined, T>(
      functions(),
      name,
    )(data);
    return res.data;
  } catch (e) {
    throw toAppError(e);
  }
}

/** uid del usuario con sesión. */
export function requireUserId(): string {
  const id = auth().currentUser?.uid;
  if (!id) throw new Error('Tu sesión expiró. Volvé a ingresar.');
  return id;
}
