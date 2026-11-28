// Búsqueda de profesores (grilla "Cercanos", mazo de "Descubrir" y perfil individual) y materias
// del desplegable. El alumno manda sus coordenadas como parámetro; la respuesta trae solo la
// distancia redondeada a 50 m, nunca coordenadas (regla de privacidad de la app).
import { onCall } from 'firebase-functions/v2/https';
import { distanceBetween, geohashQueryBounds } from 'geofire-common';

import {
  ageFrom,
  blockedWith,
  db,
  fail,
  normalizeKey,
  optionalNumber,
  requireAuth,
  userData,
  userRef,
  usersCol,
  type LocationDoc,
  type UserDoc,
} from './lib';

interface Origin {
  lat: number;
  lng: number;
}

/** Profesor tal como lo recibe la app (TeacherProfile de mobile/src/types/models.ts). */
interface TeacherResult {
  id: string;
  name: string;
  age: number | null;
  avatarUrl: string | null;
  subjects: string[];
  hourlyRate: number | null;
  rating: number;
  reviewCount: number;
  bio: string;
  cv: string;
  distanceKm: number | null;
}

/** Cuántos profesores se revisan como máximo cuando no se filtra por distancia. */
const SCAN_LIMIT = 500;

function originFrom(data: Record<string, unknown> | undefined): Origin | null {
  const lat = optionalNumber(data?.lat);
  const lng = optionalNumber(data?.lng);
  if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/** Distancia redondeada a 50 m (mínimo 50 m), como search_teachers en Supabase. */
function roundedKm(km: number): number {
  return Number(Math.max(0.05, Math.round(km / 0.05) * 0.05).toFixed(2));
}

interface Candidate {
  id: string;
  user: UserDoc;
  /** Distancia exacta (solo para filtrar y ordenar; no se devuelve). */
  km: number | null;
}

/**
 * Profesores activos visibles para `me` (sin él mismo ni bloqueados), con su distancia.
 * Con origen y radio, usa geohash sobre locations/ y trae solo los que están dentro.
 */
async function visibleTeachers(me: string, origin: Origin | null, maxKm: number | null): Promise<Candidate[]> {
  const blocked = await blockedWith(me);
  const out: Candidate[] = [];

  if (origin && maxKm !== null) {
    const center: [number, number] = [origin.lat, origin.lng];
    const bounds = geohashQueryBounds(center, maxKm * 1000);
    const snaps = await Promise.all(
      bounds.map(([start, end]) =>
        db.collection('locations').orderBy('geohash').startAt(start).endAt(end).get(),
      ),
    );
    const inRange = new Map<string, number>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        const loc = d.data() as LocationDoc;
        const km = distanceBetween([loc.lat, loc.lng], center);
        if (km <= maxKm) inRange.set(d.id, km);
      }
    }
    const ids = [...inRange.keys()].filter((id) => id !== me && !blocked.has(id));
    if (!ids.length) return out;
    const users = await db.getAll(...ids.map(userRef));
    for (const s of users) {
      const u = userData(s);
      if (u && u.role === 'teacher' && u.status === 'active') {
        out.push({ id: s.id, user: u, km: inRange.get(s.id) ?? null });
      }
    }
    return out;
  }

  const snap = await usersCol()
    .where('role', '==', 'teacher')
    .where('status', '==', 'active')
    .limit(SCAN_LIMIT)
    .get();
  const docs = snap.docs.filter((d) => d.id !== me && !blocked.has(d.id));
  const locations =
    origin && docs.length
      ? await db.getAll(...docs.map((d) => db.collection('locations').doc(d.id)))
      : [];
  const kmById = new Map<string, number>();
  for (const l of locations) {
    if (!l.exists || !origin) continue;
    const loc = l.data() as LocationDoc;
    kmById.set(l.id, distanceBetween([loc.lat, loc.lng], [origin.lat, origin.lng]));
  }
  for (const d of docs) out.push({ id: d.id, user: d.data() as UserDoc, km: kmById.get(d.id) ?? null });
  return out;
}

function toResult(c: Candidate): TeacherResult {
  const u = c.user;
  return {
    id: c.id,
    name: u.name,
    age: ageFrom(u.birthDate),
    avatarUrl: u.avatarUrl,
    subjects: u.subjects ?? [],
    hourlyRate: u.hourlyRate ?? null,
    rating: u.ratingAvg ?? 0,
    reviewCount: u.ratingCount ?? 0,
    bio: u.bio ?? '',
    cv: u.cv ?? '',
    distanceKm: c.km === null ? null : roundedKm(c.km),
  };
}

const byDistanceThenName = (a: Candidate, b: Candidate) => {
  if (a.km !== null && b.km !== null && a.km !== b.km) return a.km - b.km;
  if (a.km === null && b.km !== null) return 1;
  if (a.km !== null && b.km === null) return -1;
  return a.user.name.localeCompare(b.user.name, 'es');
};

/**
 * Parámetros (todos opcionales): lat, lng, maxKm, query, subjectId, teacherId, onlyUnseen, limit.
 * - teacherId: un solo profesor (perfil). - onlyUnseen: los que el alumno no likeó ni descartó.
 */
export const searchTeachers = onCall(async (req) => {
  const me = requireAuth(req);
  const data = (req.data ?? {}) as Record<string, unknown>;
  const origin = originFrom(data);
  const limit = Math.min(Math.max(Math.trunc(optionalNumber(data.limit) ?? 50), 1), 100);

  // Perfil individual.
  if (typeof data.teacherId === 'string' && data.teacherId) {
    const id = data.teacherId;
    const [u, blocked] = await Promise.all([userRef(id).get().then(userData), blockedWith(me)]);
    if (!u || u.role !== 'teacher' || u.status !== 'active' || id === me || blocked.has(id)) {
      return { teachers: [] };
    }
    let km: number | null = null;
    if (origin) {
      const l = await db.collection('locations').doc(id).get();
      if (l.exists) {
        const loc = l.data() as LocationDoc;
        km = distanceBetween([loc.lat, loc.lng], [origin.lat, origin.lng]);
      }
    }
    return { teachers: [toResult({ id, user: u, km })] };
  }

  // Sin ubicación no se puede filtrar por distancia: se listan todos.
  const maxKm = origin ? optionalNumber(data.maxKm) : null;
  if (maxKm !== null && (maxKm <= 0 || maxKm > 20000)) fail('Distancia inválida', 'invalid-argument');

  let candidates = await visibleTeachers(me, origin, maxKm);

  const subjectId = typeof data.subjectId === 'string' && data.subjectId ? data.subjectId : null;
  if (subjectId) candidates = candidates.filter((c) => c.user.subjectKeys?.includes(subjectId));

  const q = typeof data.query === 'string' ? normalizeKey(data.query) : '';
  if (q) {
    candidates = candidates.filter(
      (c) => c.user.nameKey.includes(q) || (c.user.subjectKeys ?? []).some((k) => k.includes(q)),
    );
  }

  if (data.onlyUnseen === true) {
    const seen = await db.collection('swipes').where('swiperId', '==', me).get();
    const seenIds = new Set(seen.docs.map((d) => d.get('targetId') as string));
    candidates = candidates.filter((c) => !seenIds.has(c.id));
  }

  candidates.sort(byDistanceThenName);
  return { teachers: candidates.slice(0, limit).map(toResult) };
});

/**
 * Materias del desplegable de "Cercanos": las de los profesores visibles, con cuántos de ellos
 * están dentro del radio (todos, si no hay ubicación). Parámetros: lat, lng, maxKm.
 */
export const availableSubjects = onCall(async (req) => {
  const me = requireAuth(req);
  const data = (req.data ?? {}) as Record<string, unknown>;
  const origin = originFrom(data);
  const maxKm = origin ? optionalNumber(data.maxKm) : null;

  // Todos los visibles (para que aparezcan las materias aunque no haya nadie en el radio).
  const all = await visibleTeachers(me, origin, null);
  const subjects = new Map<string, { name: string; teachersInRange: number }>();
  for (const c of all) {
    const inRange = maxKm === null || origin === null || (c.km !== null && c.km <= maxKm);
    (c.user.subjectKeys ?? []).forEach((key, i) => {
      const entry = subjects.get(key) ?? { name: c.user.subjects?.[i] ?? key, teachersInRange: 0 };
      if (inRange) entry.teachersInRange++;
      subjects.set(key, entry);
    });
  }
  return {
    subjects: [...subjects.entries()]
      .map(([id, s]) => ({ id, name: s.name, teachersInRange: s.teachersInRange }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
  };
});
