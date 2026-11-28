// Sesiones de estudio de un match. Iniciar y terminar es de a dos:
//   1. uno la propone y el otro la acepta (empieza) o dice "ahora no" (se cancela);
//   2. uno la termina y el otro confirma (se cierra);
//   3. sin respuesta, a las 24 h del último paso la propuesta se cancela y la sesión empezada se
//      cierra sola ('timeout'). El cierre por tiempo lo calcula la app al leer; estas funciones lo
//      guardan ("materializan") antes de escribir. Sin cron.
// Una sola sesión abierta por match (matches/{id}.openSessionId).
import { onCall } from 'firebase-functions/v2/https';
import type { DocumentReference, Transaction } from 'firebase-admin/firestore';

import {
  db,
  fail,
  isBlockedPair,
  requireAuth,
  str,
  Timestamp,
  type MatchDoc,
  type StudySessionDoc,
} from './lib';

const DAY_MS = 24 * 60 * 60 * 1000;

export function deadline(s: StudySessionDoc): Timestamp {
  const from = s.endRequestedAt ?? s.startedAt ?? s.proposedAt;
  return Timestamp.fromMillis(from.toMillis() + DAY_MS);
}

/** Si venció, la cierra (en memoria y en la transacción). Devuelve la sesión al día. */
function materialize(
  tx: Transaction,
  ref: DocumentReference,
  s: StudySessionDoc,
  matchRef: DocumentReference,
  match: MatchDoc,
): StudySessionDoc {
  if (s.endedAt || deadline(s).toMillis() > Date.now()) return s;
  const closed: StudySessionDoc = {
    ...s,
    endedAt: deadline(s),
    endReason: s.startedAt ? 'timeout' : 'cancelled',
  };
  tx.update(ref, { endedAt: closed.endedAt, endReason: closed.endReason });
  if (match.openSessionId === ref.id) tx.update(matchRef, { openSessionId: null });
  return closed;
}

/** Lee la sesión y su match dentro de la transacción y verifica que el usuario participe. */
async function loadSession(tx: Transaction, me: string, sessionId: string) {
  const ref = db.collection('studySessions').doc(sessionId);
  const snap = await tx.get(ref);
  if (!snap.exists) fail('No encontramos esta sesión', 'not-found');
  const raw = snap.data() as StudySessionDoc;
  if (!raw.participants.includes(me)) fail('No encontramos esta sesión', 'not-found');
  const matchRef = db.collection('matches').doc(raw.matchId);
  const matchSnap = await tx.get(matchRef);
  if (!matchSnap.exists) fail('No encontramos esta conversación', 'not-found');
  const match = matchSnap.data() as MatchDoc;
  return { ref, matchRef, match, session: materialize(tx, ref, raw, matchRef, match) };
}

/** Propone iniciar una sesión: el otro la tiene que aceptar. */
export const startStudySession = onCall(async (req) => {
  const me = requireAuth(req);
  const matchId = str(req.data?.matchId, 'matchId');
  const matchRef = db.collection('matches').doc(matchId);

  const id = await db.runTransaction(async (tx) => {
    const matchSnap = await tx.get(matchRef);
    const match = matchSnap.exists ? (matchSnap.data() as MatchDoc) : null;
    if (!match || !match.participants.includes(me) || match.blocked) {
      fail('No encontramos esta conversación', 'not-found');
    }
    const other = match.participants.find((p) => p !== me)!;
    if (await isBlockedPair(me, other)) fail('No encontramos esta conversación', 'not-found');

    if (match.openSessionId) {
      const openRef = db.collection('studySessions').doc(match.openSessionId);
      const openSnap = await tx.get(openRef);
      if (openSnap.exists) {
        const open = materialize(tx, openRef, openSnap.data() as StudySessionDoc, matchRef, match);
        if (!open.endedAt) fail('Ya hay una sesión de estudio propuesta o en curso');
      }
    }

    const ref = db.collection('studySessions').doc();
    const session: StudySessionDoc = {
      matchId,
      participants: match.participants,
      proposedBy: me,
      proposedAt: Timestamp.now(),
      startedAt: null,
      endRequestedBy: null,
      endRequestedAt: null,
      endedAt: null,
      endReason: null,
      reviewers: [],
    };
    tx.set(ref, session);
    tx.update(matchRef, { openSessionId: ref.id });
    return ref.id;
  });
  return { sessionId: id };
});

/** El otro acepta la propuesta: la sesión empieza. */
export const acceptStudySession = onCall(async (req) => {
  const me = requireAuth(req);
  const sessionId = str(req.data?.sessionId, 'sessionId');
  await db.runTransaction(async (tx) => {
    const { ref, session } = await loadSession(tx, me, sessionId);
    if (session.endedAt) fail('Esta propuesta ya no está vigente');
    if (session.startedAt) return; // ya había empezado
    if (session.proposedBy === me) fail('La otra persona tiene que aceptar la sesión');
    tx.update(ref, { startedAt: Timestamp.now() });
  });
  return { ok: true };
});

/** Cancela una propuesta que todavía no empezó (quien la propuso, o el otro con "ahora no"). */
export const cancelStudySession = onCall(async (req) => {
  const me = requireAuth(req);
  const sessionId = str(req.data?.sessionId, 'sessionId');
  await db.runTransaction(async (tx) => {
    const { ref, matchRef, match, session } = await loadSession(tx, me, sessionId);
    if (session.endedAt) return;
    if (session.startedAt) fail('La sesión ya empezó: para cerrarla, terminala');
    tx.update(ref, { endedAt: Timestamp.now(), endReason: 'cancelled' });
    if (match.openSessionId === ref.id) tx.update(matchRef, { openSessionId: null });
  });
  return { ok: true };
});

/**
 * Termina la sesión: la primera vez queda esperando al otro; cuando el otro también la termina,
 * se cierra. Devuelve { closed: true } si quedó cerrada.
 */
export const endStudySession = onCall(async (req) => {
  const me = requireAuth(req);
  const sessionId = str(req.data?.sessionId, 'sessionId');
  const closed = await db.runTransaction(async (tx) => {
    const { ref, matchRef, match, session } = await loadSession(tx, me, sessionId);
    if (session.endedAt) return session.endReason !== 'cancelled';
    if (!session.startedAt) fail('La sesión todavía no empezó');
    if (!session.endRequestedBy) {
      tx.update(ref, { endRequestedBy: me, endRequestedAt: Timestamp.now() });
      return false;
    }
    if (session.endRequestedBy === me) return false; // ya la había terminado: espera al otro
    tx.update(ref, { endedAt: Timestamp.now(), endReason: 'both' });
    if (match.openSessionId === ref.id) tx.update(matchRef, { openSessionId: null });
    return true;
  });
  return { closed };
});
