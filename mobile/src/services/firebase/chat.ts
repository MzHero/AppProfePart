// Chat: matches/{matchId}/messages en Firestore, en tiempo real con onSnapshot.
// Las reglas solo dejan leer y escribir a los dos participantes, y nada si hay un bloqueo.
import {
  collection,
  doc,
  getDocs,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';

import type { Conversation } from '@/types/models';
import type { ChatService } from '../types';
import { db, requireUserId } from './client';
import { toAppError } from './errors';
import { publicUser, toIso, toMessage } from './mappers';

/** Cuántos mensajes recientes se cargan al abrir un chat. */
const HISTORY_LIMIT = 200;

const messagesCol = (matchId: string) => collection(db(), 'matches', matchId, 'messages');

export const firebaseChatService: ChatService = {
  async listConversations() {
    const uid = requireUserId();
    try {
      const snap = await getDocs(
        query(
          collection(db(), 'matches'),
          where('participants', 'array-contains', uid),
          where('blocked', '==', false),
          orderBy('lastActivityAt', 'desc'),
        ),
      );
      return snap.docs.map((d): Conversation => {
        const m = d.data();
        const iAmStudent = m.studentId === uid;
        const other = iAmStudent
          ? publicUser(m.teacherId, m.teacher?.name ?? '', m.teacher?.avatarUrl, 'teacher')
          : publicUser(m.studentId, m.student?.name ?? '', m.student?.avatarUrl, 'student');
        return {
          matchId: d.id,
          createdAt: toIso(m.createdAt) ?? '',
          other,
          lastMessage: m.lastMessage ? toMessage(m.lastMessage.id, d.id, m.lastMessage) : undefined,
        };
      });
    } catch (e) {
      throw toAppError(e);
    }
  },

  async getMessages(matchId) {
    try {
      const snap = await getDocs(
        query(messagesCol(matchId), orderBy('createdAt', 'desc'), limit(HISTORY_LIMIT)),
      );
      return snap.docs
        .reverse()
        .map((d) => toMessage(d.id, matchId, d.data({ serverTimestamps: 'estimate' })));
    } catch (e) {
      throw toAppError(e);
    }
  },

  async sendMessage(matchId, text) {
    const senderId = requireUserId();
    const msgRef = doc(messagesCol(matchId));
    // Mensaje + "último mensaje" del chat en un solo lote (la lista de chats se actualiza ya).
    const batch = writeBatch(db());
    batch.set(msgRef, { senderId, text, createdAt: serverTimestamp() });
    batch.update(doc(db(), 'matches', matchId), {
      lastMessage: { id: msgRef.id, text, senderId, createdAt: serverTimestamp() },
      lastActivityAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (e) {
      throw toAppError(e, 'No se pudo enviar el mensaje');
    }
    return { id: msgRef.id, matchId, senderId, text, createdAt: new Date().toISOString() };
  },

  subscribe(matchId, onMessage, onReady) {
    const q = query(messagesCol(matchId), orderBy('createdAt', 'asc'), limitToLast(50));
    let initial = true;
    return onSnapshot(
      q,
      (snap) => {
        // La primera respuesta es el estado actual: avisar que ya está escuchando (la UI recarga).
        if (initial) {
          initial = false;
          onReady?.();
          return;
        }
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const d = change.doc;
          onMessage(toMessage(d.id, matchId, d.data({ serverTimestamps: 'estimate' })));
        }
      },
      () => {},
    );
  },
};
