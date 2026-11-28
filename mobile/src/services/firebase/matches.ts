// Flujo de match (Cloud Function swipe sobre swipes/):
//   alumno like -> pendiente; profe like -> match (crea matches/{a}_{b}); profe pass -> rechazo.
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';

import type { Match, Role } from '@/types/models';
import type { MatchService } from '../types';
import { getCachedProfile } from './auth';
import { auth, call, db, requireUserId } from './client';
import { publicUser, toMatch } from './mappers';

function me(role: Role) {
  const id = requireUserId();
  const p = getCachedProfile();
  return publicUser(id, p?.name ?? '', p?.avatarUrl, p?.role ?? role);
}

async function swipe(targetId: string, action: 'like' | 'pass') {
  const res = await call<{ matched: boolean; matchId: string | null }>('swipe', {
    targetId,
    action,
  });
  return res.matched ? res.matchId : null;
}

interface IncomingRow {
  studentId: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  rating: number;
  reviewCount: number;
  createdAt: string;
}

interface PendingRow {
  teacherId: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

export const firebaseMatchService: MatchService = {
  async like(teacherId) {
    await swipe(teacherId, 'like');
  },

  async pass(teacherId) {
    await swipe(teacherId, 'pass');
  },

  async listIncoming() {
    const teacher = me('teacher');
    const { requests } = await call<{ requests: IncomingRow[] }>('incomingRequests');
    return requests.map((r): Match => ({
      id: `request-${r.studentId}`,
      status: 'pending',
      createdAt: r.createdAt,
      student: {
        ...publicUser(r.studentId, r.name, r.avatarUrl, 'student'),
        bio: r.bio,
        rating: r.rating,
        reviewCount: r.reviewCount,
      },
      teacher,
    }));
  },

  async listOutgoingPending() {
    const student = me('student');
    const { requests } = await call<{ requests: PendingRow[] }>('myPendingRequests');
    return requests.map((r): Match => ({
      id: `request-${r.teacherId}`,
      status: 'pending',
      createdAt: r.createdAt,
      student,
      teacher: publicUser(r.teacherId, r.name, r.avatarUrl, 'teacher'),
    }));
  },

  async respond(studentId, accept) {
    return { matchId: await swipe(studentId, accept ? 'like' : 'pass') };
  },

  async getById(matchId) {
    try {
      const snap = await getDoc(doc(db(), 'matches', matchId));
      if (snap.exists()) return toMatch(snap.id, snap.data());
    } catch {
      // Las reglas niegan el acceso si no participa o hay un bloqueo: para el usuario es lo mismo.
    }
    throw new Error('Conversación no encontrada');
  },

  onNewMatch(callback) {
    const uid = auth().currentUser?.uid;
    if (!uid) return () => {};
    // Las reglas exigen filtrar por participante y sin bloqueo.
    const q = query(
      collection(db(), 'matches'),
      where('participants', 'array-contains', uid),
      where('blocked', '==', false),
    );
    let initial = true;
    return onSnapshot(
      q,
      (snap) => {
        // La primera respuesta trae los matches que ya existían: no son nuevos.
        if (initial) {
          initial = false;
          return;
        }
        if (snap.docChanges().some((c) => c.type === 'added')) callback();
      },
      () => {},
    );
  },
};
