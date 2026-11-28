// Flujo de match sobre swipes/:
//   alumno like al profe  -> solicitud pendiente
//   profe like al alumno  -> acepta: se crea matches/{a}_{b} (el chat)
//   profe pass            -> rechaza
// Un profesor solo puede responder a alumnos que lo likearon (como can_swipe en Supabase).
import { onCall } from 'firebase-functions/v2/https';

import {
  activeUsers,
  blockedWith,
  db,
  fail,
  pairId,
  requireAuth,
  str,
  Timestamp,
  userData,
  userRef,
  type MatchDoc,
  type SwipeDoc,
} from './lib';

const swipeRef = (swiper: string, target: string) => db.collection('swipes').doc(`${swiper}_${target}`);

export const swipe = onCall(async (req) => {
  const me = requireAuth(req);
  const targetId = str(req.data?.targetId, 'targetId');
  const action = req.data?.action;
  if (action !== 'like' && action !== 'pass') fail('Acción inválida', 'invalid-argument');
  if (targetId === me) fail('No podés hacer esto', 'invalid-argument');

  const matchRef = db.collection('matches').doc(pairId(me, targetId));

  return db.runTransaction(async (tx) => {
    const [meSnap, targetSnap, mine, theirs, b1, b2, match] = await tx.getAll(
      userRef(me),
      userRef(targetId),
      swipeRef(me, targetId),
      swipeRef(targetId, me),
      db.collection('blocks').doc(`${me}_${targetId}`),
      db.collection('blocks').doc(`${targetId}_${me}`),
      matchRef,
    );
    const meUser = userData(meSnap);
    const target = userData(targetSnap);
    if (!meUser || !target || meUser.status !== 'active' || target.status !== 'active' || b1.exists || b2.exists) {
      fail('Este perfil ya no está disponible', 'not-found');
    }
    const theyLikedMe = theirs.exists && (theirs.data() as SwipeDoc).action === 'like';
    const allowed =
      (meUser.role === 'student' && target.role === 'teacher') ||
      (meUser.role === 'teacher' && target.role === 'student' && theyLikedMe);
    if (!allowed) fail('No podés hacer esto', 'permission-denied');

    const now = Timestamp.now();
    tx.set(swipeRef(me, targetId), {
      swiperId: me,
      targetId,
      action,
      createdAt: mine.exists ? (mine.get('createdAt') as Timestamp) : now,
      updatedAt: now,
    } satisfies SwipeDoc);

    if (match.exists) return { matched: true, matchId: match.id };
    if (action === 'like' && theyLikedMe) {
      const student = meUser.role === 'student' ? { id: me, u: meUser } : { id: targetId, u: target };
      const teacher = meUser.role === 'teacher' ? { id: me, u: meUser } : { id: targetId, u: target };
      const doc: MatchDoc = {
        participants: [me, targetId].sort() as [string, string],
        studentId: student.id,
        teacherId: teacher.id,
        student: { name: student.u.name, avatarUrl: student.u.avatarUrl },
        teacher: { name: teacher.u.name, avatarUrl: teacher.u.avatarUrl },
        createdAt: now,
        lastActivityAt: now,
        lastMessage: null,
        blocked: false,
        openSessionId: null,
      };
      tx.set(matchRef, doc);
      return { matched: true, matchId: matchRef.id };
    }
    return { matched: false, matchId: null };
  });
});

interface Request {
  userId: string;
  createdAt: string;
}

/** Likes pendientes: los de `likes` a los que la otra parte todavía no respondió. */
async function pending(me: string, likesField: 'targetId' | 'swiperId'): Promise<Request[]> {
  const otherField = likesField === 'targetId' ? 'swiperId' : 'targetId';
  const respondedField = likesField === 'targetId' ? 'swiperId' : 'targetId';
  const [likes, responses, blocked] = await Promise.all([
    db.collection('swipes').where(likesField, '==', me).where('action', '==', 'like').get(),
    // Respuestas: swipes en el sentido contrario.
    db.collection('swipes').where(respondedField, '==', me).get(),
    blockedWith(me),
  ]);
  const responded = new Set(responses.docs.map((d) => d.get(likesField) as string));
  return likes.docs
    .map((d) => d.data() as SwipeDoc)
    .map((s) => ({ userId: s[otherField], createdAt: s.createdAt }))
    .filter((r) => !responded.has(r.userId) && !blocked.has(r.userId))
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis())
    .map((r) => ({ userId: r.userId, createdAt: r.createdAt.toDate().toISOString() }));
}

/** Profesor: alumnos que lo likearon y todavía no respondió, con su bio y puntaje. */
export const incomingRequests = onCall(async (req) => {
  const me = requireAuth(req);
  const reqs = await pending(me, 'targetId');
  const users = await activeUsers(reqs.map((r) => r.userId));
  return {
    requests: reqs
      .filter((r) => users.get(r.userId)?.role === 'student')
      .map((r) => {
        const u = users.get(r.userId)!;
        return {
          studentId: r.userId,
          name: u.name,
          avatarUrl: u.avatarUrl,
          bio: u.bio ?? '',
          rating: u.ratingAvg ?? 0,
          reviewCount: u.ratingCount ?? 0,
          createdAt: r.createdAt,
        };
      }),
  };
});

/** Alumno: profesores que likeó y todavía no respondieron. */
export const myPendingRequests = onCall(async (req) => {
  const me = requireAuth(req);
  const reqs = await pending(me, 'swiperId');
  const users = await activeUsers(reqs.map((r) => r.userId));
  return {
    requests: reqs
      .filter((r) => users.get(r.userId)?.role === 'teacher')
      .map((r) => {
        const u = users.get(r.userId)!;
        return { teacherId: r.userId, name: u.name, avatarUrl: u.avatarUrl, createdAt: r.createdAt };
      }),
  };
});

/**
 * Bloquear: oculta al otro en búsqueda, solicitudes y chats, en los dos sentidos. El chat entre
 * los dos queda marcado como blocked y las reglas de Firestore dejan de mostrarlo.
 */
export const blockUser = onCall(async (req) => {
  const me = requireAuth(req);
  const userId = str(req.data?.userId, 'userId');
  if (userId === me) fail('No podés bloquearte', 'invalid-argument');
  const matchRef = db.collection('matches').doc(pairId(me, userId));
  await db.runTransaction(async (tx) => {
    const match = await tx.get(matchRef);
    tx.set(db.collection('blocks').doc(`${me}_${userId}`), {
      blockerId: me,
      blockedId: userId,
      createdAt: Timestamp.now(),
    });
    if (match.exists) tx.update(matchRef, { blocked: true });
  });
  return { ok: true };
});
