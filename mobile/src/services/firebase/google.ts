// Selector de cuentas de Google en Android (@react-native-google-signin/google-signin).
// Devuelve el idToken, que auth.ts canjea por una sesión de Firebase.
//
// Es código nativo: NO existe en Expo Go. El módulo se carga recién al tocar el botón (import
// dinámico) para que Expo Go no se rompa al abrir la app; en Expo Go el botón ni se muestra.
// Configuración: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (ver firebase/README.md, "Login con Google").
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Android con build propio y el client ID configurado. (iPhone: pendiente, ver CLAUDE.md). */
export const nativeGoogleAvailable = Platform.OS === 'android' && !isExpoGo && Boolean(webClientId);

let loaded: Promise<GoogleModule> | null = null;

function googleModule(): Promise<GoogleModule> {
  if (!loaded) {
    loaded = import('@react-native-google-signin/google-signin').then((m) => {
      // webClientId (tipo "Web", el de Firebase Auth) es el que hace que Google devuelva el idToken.
      m.GoogleSignin.configure({ webClientId });
      return m;
    });
  }
  return loaded;
}

/** idToken de la cuenta elegida, o null si el usuario cerró el selector. */
export async function pickGoogleAccount(): Promise<string | null> {
  const { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } = await googleModule();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Si quedó una cuenta elegida de antes, mostrar igual el selector (puede querer otra).
    await GoogleSignin.signOut().catch(() => null);
    const res = await GoogleSignin.signIn();
    if (isCancelledResponse(res)) return null;
    if (!res.data.idToken) throw new Error('missing idToken');
    return res.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) {
        return null;
      }
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Para ingresar con Google necesitás Google Play Services actualizado');
      }
      // DEVELOPER_ERROR (10): la huella SHA-1 del build o el webClientId no coinciden con el
      // proyecto de Firebase. Ver firebase/README.md.
      if (__DEV__) console.warn('[google]', e.code, e.message);
    } else if (__DEV__) {
      console.warn('[google]', e);
    }
    throw new Error('No se pudo ingresar con Google. Probá de nuevo');
  }
}

/** Olvida la cuenta elegida en el teléfono (al cerrar sesión). */
export async function forgetGoogleAccount(): Promise<void> {
  if (!nativeGoogleAvailable || !loaded) return;
  const { GoogleSignin } = await loaded;
  await GoogleSignin.signOut().catch(() => null);
}
