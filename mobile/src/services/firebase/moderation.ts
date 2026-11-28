// Reportes (directo a Firestore: las reglas solo permiten crearlos) y bloqueos (Cloud Function:
// además oculta el chat entre los dos).
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';

import type { ModerationService } from '../types';
import { call, db, requireUserId } from './client';
import { toAppError } from './errors';

export const firebaseModerationService: ModerationService = {
  async report(userId, reason, details) {
    const reporterId = requireUserId();
    try {
      await addDoc(collection(db(), 'reports'), {
        reporterId,
        reportedId: userId,
        reason,
        details: details?.trim().slice(0, 500) || null,
        status: 'open',
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      throw toAppError(e);
    }
  },

  async block(userId) {
    await call('blockUser', { userId });
  },
};
