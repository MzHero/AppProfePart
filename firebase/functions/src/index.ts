// Cloud Functions de Particuldando. Todas son "callable" (la app las llama con httpsCallable):
// la lógica que en Supabase eran funciones RPC de Postgres.
import { setGlobalOptions } from 'firebase-functions/v2';

// São Paulo: la misma región que Firestore (latencia baja desde Argentina).
setGlobalOptions({ region: 'southamerica-east1', maxInstances: 10 });

export { createProfile, updateMyProfile, setMyAvatar, setMyLocation, deleteMyAccount } from './users';
export { getPublicProfile } from './users';
export { searchTeachers, availableSubjects } from './teachers';
export { swipe, incomingRequests, myPendingRequests, blockUser } from './matches';
export {
  startStudySession,
  acceptStudySession,
  cancelStudySession,
  endStudySession,
} from './sessions';
export { submitReview, userReviews } from './reviews';
