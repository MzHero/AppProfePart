// Punto único de acceso a datos. Las pantallas importan desde acá (vía hooks),
// nunca desde Firebase, Supabase ni ./mock directamente.
//
// El backend se elige por las variables de mobile/.env.local (ver .env.example):
//   1. EXPO_PUBLIC_FIREBASE_*            -> Firebase
//   2. EXPO_PUBLIC_SUPABASE_*            -> Supabase (se mantiene hasta terminar la migración)
//   3. ninguna                           -> datos mock en memoria
import { firebaseAuthService } from './firebase/auth';
import { firebaseChatService } from './firebase/chat';
import { isFirebaseConfigured } from './firebase/client';
import { firebaseMatchService } from './firebase/matches';
import { firebaseModerationService } from './firebase/moderation';
import { firebaseReviewService } from './firebase/reviews';
import { firebaseSessionService } from './firebase/sessions';
import { firebaseTeacherService } from './firebase/teachers';
import { mockAuthService } from './mock/auth';
import { mockChatService } from './mock/chat';
import { mockMatchService } from './mock/matches';
import { mockModerationService } from './mock/moderation';
import { mockReviewService } from './mock/reviews';
import { mockSessionService } from './mock/sessions';
import { mockTeacherService } from './mock/teachers';
import { supabaseAuthService } from './supabase/auth';
import { supabaseChatService } from './supabase/chat';
import { isSupabaseConfigured } from './supabase/client';
import { supabaseMatchService } from './supabase/matches';
import { supabaseModerationService } from './supabase/moderation';
import { supabaseReviewService } from './supabase/reviews';
import { supabaseSessionService } from './supabase/sessions';
import { supabaseTeacherService } from './supabase/teachers';
import type {
  AuthService,
  ChatService,
  MatchService,
  ModerationService,
  ReviewService,
  SessionService,
  TeacherService,
} from './types';

export const backend: 'firebase' | 'supabase' | 'mock' = isFirebaseConfigured
  ? 'firebase'
  : isSupabaseConfigured
    ? 'supabase'
    : 'mock';

const pick = <T>(impl: { firebase: T; supabase: T; mock: T }): T => impl[backend];

export const authService: AuthService = pick({
  firebase: firebaseAuthService,
  supabase: supabaseAuthService,
  mock: mockAuthService,
});
export const teacherService: TeacherService = pick({
  firebase: firebaseTeacherService,
  supabase: supabaseTeacherService,
  mock: mockTeacherService,
});
export const matchService: MatchService = pick({
  firebase: firebaseMatchService,
  supabase: supabaseMatchService,
  mock: mockMatchService,
});
export const chatService: ChatService = pick({
  firebase: firebaseChatService,
  supabase: supabaseChatService,
  mock: mockChatService,
});
export const moderationService: ModerationService = pick({
  firebase: firebaseModerationService,
  supabase: supabaseModerationService,
  mock: mockModerationService,
});
export const sessionService: SessionService = pick({
  firebase: firebaseSessionService,
  supabase: supabaseSessionService,
  mock: mockSessionService,
});
export const reviewService: ReviewService = pick({
  firebase: firebaseReviewService,
  supabase: supabaseReviewService,
  mock: mockReviewService,
});

export { REPORT_REASONS } from './types';
export type { NearbyFilters, ProfileUpdate, SignUpInput, SignUpResult } from './types';
