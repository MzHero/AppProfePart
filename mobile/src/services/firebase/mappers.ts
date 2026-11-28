// Documentos de Firestore / respuestas de las Cloud Functions -> modelos de la UI (types/models.ts).
// El modelo de datos está documentado en firebase/functions/src/lib.ts.
import type { DocumentData, Timestamp } from 'firebase/firestore';

import type {
  Match,
  Message,
  PublicUser,
  Review,
  Role,
  StudySession,
  TeacherProfile,
  User,
} from '@/types/models';

const orUndef = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export const toIso = (t: Timestamp | null | undefined): string | null =>
  t ? t.toDate().toISOString() : null;

export function publicUser(
  id: string,
  name: string,
  avatarUrl: string | null | undefined,
  role: Role,
): PublicUser {
  return { id, name, avatarUrl: orUndef(avatarUrl), role };
}

/** users/{uid} (perfil propio). */
export function toUser(id: string, d: DocumentData): User {
  const isTeacher = d.role === 'teacher';
  return {
    id,
    role: d.role as Role,
    name: d.name ?? '',
    email: d.email ?? '',
    avatarUrl: orUndef(d.avatarUrl),
    bio: orUndef(d.bio),
    birthDate: orUndef(d.birthDate),
    subjects: isTeacher ? (d.subjects ?? []) : undefined,
    hourlyRate: isTeacher && typeof d.hourlyRate === 'number' ? d.hourlyRate : undefined,
    cv: isTeacher ? orUndef(d.cv) : undefined,
    hasLocation: isTeacher ? Boolean(d.hasLocation) : undefined,
  };
}

/** Profesor de searchTeachers. */
export interface TeacherResult {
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

export function toTeacher(r: TeacherResult): TeacherProfile {
  return { ...r, avatarUrl: orUndef(r.avatarUrl) };
}

/** matches/{id} -> Match (el chat ya aceptado). */
export function toMatch(id: string, d: DocumentData): Match {
  return {
    id,
    status: 'accepted',
    createdAt: toIso(d.createdAt) ?? '',
    student: publicUser(d.studentId, d.student?.name ?? '', d.student?.avatarUrl, 'student'),
    teacher: publicUser(d.teacherId, d.teacher?.name ?? '', d.teacher?.avatarUrl, 'teacher'),
  };
}

export function toMessage(id: string, matchId: string, d: DocumentData): Message {
  return {
    id,
    matchId,
    senderId: d.senderId,
    text: d.text,
    // Un mensaje propio recién enviado puede no tener todavía la hora del servidor.
    createdAt: toIso(d.createdAt) ?? new Date().toISOString(),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * studySessions/{id} -> StudySession con su estado efectivo. Mismo cálculo que
 * get_study_session en Supabase: a las 24 h del último paso la propuesta se cancela y la
 * sesión empezada se cierra sola (aunque el servidor todavía no lo haya guardado).
 */
export function toStudySession(id: string, d: DocumentData, me: string): StudySession {
  const proposedAt = toIso(d.proposedAt) ?? '';
  const startedAt = toIso(d.startedAt);
  const endRequestedAt = toIso(d.endRequestedAt);
  const from = endRequestedAt ?? startedAt ?? proposedAt;
  const deadline = new Date(new Date(from).getTime() + DAY_MS);
  const expired = !d.endedAt && deadline.getTime() <= Date.now();
  const endReason: StudySession['endReason'] =
    d.endReason ?? (expired ? (startedAt ? 'timeout' : 'cancelled') : null);

  let status: StudySession['status'];
  if (endReason === 'cancelled') status = 'cancelled';
  else if (d.endedAt || expired) status = 'closed';
  else if (!startedAt) status = 'proposed';
  else if (endRequestedAt) status = 'closing';
  else status = 'active';

  return {
    id,
    matchId: d.matchId,
    status,
    proposedByMe: d.proposedBy === me,
    proposedAt,
    startedAt,
    endRequestedBy: d.endRequestedBy ? (d.endRequestedBy === me ? 'me' : 'other') : null,
    closesAt: deadline.toISOString(),
    endedAt: toIso(d.endedAt) ?? (expired ? deadline.toISOString() : null),
    endReason,
    reviewedByMe: Array.isArray(d.reviewers) && d.reviewers.includes(me),
  };
}

/** Reseña de userReviews. */
export interface ReviewResult {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  reviewer: { id: string; name: string; avatarUrl: string | null; role: Role };
}

export function toReview(r: ReviewResult): Review {
  return {
    id: r.id,
    rating: r.rating,
    comment: orUndef(r.comment),
    createdAt: r.createdAt,
    reviewer: publicUser(r.reviewer.id, r.reviewer.name, r.reviewer.avatarUrl, r.reviewer.role),
  };
}
