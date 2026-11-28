// Perfil propio: alta, edición, foto, ubicación del profesor, eliminar cuenta y perfil público.
import { getDownloadURL } from 'firebase-admin/storage';
import { onCall } from 'firebase-functions/v2/https';
import { geohashForLocation } from 'geofire-common';

import {
  adminAuth,
  bucket,
  db,
  fail,
  isBlockedPair,
  normalizeKey,
  requireAuth,
  str,
  Timestamp,
  userData,
  userRef,
  type Role,
  type UserDoc,
} from './lib';
import { recomputeRating } from './reviews';

/** Perfil nuevo con los valores por defecto (lo usan createProfile y el seed). */
export function newUserDoc(input: {
  email: string;
  name: string;
  role: Role;
  birthDate?: string | null;
}): UserDoc {
  const base: UserDoc = {
    email: input.email,
    name: input.name,
    nameKey: normalizeKey(input.name),
    role: input.role,
    birthDate: input.birthDate ?? null,
    bio: null,
    avatarUrl: null,
    avatarPath: null,
    status: 'active',
    createdAt: Timestamp.now(),
    ratingAvg: 0,
    ratingCount: 0,
  };
  return input.role === 'teacher'
    ? { ...base, subjects: [], subjectKeys: [], hourlyRate: null, cv: null, hasLocation: false }
    : base;
}

/** Texto opcional: recortado, vacío = null; si supera `max` caracteres, error. */
function optionalText(v: unknown, max: number, message: string): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') fail(message, 'invalid-argument');
  const t = v.trim();
  if (t.length > max) fail(message, 'invalid-argument');
  return t || null;
}

function validBirthDate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    fail('La fecha de nacimiento no es válida', 'invalid-argument');
  }
  const date = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== v) {
    fail('La fecha de nacimiento no es válida', 'invalid-argument');
  }
  if (v <= '1900-01-01' || date.getTime() >= Date.now()) {
    fail('La fecha de nacimiento no es válida', 'invalid-argument');
  }
  return v;
}

function validSubjects(v: unknown): { subjects: string[]; subjectKeys: string[] } {
  if (!Array.isArray(v)) fail('Las materias no son válidas', 'invalid-argument');
  const byKey = new Map<string, string>();
  for (const raw of v) {
    if (typeof raw !== 'string') continue;
    const name = raw.trim();
    if (name.length < 1 || name.length > 60) continue;
    const key = normalizeKey(name);
    if (!byKey.has(key)) byKey.set(key, name);
  }
  if (byKey.size > 15) fail('Máximo 15 materias', 'invalid-argument');
  const entries = [...byKey.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  return { subjects: entries.map((e) => e[1]), subjectKeys: entries.map((e) => e[0]) };
}

/** Actualiza el nombre y la foto que se muestran en los chats del usuario. */
async function propagateSummary(uid: string, role: Role, user: Pick<UserDoc, 'name' | 'avatarUrl'>) {
  const matches = await db.collection('matches').where('participants', 'array-contains', uid).get();
  const writer = db.bulkWriter();
  matches.forEach((m) =>
    writer.update(m.ref, { [role]: { name: user.name, avatarUrl: user.avatarUrl ?? null } }),
  );
  await writer.close();
}

/** Después de registrarse en Firebase Auth: crea el perfil (si no existe). */
export const createProfile = onCall(async (req) => {
  const uid = requireAuth(req);
  const role: Role = req.data?.role === 'teacher' ? 'teacher' : 'student';
  const authUser = await adminAuth.getUser(uid);
  const email = (authUser.email ?? '').toLowerCase();
  const typed = typeof req.data?.name === 'string' ? req.data.name.trim().slice(0, 100) : '';
  const name = typed || email.split('@')[0] || 'Usuario';

  const ref = userRef(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) tx.set(ref, newUserDoc({ email, name, role }));
  });
  return { ok: true };
});

export const updateMyProfile = onCall(async (req) => {
  const uid = requireAuth(req);
  const ref = userRef(uid);
  const me = userData(await ref.get());
  if (!me) fail('No encontramos tu perfil', 'not-found');
  const changes = (req.data ?? {}) as Record<string, unknown>;
  const update: Partial<UserDoc> = {};

  if (changes.name !== undefined) {
    const name = typeof changes.name === 'string' ? changes.name.trim() : '';
    if (name.length < 1 || name.length > 100) fail('Ingresá tu nombre', 'invalid-argument');
    update.name = name;
    update.nameKey = normalizeKey(name);
  }
  if (changes.bio !== undefined) {
    update.bio = optionalText(changes.bio, 280, 'La descripción puede tener hasta 280 caracteres');
  }
  if (changes.birthDate !== undefined) update.birthDate = validBirthDate(changes.birthDate);

  if (changes.subjects !== undefined) {
    if (me.role !== 'teacher') fail('Solo los profesores pueden cargar materias', 'permission-denied');
    Object.assign(update, validSubjects(changes.subjects));
  }
  // Como en Supabase: para un alumno, precio y CV no hacen nada.
  if (me.role === 'teacher') {
    if (changes.cv !== undefined) {
      update.cv = optionalText(changes.cv, 1000, 'La experiencia puede tener hasta 1000 caracteres');
    }
    if (changes.hourlyRate !== undefined) {
      const rate = changes.hourlyRate;
      if (rate !== null && (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0)) {
        fail('El precio no es válido', 'invalid-argument');
      }
      update.hourlyRate = rate === null ? null : Math.round(rate * 100) / 100;
    }
  }

  if (Object.keys(update).length) await ref.update(update);
  if (update.name !== undefined && update.name !== me.name) {
    await propagateSummary(uid, me.role, { name: update.name, avatarUrl: me.avatarUrl });
  }
  return { ok: true };
});

/** La app sube la foto a Storage (avatars/<uid>/...) y avisa acá cuál es. */
export const setMyAvatar = onCall(async (req) => {
  const uid = requireAuth(req);
  const path = str(req.data?.path, 'path');
  const prefix = `avatars/${uid}/`;
  if (!path.startsWith(prefix) || path.includes('..')) fail('Foto inválida', 'invalid-argument');

  const file = bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) fail('No encontramos la foto subida', 'not-found');
  const avatarUrl = await getDownloadURL(file);

  const ref = userRef(uid);
  const me = userData(await ref.get());
  if (!me) fail('No encontramos tu perfil', 'not-found');
  await ref.update({ avatarUrl, avatarPath: path });
  await propagateSummary(uid, me.role, { name: me.name, avatarUrl });

  // Las fotos anteriores ya no se usan.
  const [files] = await bucket().getFiles({ prefix });
  await Promise.all(files.filter((f) => f.name !== path).map((f) => f.delete().catch(() => {})));
  return { ok: true };
});

/** Profesor: guarda su ubicación redondeada a 3 decimales (~100 m). Nunca se devuelve. */
export const setMyLocation = onCall(async (req) => {
  const uid = requireAuth(req);
  const lat = req.data?.lat;
  const lng = req.data?.lng;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !(lat >= -90 && lat <= 90) ||
    !(lng >= -180 && lng <= 180)
  ) {
    fail('Ubicación inválida', 'invalid-argument');
  }
  const me = userData(await userRef(uid).get());
  if (!me || me.role !== 'teacher') return { ok: true }; // solo los profesores aparecen por distancia

  const rLat = Math.round(lat * 1000) / 1000;
  const rLng = Math.round(lng * 1000) / 1000;
  const batch = db.batch();
  batch.set(db.collection('locations').doc(uid), {
    lat: rLat,
    lng: rLng,
    geohash: geohashForLocation([rLat, rLng]),
  });
  batch.update(userRef(uid), { hasLocation: true });
  await batch.commit();
  return { ok: true };
});

/** Perfil público de un alumno o profesor, con su puntaje. */
export const getPublicProfile = onCall(async (req) => {
  const uid = requireAuth(req);
  const userId = str(req.data?.userId, 'userId');
  const u = userData(await userRef(userId).get());
  if (!u || u.status !== 'active' || (userId !== uid && (await isBlockedPair(uid, userId)))) {
    fail('Este perfil no está disponible', 'not-found');
  }
  return {
    id: userId,
    name: u.name,
    role: u.role,
    avatarUrl: u.avatarUrl,
    bio: u.bio ?? '',
    rating: u.ratingAvg ?? 0,
    reviewCount: u.ratingCount ?? 0,
  };
});

/**
 * Eliminar la cuenta (requisito de Apple). Borra todo lo del usuario, como el ON DELETE CASCADE
 * de Supabase: perfil, ubicación, likes, chats con sus mensajes, sesiones, reseñas (hechas y
 * recibidas), bloqueos, reportes y fotos. Al final, la cuenta de Firebase Auth.
 */
export const deleteMyAccount = onCall({ timeoutSeconds: 300 }, async (req) => {
  const uid = requireAuth(req);
  await deleteUserData(uid);
  await adminAuth.deleteUser(uid).catch((e: { code?: string }) => {
    if (e.code !== 'auth/user-not-found') throw e;
  });
  return { ok: true };
});

export async function deleteUserData(uid: string) {
  const q = (col: string, field: string, op: '==' | 'array-contains' = '==') =>
    db.collection(col).where(field, op, uid).get();

  const [matches, sessions, written, received, swipesOut, swipesIn, blocksOut, blocksIn, reportsOut, reportsIn] =
    await Promise.all([
      q('matches', 'participants', 'array-contains'),
      q('studySessions', 'participants', 'array-contains'),
      q('reviews', 'reviewerId'),
      q('reviews', 'revieweeId'),
      q('swipes', 'swiperId'),
      q('swipes', 'targetId'),
      q('blocks', 'blockerId'),
      q('blocks', 'blockedId'),
      q('reports', 'reporterId'),
      q('reports', 'reportedId'),
    ]);

  // Los chats tienen la subcolección de mensajes: recursiveDelete borra todo.
  for (const m of matches.docs) await db.recursiveDelete(m.ref);

  const writer = db.bulkWriter();
  for (const snap of [sessions, written, received, swipesOut, swipesIn, blocksOut, blocksIn, reportsOut, reportsIn]) {
    snap.forEach((d) => writer.delete(d.ref));
  }
  writer.delete(db.collection('locations').doc(uid));
  writer.delete(userRef(uid));
  await writer.close();

  await bucket()
    .deleteFiles({ prefix: `avatars/${uid}/` })
    .catch(() => {});

  // Las personas que este usuario había calificado pierden esa reseña: recalcular su promedio.
  const reviewees = new Set<string>();
  written.forEach((d) => reviewees.add(d.get('revieweeId')));
  await Promise.all([...reviewees].map((id) => recomputeRating(id)));
}
