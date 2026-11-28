// Reseñas: cada participante califica al otro una vez por sesión cerrada (1-5 + comentario).
// El promedio cuenta la ÚLTIMA reseña de cada persona (varias clases con el mismo profe no
// multiplican su voto) y se guarda en users/{uid}.ratingAvg / ratingCount.
// Los comentarios pasan por el mismo filtro de insultos que usa la app (shared/moderation.ts es
// una copia de mobile/src/lib/moderation.ts que hace `npm run build`).
import { onCall } from 'firebase-functions/v2/https';

import {
  activeUsers,
  db,
  fail,
  FieldValue,
  isBlockedPair,
  requireAuth,
  str,
  Timestamp,
  userRef,
  type ReviewDoc,
  type StudySessionDoc,
} from './lib';
import { hasOffensiveLanguage, OFFENSIVE_LANGUAGE_MESSAGE } from './shared/moderation';
import { deadline } from './sessions';

/** La última reseña de cada persona, de la más nueva a la más vieja. */
async function latestPerReviewer(userId: string): Promise<{ id: string; r: ReviewDoc }[]> {
  const snap = await db
    .collection('reviews')
    .where('revieweeId', '==', userId)
    .orderBy('createdAt', 'desc')
    .limit(500)
    .get();
  const seen = new Set<string>();
  const out: { id: string; r: ReviewDoc }[] = [];
  for (const d of snap.docs) {
    const r = d.data() as ReviewDoc;
    if (seen.has(r.reviewerId)) continue;
    seen.add(r.reviewerId);
    out.push({ id: d.id, r });
  }
  return out;
}

export async function recomputeRating(userId: string) {
  const reviews = await latestPerReviewer(userId);
  const count = reviews.length;
  const avg = count ? reviews.reduce((sum, x) => sum + x.r.rating, 0) / count : 0;
  await userRef(userId)
    .update({ ratingAvg: Math.round(avg * 10) / 10, ratingCount: count })
    .catch(() => {}); // el usuario pudo haber eliminado su cuenta
}

export const submitReview = onCall(async (req) => {
  const me = requireAuth(req);
  const sessionId = str(req.data?.sessionId, 'sessionId');
  const rating = req.data?.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    fail('Elegí de 1 a 5 estrellas', 'invalid-argument');
  }
  const rawComment = typeof req.data?.comment === 'string' ? req.data.comment.trim() : '';
  const comment = rawComment ? rawComment.slice(0, 500) : null;
  if (comment && hasOffensiveLanguage(comment)) {
    fail(OFFENSIVE_LANGUAGE_MESSAGE, 'invalid-argument', { reason: 'offensive_language' });
  }

  const sessionRef = db.collection('studySessions').doc(sessionId);
  const reviewRef = db.collection('reviews').doc(`${sessionId}_${me}`);

  const revieweeId = await db.runTransaction(async (tx) => {
    const [sessionSnap, existing] = await tx.getAll(sessionRef, reviewRef);
    if (!sessionSnap.exists) fail('No encontramos esta sesión', 'not-found');
    const s = sessionSnap.data() as StudySessionDoc;
    if (!s.participants.includes(me)) fail('No encontramos esta sesión', 'not-found');

    // Estado efectivo (puede haberse cerrado sola por tiempo).
    const expired = !s.endedAt && deadline(s).toMillis() <= Date.now();
    const endReason = s.endReason ?? (expired ? (s.startedAt ? 'timeout' : 'cancelled') : null);
    if (!s.endedAt && !expired) fail('Vas a poder calificar cuando termine la sesión de estudio');
    if (endReason === 'cancelled') fail('Esta sesión no llegó a empezar');
    if (existing.exists) fail('Ya calificaste esta sesión', 'already-exists');

    const other = s.participants.find((p) => p !== me)!;
    const review: ReviewDoc = {
      sessionId,
      matchId: s.matchId,
      reviewerId: me,
      revieweeId: other,
      rating,
      comment,
      createdAt: Timestamp.now(),
    };
    tx.set(reviewRef, review);
    tx.update(sessionRef, {
      reviewers: FieldValue.arrayUnion(me),
      ...(expired && { endedAt: deadline(s), endReason }),
    });
    return other;
  });

  await recomputeRating(revieweeId);
  return { ok: true };
});

/** Reseñas que recibió un usuario (la última de cada persona), con quién las escribió. */
export const userReviews = onCall(async (req) => {
  const me = requireAuth(req);
  const userId = str(req.data?.userId, 'userId');
  if (userId !== me && (await isBlockedPair(me, userId))) return { reviews: [] };

  const reviews = await latestPerReviewer(userId);
  const reviewers = await activeUsers(reviews.map((x) => x.r.reviewerId));
  return {
    reviews: reviews
      .filter((x) => reviewers.has(x.r.reviewerId))
      .slice(0, 30)
      .map(({ id, r }) => {
        const u = reviewers.get(r.reviewerId)!;
        return {
          id,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt.toDate().toISOString(),
          reviewer: { id: r.reviewerId, name: u.name, avatarUrl: u.avatarUrl, role: u.role },
        };
      }),
  };
});
