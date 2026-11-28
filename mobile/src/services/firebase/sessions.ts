// Sesiones de estudio: se leen directo de Firestore (en tiempo real) y se escriben solo con las
// Cloud Functions (start/accept/cancel/endStudySession), que validan el flujo de a dos.
import { collection, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';

import type { SessionService } from '../types';
import { auth, call, db, requireUserId } from './client';
import { toAppError } from './errors';
import { toStudySession } from './mappers';

/** Última sesión del match. Las reglas exigen filtrar por participante. */
const latestSession = (matchId: string, uid: string) =>
  query(
    collection(db(), 'studySessions'),
    where('matchId', '==', matchId),
    where('participants', 'array-contains', uid),
    orderBy('proposedAt', 'desc'),
    limit(1),
  );

export const firebaseSessionService: SessionService = {
  async getCurrent(matchId) {
    const uid = requireUserId();
    try {
      const snap = await getDocs(latestSession(matchId, uid));
      const d = snap.docs[0];
      return d ? toStudySession(d.id, d.data(), uid) : null;
    } catch (e) {
      throw toAppError(e);
    }
  },

  async start(matchId) {
    await call('startStudySession', { matchId });
  },

  async accept(sessionId) {
    await call('acceptStudySession', { sessionId });
  },

  async cancel(sessionId) {
    await call('cancelStudySession', { sessionId });
  },

  async end(sessionId) {
    const { closed } = await call<{ closed: boolean }>('endStudySession', { sessionId });
    return closed;
  },

  subscribe(matchId, onChange) {
    const uid = auth().currentUser?.uid;
    if (!uid) return () => {};
    // Cada cambio (incluida la primera respuesta) recarga la sesión.
    return onSnapshot(
      latestSession(matchId, uid),
      () => onChange(),
      () => {},
    );
  },
};
