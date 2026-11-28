// Traduce errores de Firebase (Auth, Firestore, Storage, Cloud Functions) a mensajes en español.
// Las Cloud Functions ya mandan mensajes en español para los errores de negocio
// ("Ya calificaste esta sesión"...): esos se muestran tal cual.

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email o contraseña incorrectos',
  'auth/invalid-login-credentials': 'Email o contraseña incorrectos',
  'auth/wrong-password': 'Email o contraseña incorrectos',
  'auth/user-not-found': 'Email o contraseña incorrectos',
  'auth/invalid-email': 'Email inválido',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese email',
  'auth/weak-password': 'La contraseña es muy débil',
  'auth/too-many-requests': 'Demasiados intentos. Probá de nuevo en unos minutos',
  'auth/user-disabled': 'Tu cuenta está suspendida',
  'auth/requires-recent-login': 'Por seguridad, volvé a ingresar y probá de nuevo',
  'auth/user-token-expired': 'Tu sesión expiró. Volvé a ingresar',
  'auth/account-exists-with-different-credential':
    'Ya existe una cuenta con ese email. Ingresá con tu email y contraseña',
  'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permitila y probá de nuevo',
  'auth/operation-not-allowed': 'Este método de ingreso no está habilitado',
};

const OFFLINE = 'Sin conexión. Revisá tu internet y probá de nuevo';

/** Códigos de las Cloud Functions cuyo mensaje escribimos nosotros (en español). */
const FUNCTION_MESSAGE_CODES = new Set([
  'invalid-argument',
  'failed-precondition',
  'not-found',
  'permission-denied',
  'already-exists',
]);

export function toAppError(e: unknown, fallback = 'Ocurrió un error. Probá de nuevo'): Error {
  if (!e || typeof e !== 'object') return new Error(fallback);
  const { code = '', message = '' } = e as { code?: string; message?: string };

  if (AUTH_MESSAGES[code]) return new Error(AUTH_MESSAGES[code]);
  if (code === 'auth/network-request-failed') return new Error(OFFLINE);

  if (code.startsWith('functions/')) {
    const sub = code.slice('functions/'.length);
    if (FUNCTION_MESSAGE_CODES.has(sub) && message) return new Error(message);
    if (sub === 'unauthenticated') return new Error('Tu sesión expiró. Volvé a ingresar');
    if (sub === 'unavailable' || sub === 'deadline-exceeded') return new Error(OFFLINE);
  }

  // Firestore / Storage
  if (code === 'permission-denied' || code === 'storage/unauthorized') {
    return new Error('No tenés permiso para hacer esto');
  }
  if (code === 'unavailable' || /network|fetch/i.test(message)) return new Error(OFFLINE);
  if (code === 'not-found' || code === 'storage/object-not-found') {
    return new Error('No encontramos lo que buscabas');
  }

  if (__DEV__) console.warn('[firebase]', code, message);
  return new Error(fallback);
}
