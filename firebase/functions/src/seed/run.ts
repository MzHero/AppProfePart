// Carga los datos de prueba en el proyecto de Firebase de DESARROLLO (los mismos que
// supabase/seed.sql + supabase/seeds/*.sql). Contraseña de todos: 123456.
//
//   alumno@particuldando.com   Milton (alumno): match con Martín, un mensaje y una sesión calificada
//   sofia@particuldando.com    Sofía (alumna): solicitud pendiente a Martín y reseñas de Lucía y Esteban
//   profe@particuldando.com    Martín Benítez (profesor). También lucia@ y esteban@
//   renata@ / bautista@        alumnos que dejaron las reseñas de los profesores extra
//   + 13 profesores a 30 m–12 km del Obelisco y 13 en Tandil (extra-teachers.ts)
//
// Uso (desde firebase/functions/):
//   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json npm run seed -- --yes
//   ... npm run seed -- --yes --reset    borra antes TODOS los datos de la app (users, matches,
//                                        swipes, reseñas...) y las cuentas @particuldando.com
// NUNCA correrlo contra el proyecto de producción.
import { adminAuth, db, normalizeKey, pairId, Timestamp, userRef, type MatchDoc, type UserDoc } from '../lib';
import { geohashForLocation } from 'geofire-common';
import { recomputeRating } from '../reviews';
import { newUserDoc } from '../users';
import { EXTRA_REVIEWS, EXTRA_TEACHERS, type SeedTeacher } from './extra-teachers';

const PASSWORD = '123456';
const MILTON = '11111111-1111-1111-1111-111111111111';
const SOFIA = '22222222-2222-2222-2222-222222222222';
const MARTIN = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
const LUCIA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
const ESTEBAN = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3';
const RENATA = 'dddddddd-0000-0000-0000-000000000001';
const BAUTISTA = 'dddddddd-0000-0000-0000-000000000002';

const STUDENTS = [
  { id: MILTON, email: 'alumno@particuldando.com', name: 'Milton', birthDate: '2005-03-14' },
  { id: SOFIA, email: 'sofia@particuldando.com', name: 'Sofía Paz', birthDate: '2006-08-02' },
  { id: RENATA, email: 'renata@particuldando.com', name: 'Renata Ruiz', birthDate: '2004-06-21' },
  { id: BAUTISTA, email: 'bautista@particuldando.com', name: 'Bautista Herrera', birthDate: '2003-11-05' },
];

// Los tres profesores principales, a ~45/95/190 m al norte del Obelisco (-34.6037, -58.3816).
const MAIN_TEACHERS: SeedTeacher[] = [
  {
    id: MARTIN,
    email: 'profe@particuldando.com',
    name: 'Martín Benítez',
    birthDate: '1998-05-20',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600',
    bio: 'Clases prácticas con resolución paso a paso de ejercicios.',
    cv: 'Licenciado en Ciencias Físicas (UBA). 5 años dictando clases particulares y preparación para exámenes de ingreso.',
    hourlyRate: 15,
    subjects: ['Física I', 'Química', 'Matemática'],
    location: [-34.6033, -58.3816],
  },
  {
    id: LUCIA,
    email: 'lucia@particuldando.com',
    name: 'Lucía Fernández',
    birthDate: '1994-01-11',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600',
    bio: 'Hago que las matemáticas difíciles se entiendan en la primera clase.',
    cv: 'Ingeniera Electrónica con posgrado en docencia universitaria.',
    hourlyRate: 20,
    subjects: ['Cálculo', 'Álgebra Lineal'],
    location: [-34.60285, -58.3816],
  },
  {
    id: ESTEBAN,
    email: 'esteban@particuldando.com',
    name: 'Esteban Rojas',
    birthDate: '2001-09-30',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=600',
    bio: 'Enfoque 100% conversacional e intensivo para entrevistas y exámenes.',
    cv: 'Profesor de lengua inglesa certificado por Cambridge.',
    hourlyRate: 18,
    subjects: ['Inglés C1', 'First Certificate'],
    location: [-34.602, -58.3816],
  },
];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => Timestamp.fromMillis(Date.now() - ms);

async function ensureAuthUser(uid: string, email: string, name: string) {
  try {
    await adminAuth.updateUser(uid, { email, password: PASSWORD, displayName: name, emailVerified: true });
  } catch (e) {
    if ((e as { code?: string }).code !== 'auth/user-not-found') throw e;
    await adminAuth.createUser({ uid, email, password: PASSWORD, displayName: name, emailVerified: true });
  }
}

async function reset() {
  console.log('Borrando datos...');
  for (const col of ['users', 'locations', 'swipes', 'matches', 'studySessions', 'reviews', 'blocks', 'reports']) {
    await db.recursiveDelete(db.collection(col));
  }
  let pageToken: string | undefined;
  const toDelete: string[] = [];
  do {
    const page = await adminAuth.listUsers(1000, pageToken);
    page.users.filter((u) => u.email?.endsWith('@particuldando.com')).forEach((u) => toDelete.push(u.uid));
    pageToken = page.pageToken;
  } while (pageToken);
  if (toDelete.length) await adminAuth.deleteUsers(toDelete);
}

async function main() {
  const args = process.argv.slice(2);
  const projectId = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? '(del service account)';
  if (!args.includes('--yes')) {
    console.log(`Esto carga los datos de prueba en el proyecto ${projectId}.`);
    console.log('Para confirmar: npm run seed -- --yes   (agregá --reset para borrar todo antes)');
    process.exit(1);
  }
  if (args.includes('--reset')) await reset();

  const users = new Map<string, UserDoc>();

  // 1) Cuentas y perfiles
  console.log('Usuarios...');
  for (const s of STUDENTS) {
    await ensureAuthUser(s.id, s.email, s.name);
    users.set(s.id, newUserDoc({ email: s.email, name: s.name, role: 'student', birthDate: s.birthDate }));
  }
  const writer = db.bulkWriter();
  for (const t of [...MAIN_TEACHERS, ...EXTRA_TEACHERS]) {
    await ensureAuthUser(t.id, t.email, t.name);
    const doc: UserDoc = {
      ...newUserDoc({ email: t.email, name: t.name, role: 'teacher', birthDate: t.birthDate }),
      avatarUrl: t.avatarUrl,
      bio: t.bio,
      cv: t.cv,
      hourlyRate: t.hourlyRate,
      subjects: t.subjects,
      subjectKeys: t.subjects.map(normalizeKey),
      hasLocation: t.location !== null,
    };
    users.set(t.id, doc);
    if (t.location) {
      const [lat, lng] = t.location;
      writer.set(db.collection('locations').doc(t.id), { lat, lng, geohash: geohashForLocation([lat, lng]) });
    }
  }
  users.forEach((u, id) => writer.set(userRef(id), u));

  // 2) Likes y matches
  console.log('Likes, matches y mensajes...');
  const like = (swiper: string, target: string, when: Timestamp) =>
    writer.set(db.collection('swipes').doc(`${swiper}_${target}`), {
      swiperId: swiper,
      targetId: target,
      action: 'like',
      createdAt: when,
      updatedAt: when,
    });
  const createMatch = (
    student: string,
    teacher: string,
    when: Timestamp,
    lastMessage: MatchDoc['lastMessage'] = null,
  ): string => {
    like(student, teacher, when);
    like(teacher, student, when);
    const id = pairId(student, teacher);
    const s = users.get(student)!;
    const t = users.get(teacher)!;
    const doc: MatchDoc = {
      participants: [student, teacher].sort() as [string, string],
      studentId: student,
      teacherId: teacher,
      student: { name: s.name, avatarUrl: s.avatarUrl },
      teacher: { name: t.name, avatarUrl: t.avatarUrl },
      createdAt: when,
      lastActivityAt: lastMessage?.createdAt ?? when,
      lastMessage,
      blocked: false,
      openSessionId: null,
    };
    writer.set(db.collection('matches').doc(id), doc);
    return id;
  };

  // El BulkWriter no garantiza el orden: el último mensaje va ya en el documento del match.
  const msgRef = db.collection('matches').doc(pairId(MILTON, MARTIN)).collection('messages').doc();
  const msgAt = ago(10 * 60 * 1000);
  const text = 'Hola! ¿Cuándo te viene bien la clase?';
  const miltonMartin = createMatch(MILTON, MARTIN, ago(4 * DAY), {
    id: msgRef.id,
    text,
    senderId: MARTIN,
    createdAt: msgAt,
  });
  writer.set(msgRef, { senderId: MARTIN, text, createdAt: msgAt });
  like(SOFIA, MARTIN, ago(HOUR)); // solicitud pendiente

  // 3) Sesiones ya cerradas por los dos, con reseñas
  console.log('Sesiones y reseñas...');
  const closedSession = (
    matchId: string,
    student: string,
    teacher: string,
    daysAgo: number,
    reviews: { from: string; to: string; rating: number; comment: string | null }[],
  ) => {
    const ref = db.collection('studySessions').doc();
    const start = Date.now() - daysAgo * DAY;
    const endedAt = Timestamp.fromMillis(start + 2 * HOUR + 5 * 60 * 1000);
    writer.set(ref, {
      matchId,
      participants: [student, teacher].sort(),
      proposedBy: teacher,
      proposedAt: Timestamp.fromMillis(start),
      startedAt: Timestamp.fromMillis(start + 5 * 60 * 1000),
      endRequestedBy: teacher,
      endRequestedAt: Timestamp.fromMillis(start + 2 * HOUR),
      endedAt,
      endReason: 'both',
      reviewers: reviews.map((r) => r.from),
    });
    for (const r of reviews) {
      writer.set(db.collection('reviews').doc(`${ref.id}_${r.from}`), {
        sessionId: ref.id,
        matchId,
        reviewerId: r.from,
        revieweeId: r.to,
        rating: r.rating,
        comment: r.comment,
        createdAt: Timestamp.fromMillis(endedAt.toMillis() + HOUR),
      });
    }
  };

  closedSession(miltonMartin, MILTON, MARTIN, 3, [
    { from: MILTON, to: MARTIN, rating: 4, comment: 'Muy claro explicando. A veces va un poco rápido.' },
    { from: MARTIN, to: MILTON, rating: 5, comment: 'Muy buena predisposición, viene con las dudas preparadas.' },
  ]);
  closedSession(createMatch(SOFIA, LUCIA, ago(7 * DAY)), SOFIA, LUCIA, 6, [
    { from: SOFIA, to: LUCIA, rating: 5, comment: 'Excelente, explica con mucha paciencia.' },
    { from: LUCIA, to: SOFIA, rating: 5, comment: 'Muy responsable y puntual.' },
  ]);
  closedSession(createMatch(SOFIA, ESTEBAN, ago(11 * DAY)), SOFIA, ESTEBAN, 10, [
    { from: SOFIA, to: ESTEBAN, rating: 3, comment: null },
    { from: ESTEBAN, to: SOFIA, rating: 4, comment: 'Buena alumna. Llegó un poco tarde a la clase.' },
  ]);
  for (const r of EXTRA_REVIEWS) {
    const matchId = createMatch(r.student, r.teacher, ago(9 * DAY));
    closedSession(matchId, r.student, r.teacher, 8, [
      { from: r.student, to: r.teacher, rating: r.rating, comment: r.comment },
    ]);
  }
  await writer.close();

  // 4) Promedios
  await Promise.all([...users.keys()].map((id) => recomputeRating(id)));
  console.log(`Listo: ${users.size} usuarios. Contraseña de todos: ${PASSWORD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
