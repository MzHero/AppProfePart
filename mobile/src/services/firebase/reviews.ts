// Reseñas y perfil público: todo por Cloud Functions (filtran bloqueos y aplican el filtro de
// insultos en el servidor).
import type { PublicProfile } from '@/types/models';
import type { ReviewService } from '../types';
import { call } from './client';
import { toReview, type ReviewResult } from './mappers';

export const firebaseReviewService: ReviewService = {
  async submit(sessionId, rating, comment) {
    await call('submitReview', { sessionId, rating, comment: comment?.trim() || null });
  },

  async listFor(userId) {
    const { reviews } = await call<{ reviews: ReviewResult[] }>('userReviews', { userId });
    return reviews.map(toReview);
  },

  async getProfile(userId) {
    const p = await call<Omit<PublicProfile, 'avatarUrl'> & { avatarUrl: string | null }>(
      'getPublicProfile',
      { userId },
    );
    return { ...p, avatarUrl: p.avatarUrl ?? undefined };
  },
};
