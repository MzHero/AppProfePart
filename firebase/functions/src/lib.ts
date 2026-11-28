// Utilidades comunes de las Cloud Functions: Admin SDK, autenticación, errores y modelo de datos.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp, type DocumentSnapshot } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

initializeApp();

export const db = getFirestore();
export const adminAuth = getAuth();
export const bucket = () => getStorage().bucket();
export { FieldValue, Timestamp };

// ---------------------------------------------------------------------------------------------
// Modelo de datos (Firestore)
// ---------------------------------------------------------------------------------------------
//   users/{uid}              perfil (solo lo lee el dueño; los demás lo ven a través de funciones)
//   locations/{uid}          ubicación redondeada del profesor + geohash (nadie la lee desde la app)
//   swipes/{swiper}_{target} like/pass (alumno -> profe = solicitud; profe -> alumno = respuesta)
//   matches/{a}_{b}          match = chat (a < b). Subcolección messages/.
//   studySessions/{id}       sesiones de estudio de un match
//   reviews/{session}_{uid}  reseñas (una por sesión y por persona)
//   blocks/{blocker}_{blocked}
//   reports/{id}

export type Role = 'student' | 'teacher';

export interface UserDoc {
  email: string;
  name: string;
  /** Nombre normalizado (minúsculas, sin tildes) para buscar. */
  nameKey: string;
  role: Role;
  /** 'AAAA-MM-DD' o null. Privada: solo la ve el dueño; a los demás se les muestra la edad. */
  birthDate: string | null;
  bio: string | null;
  avatarUrl: string | null;
  avatarPath: string | null;
  status: 'active' | 'suspended' | 'deleted';
  createdAt: Timestamp;
  /** Promedio (la última reseña de cada persona) y cantidad. Los recalcula submitReview. */
  ratingAvg: number;
  ratingCount: number;
  // Solo profesores
  subjects?: string[];
  subjectKeys?: string[];
  hourlyRate?: number | null;
  cv?: string | null;
  hasLocation?: boolean;
}

export interface LocationDoc {
  lat: number;
  lng: number;
  geohash: string;
}

export interface SwipeDoc {
  swiperId: string;
  targetId: string;
  action: 'like' | 'pass';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PersonSummary {
  name: string;
  avatarUrl: string | null;
}

export interface MatchDoc {
  participants: [string, string];
  studentId: string;
  teacherId: string;
  student: PersonSummary;
  teacher: PersonSummary;
  createdAt: Timestamp;
  lastActivityAt: Timestamp;
  lastMessage: { id: string; text: string; senderId: string; createdAt: Timestamp } | null;
  /** true si alguno bloqueó al otro: el chat desaparece para los dos. */
  blocked: boolean;
  /** Sesión de estudio propuesta o en curso (una sola por match). */
  openSessionId: string | null;
}

export interface StudySessionDoc {
  matchId: string;
  participants: [string, string];
  proposedBy: string;
  proposedAt: Timestamp;
  startedAt: Timestamp | null;
  endRequestedBy: string | null;
  endRequestedAt: Timestamp | null;
  endedAt: Timestamp | null;
  endReason: 'both' | 'timeout' | 'cancelled' | null;
  /** Quiénes ya calificaron esta sesión. */
  reviewers: string[];
}

export interface ReviewDoc {
  sessionId: string;
  matchId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string | null;
  createdAt: Timestamp;
}

export const pairId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);

// ---------------------------------------------------------------------------------------------
// Errores y entrada
// ---------------------------------------------------------------------------------------------

/** Error con mensaje para mostrar al usuario (la app muestra `message` tal cual). */
export function fail(
  message: string,
  code: 'invalid-argument' | 'failed-precondition' | 'not-found' | 'permission-denied' | 'already-exists' = 'failed-precondition',
  details?: Record<string, unknown>,
): never {
  throw new HttpsError(code, message, details);
}

export function requireAuth(req: CallableRequest): string {
  if (!req.auth) fail('Tu sesión expiró. Volvé a ingresar.', 'permission-denied');
  return req.auth.uid;
}

export function str(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v) fail(`Falta el dato: ${field}`, 'invalid-argument');
  return v;
}

export function optionalNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

// ---------------------------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------------------------

export const usersCol = () => db.collection('users');
export const userRef = (uid: string) => usersCol().doc(uid);

export function userData(snap: DocumentSnapshot): UserDoc | null {
  return snap.exists ? (snap.data() as UserDoc) : null;
}

/** Usuarios activos por id (los que no existen o no están activos no vienen). */
export async function activeUsers(ids: string[]): Promise<Map<string, UserDoc>> {
  const out = new Map<string, UserDoc>();
  const unique = [...new Set(ids)];
  if (!unique.length) return out;
  const snaps = await db.getAll(...unique.map(userRef));
  for (const s of snaps) {
    const u = userData(s);
    if (u && u.status === 'active') out.set(s.id, u);
  }
  return out;
}

/** Ids de quienes tienen un bloqueo con `uid`, en cualquier sentido. */
export async function blockedWith(uid: string): Promise<Set<string>> {
  const [mine, theirs] = await Promise.all([
    db.collection('blocks').where('blockerId', '==', uid).get(),
    db.collection('blocks').where('blockedId', '==', uid).get(),
  ]);
  const out = new Set<string>();
  mine.forEach((d) => out.add(d.get('blockedId')));
  theirs.forEach((d) => out.add(d.get('blockerId')));
  return out;
}

export async function isBlockedPair(a: string, b: string): Promise<boolean> {
  const [x, y] = await db.getAll(
    db.collection('blocks').doc(`${a}_${b}`),
    db.collection('blocks').doc(`${b}_${a}`),
  );
  return x.exists || y.exists;
}

/** Minúsculas y sin tildes (para buscar sin distinguir "Física" de "fisica"). */
export function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function ageFrom(birthDate: string | null | undefined): number | null {
  if (!birthDate) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

export const iso = (t: Timestamp | null | undefined) => (t ? t.toDate().toISOString() : null);
