# CLAUDE.md — Particuldando

App móvil (Android + iOS) que conecta **alumnos** con **profesores particulares**, con mecánica tipo Tinder:
el alumno da like a un profesor → el profesor acepta o rechaza → si acepta se habilita el chat.
El pago de las clases se acuerda entre las partes **fuera de la app** (la app no cobra ni intermedia).

Idioma de la UI y del código de dominio: **español (rioplatense, voseo: "Ingresá", "Buscá")**.

## Estado actual

**Fase: migrando el backend de Supabase a Firebase** (decisión del 28/11/2026, para poder sumar login con
Google). El backend de Firebase (`firebase/`) y su implementación en la app (`services/firebase/`) están
escritos y compilan, pero **todavía no se probaron contra un proyecto real**: falta crear el proyecto de
desarrollo, desplegar y probar cada flujo (ver `firebase/README.md`). Supabase se mantiene hasta que
Firebase funcione; después se borran `supabase/` y `services/supabase/`.
**Login con Google** (solo Android por ahora): implementado con `@react-native-google-signin/google-signin`;
necesita un build propio (EAS), no anda en Expo Go. Ese proyecto de Firebase es la base **de prueba**
que van a usar los testers (APK del perfil `preview` de EAS).
El backend se elige por variables de entorno: Firebase si están las `EXPO_PUBLIC_FIREBASE_*`, si no
Supabase si están las `EXPO_PUBLIC_SUPABASE_*`, y si no hay ninguna, datos mock en memoria.

| Carpeta | Qué es |
|---|---|
| `mobile/` | **App real.** Expo SDK 58 + Expo Router + TypeScript + NativeWind. Todo el desarrollo nuevo va acá. |
| `firebase/` | **Backend actual.** `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `functions/` (Cloud Functions en TypeScript + seed). Instrucciones en `firebase/README.md`. |
| `supabase/` | Backend anterior (se borra al terminar la migración). `migrations/` (esquema, RLS, funciones RPC), `seed.sql`, `config.toml`. |
| `database/` | `schema.sql` original (PR #1). Solo referencia: la fuente de verdad son las migraciones. |
| `client/` | Prototipo web viejo (Vite + React, `App.jsx`). **Solo referencia visual**, no se desarrolla más. |
| `Images/` | Capturas de referencia de cada pantalla. |

Pantallas de referencia → archivo que la implementa:

- `Images/log.png` → `mobile/src/app/(auth)/login.tsx`
- `Images/pantalla_por_ubi.png` → `mobile/src/app/(tabs)/nearby.tsx`
- `Images/Pantalla_swipe.png` → `mobile/src/app/(tabs)/swipe.tsx` + `src/components/TeacherSwipeCard.tsx`
- `Images/PantallaChat.png` → `mobile/src/app/(tabs)/chats.tsx`

## Comandos (siempre desde `mobile/`)

```bash
cd mobile
npx expo start            # dev server (a = Android, i = iOS, w = web)
npm run typecheck         # tsc --noEmit
npm run lint              # expo lint (ESLint 9, eslint-config-expo)
npm run format            # prettier + prettier-plugin-tailwindcss (ordena clases)
npm run theme             # regenera src/global.css desde src/theme/palette.ts
npm run db:types          # regenera services/supabase/database.types.ts (requiere Supabase local)
npx expo install <pkg>    # SIEMPRE para agregar dependencias (versiones compatibles con el SDK)
npx expo export --platform android --platform web   # verifica que el bundle compile
```

Antes de dar una tarea por terminada: `npm run typecheck && npm run lint`.

### Backend Firebase (desde `firebase/`, detalle en `firebase/README.md`)

```bash
npx firebase-tools@15.36.0 login
npx firebase-tools@15.36.0 deploy                  # reglas + índices + storage + funciones
npx firebase-tools@15.36.0 deploy --only functions # solo funciones (también firestore:rules, etc.)
cd functions && npm run build                      # compila (y copia lib/moderation.ts de la app)
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json npm run seed -- --yes [--reset]  # datos demo
```

### Builds con EAS (desde `mobile/`, detalle en `firebase/README.md`)

```bash
npx eas-cli@27.10.0 build -p android --profile preview      # APK para testers (link + QR)
npx eas-cli@27.10.0 build -p android --profile development  # build de desarrollo (con Google) + npx expo start
npx eas-cli@27.10.0 env:set --name X --value Y --environment preview --environment development --visibility plaintext
```

### Backend Supabase local (anterior; desde la raíz del repo, requiere Docker)

```bash
npx supabase@3.1.0 start -x studio,imgproxy,logflare,vector,supavisor,mailpit,edge-runtime
npx supabase@3.1.0 status            # URL y "Publishable key" para mobile/.env.local
npx supabase@3.1.0 db reset          # recrea la base: migraciones + seed.sql
./supabase/scripts/reset-local.sh [lat lng]  # reset + (opcional) mueve los profes del Obelisco a esa ubicación
npx supabase@3.1.0 migration new <nombre>   # nueva migración (no editar las ya aplicadas)
npx supabase@3.1.0 stop
```

Para elegir el backend: copiar `mobile/.env.example` a `mobile/.env.local` y completar las
`EXPO_PUBLIC_FIREBASE_*` (datos de la app web del proyecto) o, para Supabase,
`EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (nunca la secret key). En un teléfono
físico, la URL es la IP de la PC en la red, no `127.0.0.1`. Después de cambiar `.env.local`, reiniciar
`npx expo start --clear`.

Usuarios demo (contraseña `123456`, existen en el mock, en `supabase/seed.sql` y en el seed de Firebase):
- `alumno@particuldando.com` — alumno con un chat aceptado (Martín) y una sesión de estudio ya calificada.
- `sofia@particuldando.com` — alumna con una solicitud pendiente a Martín y reseñas de Lucía y Esteban
  (4,5): Martín las ve antes de aceptarla.
- `profe@particuldando.com` — profesor (Martín Benítez). En el seed también `lucia@` y `esteban@`.

- `renata@` y `bautista@` — alumnos que solo existen para dejar las reseñas de los seeds de profes.

Seeds de profesores (todos con contraseña `123456`):
- `seed.sql` + `seeds/teachers_distances.sql`: 16 profes a 30 m–12 km del Obelisco (-34.6037, -58.3816).
- `seeds/teachers_tandil.sql`: 13 profes en lugares públicos de Tandil (plaza, Campus UNICEN, Lago del
  Fuerte, terminal…). Desde la Plaza Independencia (-37.3217, -59.1332) hay 2 a menos de 200 m.
Simular alguna de esas ubicaciones para ver distancias. Los datos mock viven en memoria y se reinician al recargar la app.

## Arquitectura

```
mobile/src/
├── app/                      # Rutas (Expo Router: cada archivo es una pantalla)
│   ├── _layout.tsx           # Providers + Stack con Stack.Protected (guard por sesión)
│   ├── index.tsx             # "/" → redirige a /login, /nearby (alumno) o /requests (profesor)
│   ├── (auth)/login, register
│   ├── (tabs)/               # nearby · swipe · requests · chats · profile (tabs según rol)
│   ├── teacher/[id].tsx      # perfil completo del profesor (con reseñas)
│   ├── user/[id].tsx         # perfil público de un alumno con sus reseñas (+ aceptar/rechazar)
│   ├── chat/[matchId].tsx    # conversación (gifted-chat)
│   ├── profile/edit.tsx      # edición de perfil (modal)
│   └── legal/[doc].tsx       # terms | privacy
├── components/               # ui.tsx (Button, TextField, Chip, Stars…), tarjetas, ReportBlockSheet,
│                             # brand.tsx (splash con la "P" + logotipo animado del login),
│                             # SwipeDeck.tsx (mazo de swipe propio), MatchCelebration.tsx
│                             # (animación de match), StudentMatchWatcher.tsx, DiscoverIntroModal.tsx,
│                             # StudySessionBar.tsx (sesión de estudio en el chat), ReviewSheet.tsx,
│                             # ReviewList.tsx
├── hooks/queries.ts          # TODOS los hooks de TanStack Query (+ queryKeys)
├── hooks/useCurrentLocation.ts
├── services/                 # Capa de datos
│   ├── index.ts              # elige implementación según las env vars: Firebase > Supabase > mock
│   ├── types.ts              # CONTRATO (interfaces AuthService, TeacherService, MatchService…)
│   ├── firebase/             # implementación actual: client (app, auth, call() a las Cloud
│   │                         # Functions), auth, teachers, matches, chat, sessions, reviews,
│   │                         # moderation, mappers (documento -> modelo), errors (mensajes en español)
│   ├── supabase/             # implementación anterior: client, auth, teachers, matches, chat,
│   │                         # moderation, mappers (fila -> modelo), errors (mensajes en español),
│   │                         # database.types.ts (GENERADO con npm run db:types)
│   └── mock/                 # implementación en memoria (db.ts + un archivo por servicio)
├── providers/SessionProvider.tsx   # sesión (useSession / useCurrentUser)
├── providers/AppThemeProvider.tsx  # tema sistema/claro/oscuro (useAppTheme)
├── lib/                      # schemas.ts (Zod), format.ts, nativewind-interop.ts,
│                             # moderation.ts (filtro de insultos), storage.ts
├── theme/palette.ts          # FUENTE ÚNICA de colores (claro y oscuro)
└── types/models.ts           # modelos de dominio que consume la UI
```

### Reglas de arquitectura (decisiones tomadas, no cambiar sin consultar)

1. **Las pantallas NUNCA llaman a Firebase, Supabase ni `services/mock` directamente.**
   Flujo: pantalla → hook de `hooks/queries.ts` → servicio de `@/services`. Solo `services/firebase/` importa
   `firebase/*` y solo `services/supabase/` importa `@supabase/supabase-js`. Para migrar de backend se
   escribe otra implementación de `services/types.ts`. Si cambiás una firma en `types.ts`, actualizá
   **todas** las implementaciones (firebase, supabase mientras exista, y mock).
2. **La UI depende de `types/models.ts`, no de los tipos de la base.** Los `mappers.ts` de cada backend
   convierten documentos/filas → modelos. Ojo: los tipos generados marcan como no nulas las columnas que devuelven las funciones RPC
   aunque puedan venir `null`; los mappers las tratan como nullable.
3. **Privacidad de ubicación:** el backend nunca devuelve coordenadas, solo `distance_km` redondeada a 50 m.
   La ubicación del profesor se guarda redondeada (~100 m) con `setMyLocation` (Firebase: colección
   `locations/`, que las reglas no dejan leer nunca; Supabase: `teacher_profiles.location`). El alumno envía sus coordenadas solo como parámetro.
4. **Flujo de match (sobre la tabla `swipes`):** alumno `like` al profesor = solicitud pendiente → el profesor
   responde con `like` (acepta: se crea el match/chat) o `pass` (rechaza). Todo pasa por `swipe`
   (Cloud Function en Firebase, RPC en Supabase). Un profesor solo puede responder a alumnos que lo likearon (lo valida `can_swipe`).
5. **Moderación obligatoria:** reportar y bloquear desde el chat y desde el perfil del profesor
   (`ReportBlockSheet`). Un bloqueo oculta al usuario en grilla, swipe y chats (en ambos sentidos).
6. **Sesiones de estudio y reseñas** (`study_sessions`, `reviews`): **iniciar y terminar es de a dos.**
   Desde el chat uno propone la sesión y el otro la acepta ("Empezar") o la rechaza ("Ahora no"): así el
   profesor controla cuándo empieza. Para cerrarla, uno la termina y el otro confirma. Sin respuesta, a
   las **24 h** del último paso la propuesta se cancela y la sesión empezada se cierra sola. Cerrada, cada uno califica al
   otro una vez por sesión (1-5 + comentario opcional). El promedio cuenta la **última** reseña de cada
   persona. El profesor ve las reseñas del alumno antes de aceptar (Solicitudes → perfil) y el alumno las
   del profesor en su perfil. El cierre por tiempo se calcula al leer (`get_study_session`); las funciones
   que escriben lo guardan (`close_expired_study_sessions`). Sin cron.
7. **Filtro de lenguaje en reseñas:** el servidor rechaza comentarios con insultos y la app valida lo mismo
   al escribir (`lib/moderation.ts`). En Firebase la lista está **una sola vez**: `npm run build` de
   `firebase/functions` copia `mobile/src/lib/moderation.ts` a `functions/src/shared/`; después de
   cambiarla hay que volver a desplegar las funciones. (En Supabase está duplicada en la tabla
   `blocked_terms`.) Se buscan palabras
   enteras, tolerando tildes, letras repetidas, signos entre letras y números por letras. Es un filtro de
   palabras: no detecta agresiones sin insultos; para eso está reportar.
8. **Requisitos de tiendas ya contemplados en la UI:** eliminar cuenta (Perfil), Términos y Privacidad
   (`legal/[doc]`, textos en `lib/legal.ts`: faltan completar los datos entre corchetes). Hay login con
   Google: **antes de publicar en el App Store es obligatorio agregar "Iniciar sesión con Apple"**
   (`expo-apple-authentication` + `OAuthProvider('apple.com')` de Firebase; necesita cuenta de Apple
   Developer). Decidido el 28/11/2026: por ahora solo Android, Apple cuando se publique en iPhone.
9. **Login con Google:** en **Registrarse** se elige el rol, se aceptan los términos y "Registrarte con
   Google" crea la cuenta (nombre y email de Google). En el **login**, "Continuar con Google" solo entra si
   ya hay cuenta; si no, borra la cuenta de Auth recién creada y pide registrarse (así siempre se elige el
   rol). Todo en `services/firebase/auth.ts` + `google.ts`; la UI pregunta `googleAvailable`.

### Backend Firebase (actual)

- Modelo de datos documentado en `firebase/functions/src/lib.ts`: `users/{uid}` (perfil; solo lo lee el
  dueño: incluye email y fecha de nacimiento), `locations/{uid}` (ubicación + geohash, nunca legible),
  `swipes/{swiper}_{target}`, `matches/{a}_{b}` (el match ES el chat; nombre y foto de los dos
  desnormalizados, `lastMessage`, `blocked`, `openSessionId`) con la subcolección `messages/`,
  `studySessions/{id}`, `reviews/{sesión}_{autor}`, `blocks/{blocker}_{blocked}`, `reports/{id}`.
  Ids de match y de usuario son strings (en Supabase eran números/uuid).
- **Toda la lógica está en Cloud Functions callable** (`firebase/functions/src/`, región
  `southamerica-east1`), que la app llama con `call()` de `services/firebase/client.ts`. Las reglas de
  Firestore solo permiten, directo: leer el perfil propio, leer chats/mensajes/sesiones propios (en tiempo
  real con `onSnapshot`), enviar mensajes y crear reportes. Todo lo demás, denegado.
- Las funciones lanzan `HttpsError` con mensajes en español (`fail()` en `lib.ts`); `errors.ts` de la app
  los muestra tal cual.
- Búsqueda por distancia: geohash (`geofire-common`) sobre `locations/`, distancia redondeada a 50 m.
- Bloquear (función `blockUser`) marca el match como `blocked: true`: las reglas lo ocultan a los dos.
- Promedio de reseñas: `users/{uid}.ratingAvg/ratingCount`, lo recalcula `submitReview` (última reseña de
  cada persona).
- Al editar nombre o foto, las funciones actualizan los datos desnormalizados en los matches.
- Fotos: Storage `avatars/<uid>/` (la app sube, `setMyAvatar` guarda la URL y borra las viejas).

### Base de datos Supabase (anterior)

- Esquema en `supabase/migrations/` (basado en `database/schema.sql`). **Nunca editar una migración ya
  aplicada**: crear una nueva. Después de cambiar el esquema: `db reset` + `npm run db:types`.
- `public.users.id` = `auth.users.id`. Al registrarse, el trigger `on_auth_user_created` crea `users` (y
  `teacher_profiles` si el rol es teacher) con `options.data = { name, role }` del `signUp`.
- **RLS en todas las tablas** y `anon` sin acceso. Permisos **por columna**: no se puede leer `email` ni
  `birth_date` ajenos (`select('*')` sobre `users` falla: pedir columnas explícitas); el perfil propio
  completo se lee con `get_my_profile()`.
- Lecturas con lógica = funciones RPC (`security definer`, `search_path = ''`): `search_teachers` (grilla,
  swipe y perfil; filtros por distancia, texto y materia), `available_subjects` (desplegable de materias
  de "Cercanos", con cuántos profes hay en el radio), `incoming_requests` (con el puntaje del alumno),
  `my_pending_requests`, `my_conversations`, `get_match`, `get_my_profile`, `get_study_session`,
  `user_reviews`, `get_public_profile`. Escrituras con lógica: `swipe`, `set_my_subjects`,
  `set_my_location`, `delete_my_account`, `start_study_session` (propone), `accept_study_session`,
  `cancel_study_session`, `end_study_session`, `submit_review`.
  El resto (mensajes, bloqueos, reportes, edición de perfil) va directo a las tablas con RLS.
- Bloqueos: `is_blocked_with()` oculta al otro usuario en búsqueda, solicitudes, chats y mensajes, en ambos
  sentidos. Los reportes solo se insertan; se revisan con `service_role` (futuro panel admin).
- Chat: Supabase Realtime sobre `messages` (respeta RLS). Fotos: bucket público `avatars`, cada usuario
  escribe solo en `avatars/<su uuid>/`.

### Navegación y roles

- Auth con `Stack.Protected` en `app/_layout.tsx`. Al cambiar la sesión, el router vuelve a `index.tsx`, que
  redirige según el rol. No agregar redirecciones manuales después de login/logout.
- Las tabs se ocultan por rol con `href: null` en `(tabs)/_layout.tsx`:
  alumno → Cercanos, Descubrir, Chats, Perfil · profesor → Solicitudes, Chats, Perfil.
- `useCurrentUser()` solo en pantallas protegidas (lanza si no hay sesión). En el resto, `useSession()`.

## Convenciones de UI

- **Estilos con NativeWind v4** (`className`, Tailwind v3). Nada de `StyleSheet.create` salvo casos puntuales.
- **Colores y modo oscuro:** la app sigue el tema del sistema por defecto; en Perfil → Apariencia el usuario
  elige Sistema / Claro / Oscuro (se guarda con AsyncStorage). Lo maneja `AppThemeProvider`.
  - Los colores son **tokens semánticos** que cambian solos con el tema. **No usar colores fijos**
    (`bg-white`, `text-gray-…`, hex) ni variantes `dark:`; usar los tokens:
    `bg-background` (fondo de pantalla) · `bg-surface` (tarjetas, headers) · `bg-muted` (rellenos sutiles) ·
    `bg-brand` / `text-brand` (violeta) · `bg-brand-soft` + `text-brand-fg` (tags) · `text-fg` /
    `text-fg-muted` / `text-fg-soft` (texto) · `border-line` / `border-line-brand` · `bg-accent` (botón
    primario, destructivo) / `bg-accent-soft` · `text-success` / `bg-success-soft` · `text-star`.
    Excepción: `text-white` sobre `bg-brand` / `bg-accent`.
  - **Para cambiar un color:** editar `src/theme/palette.ts` (claro y oscuro) y correr `npm run theme`, que
    regenera `src/global.css` (variables CSS `:root` / `.dark:root`). No editar `global.css` a mano.
  - Donde no se puede usar `className` (prop `color` de iconos, opciones de navegación, librerías de
    terceros) usar `const { colors } = useAppTheme()`.
- **Splash e intro del login** (`components/brand.tsx`): el splash nativo es solo color de fondo
  (`splash-icon.png` transparente). Después `<BrandSplash>` muestra la "P" latiendo (mínimo `MIN_SPLASH_MS`)
  y al terminar de cargar le pasa la posta al login: su "P" se ubica en el mismo punto de la pantalla
  (`measureInWindow`) y desde ahí se despliega "Particuldando", sube y aparecen los inputs. Con sesión
  iniciada, la P se desvanece. Respeta "reducir movimiento" del sistema. Si cambiás el tamaño o la fuente de
  la P, mantené `BRAND_TEXT` compartido entre ambas.
- **Reanimated + React Compiler:** usar `shared.get()` / `shared.set()` (no `.value`) y `scheduleOnRN` de
  `react-native-worklets` (no `runOnJS`); el lint del compilador rechaza lo otro.
- **Componentes de terceros + className:** NativeWind no estiliza componentes que no conoce. Registrarlos con
  `cssInterop` en `src/lib/nativewind-interop.ts` (ya está `KeyboardAwareScrollView`). `expo-image` se
  estiliza con `style`, no con `className`.
- **Iconos:** `lucide-react-native`, importados de a uno.
- **Imágenes:** `expo-image`.
- **Formularios:** React Hook Form + Zod (`lib/schemas.ts`) con `Controller` + `TextField`. Mensajes de error
  en español. Los inputs numéricos se validan como string y se convierten al guardar.
- **Datos del servidor:** siempre TanStack Query. Las mutaciones invalidan las `queryKeys` afectadas.
- **Formato:** Prettier (`singleQuote`, `printWidth: 100`, `bracketSameLine`). Correr `npm run format`.
- **Alias de imports:** `@/` → `mobile/src/`.
- Distancias se muestran con `formatDistance(km)` ("50 m" / "1,2 km" / "335 km"). Los filtros de la grilla están en
  `DISTANCE_FILTERS_KM` (`lib/format.ts`).

## Gotchas

- **Login con Google:** el módulo nativo no existe en Expo Go. `services/firebase/google.ts` lo carga con
  `import()` recién al tocar el botón, y en Expo Go el botón no se muestra (`googleAvailable`). No
  importarlo de forma estática en ningún lado: Expo Go crashea al abrir la app. Para probarlo: build de
  desarrollo de EAS. Si falla con `DEVELOPER_ERROR`, la huella SHA-1 de la clave de EAS
  (`eas credentials`) no está en la app Android de Firebase o el `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` es
  otro. No se usa `google-services.json` (alcanza con el webClientId).
- **Builds de EAS:** no leen `mobile/.env.local` (está en `.gitignore`, no se sube). Las variables
  `EXPO_PUBLIC_*` van en EAS (`eas env:set`, entornos `development` y `preview`). Si falta alguna, el build
  arranca con Supabase o con los datos mock sin avisar.
- **Firebase:**
  - `getReactNativePersistence` (sesión guardada en AsyncStorage) existe solo en el build de React
    Native del SDK, que Metro elige solo; los tipos son los del build web. Por eso `client.ts` lo lee con
    un cast. Sin eso la sesión se pierde al cerrar la app. En web se usa la persistencia por defecto.
  - **Las reglas no filtran:** una consulta que podría devolver un documento prohibido falla entera.
    Las consultas de la app repiten los filtros de las reglas (`participants array-contains uid`,
    `blocked == false`). Si agregás una consulta, agregá también su índice en `firestore.indexes.json`.
  - Las Cloud Functions tienen **arranque en frío** (1-3 s la primera llamada después de un rato sin
    uso). Si molesta en la grilla, `minInstances: 1` en `searchTeachers` (tiene costo mensual).
  - En las transacciones del Admin SDK, todas las lecturas van antes que las escrituras. El `BulkWriter`
    no respeta el orden de las escrituras (ver el seed).
  - Agregar un campo a un documento no tiene migración: las funciones y los mappers tienen que tolerar
    documentos viejos sin ese campo.
  - Firebase Auth no pide confirmar el email: `signUp` devuelve `needsEmailConfirmation: false`.

- **Expo cambia mucho entre SDKs:** antes de usar una API de Expo / Expo Router, verificar la doc de SDK 58
  (ver `mobile/AGENTS.md`). No confiar en la memoria.
- `@react-navigation/*` **no** está instalado aparte: usar los re-exports de `expo-router`
  (p. ej. `useHeaderHeight` desde `expo-router/react-navigation`).
- **Swipe:** `components/SwipeDeck.tsx` es propio (Reanimated + Gesture Handler v3 con `usePanGesture`).
  No usar `react-native-deck-swiper`: usa `InteractionManager`, eliminado en React Native 0.88, y crashea
  al desmontarse (por ejemplo al cerrar sesión). Gesture Handler v3: la API nueva son hooks
  (`usePanGesture`, `GestureDetector`); `Gesture.Pan()` quedó como legacy.
- Dentro de una tarjeta arrastrable, las imágenes van con `pointerEvents="none"`: en web, apretar sobre un
  `<img>` inicia el "arrastrar imagen" del navegador y cancela el gesto.
- Un hijo con `position: absolute` (`StyleSheet.absoluteFill`) ignora el padding del padre: envolverlo en
  una `View` interna.
- **Teclado (formularios, hojas y chat):** usar `KeyboardScrollView` (pantallas) o `KeyboardAvoider` +
  `FocusScrollView` (hojas en `Modal`, chat) de `components/KeyboardAware.tsx`. `KeyboardAvoider` deja
  abajo el espacio que tapa el teclado, contando todo en coordenadas de la ventana de la app: en Android
  (Expo Go) la ventana empieza debajo de la barra de estado y el borde del teclado viene en coordenadas
  de pantalla; mezclarlas dejaba la caja de texto tapada el alto de la barra de estado (ver la fórmula en
  `keyboardSpace`). El alto del teclado incluye su barra de sugerencias o herramientas. No usar los `KeyboardAvoidingView` de RN ni de keyboard-controller ni
  `KeyboardAwareScrollView`: en Android calculaban corto y el teclado tapaba lo escrito. En desarrollo
  cada apertura del teclado loguea `[teclado] alto=... bordeTeclado=... contenedor=... -> espacio=...`.
  Gifted-chat trae su propio manejo de teclado: se desactiva (`keyboardAvoidingViewProps={{ enabled:
  false }}`) y el chat va dentro de `KeyboardAvoider`.
- `react-native-gifted-chat` está en **modo mantenimiento** (el desarrollo pasó a
  `@kesha-antonov/react-native-chat`). Todo el acoplamiento está en `app/chat/[matchId].tsx` para poder
  cambiarlo. Se usa con `disableKeyboardProvider` porque hay un `KeyboardProvider` en la raíz, y con su
  manejo de teclado desactivado (lo hace `KeyboardAvoider`, ver arriba).
- `tailwind.config.js` debe tener `darkMode: 'class'`. Con el valor por defecto (`media`), NativeWind en web
  (modo dev) tira "Cannot manually set color scheme, as dark mode is type 'media'". Tras cambiar la config
  de Tailwind o `global.css`, reiniciar con `npx expo start --clear`.
- `app.json` debe tener `userInterfaceStyle: "automatic"`; con `"light"` el sistema siempre reporta claro.
- En nativo, el tema se aplica con `Appearance.setColorScheme` (vía NativeWind); en web NativeWind no
  resuelve "sistema" con `darkMode: 'class'`, por eso `AppThemeProvider` lo resuelve a mano en web.
- **No agregar/quitar clases de sombra (`shadow-*`), `transition-*`, `animate-*` ni de container según el
  estado** (`active ? 'shadow-sm' : ''`). Esas clases definen variables CSS o animaciones; si aparecen
  después del primer render, NativeWind remonta el componente y en desarrollo crashea con "Couldn't find a
  LinkingContext context". Siempre poner una clase del mismo tipo en ambos estados:
  `active ? 'shadow-sm' : 'shadow-none'`.
- NativeWind no garantiza `className` en componentes de Reanimated (`Animated.View/Text`): envolver en un
  `View` con `className` o usar `style` con `useAppTheme().colors`.
- Views que se miden con `measureInWindow` necesitan `collapsable={false}` (Android las aplana si no).
- El export estático (`expo export`) no reproduce todos los errores del dev server en web: verificar también
  con `npx expo start --web`.
- El repo está en un disco montado (`/media/...`): Metro a veces **no detecta cambios** y sirve una versión
  vieja. Si un cambio no aparece, reiniciar con `npx expo start --clear`.
- **Realtime:** el estado `SUBSCRIBED` llega antes de que la suscripción a Postgres esté activa; lo que se
  envíe en ese intervalo se pierde. `chatService.subscribe` avisa con `onReady` (evento `system` "Subscribed to
  PostgreSQL") y `useMessages` recarga en ese momento. No quitar esa recarga.
- Tras `supabase db reset` Realtime tarda unos segundos en volver a estar listo.
- Agregar un parámetro a una función SQL cambia su firma: en la migración hacer `drop function` + `create`
  (con `create or replace` quedan dos versiones y PostgREST no sabe cuál llamar) y volver a dar los `grant`.
- Migración nueva sobre la base local sin borrar datos: `npx supabase@3.1.0 migration up`.
- gifted-chat en web: Enter agrega un salto de línea, no envía (se usa el botón "Enviar", como en el teléfono).
- Supabase en la nube pide **confirmar el email** al registrarse por defecto (en local está desactivado):
  `signUp` devuelve `needsEmailConfirmation` y la pantalla de registro lo avisa.
- No llamar a Supabase dentro del callback de `onAuthStateChange` (se puede trabar): diferir con `setTimeout`.
- **Rendimiento:** el backend responde en 5-15 ms por consulta; la demora en el teléfono viene del cliente.
  `useCurrentLocation` usa primero la última posición conocida (instantánea) y después la del GPS; el perfil
  del profesor usa los datos ya cargados de la grilla/mazo (`placeholderData`); "Cercanos" precarga el mazo
  y "Descubrir" precarga las fotos. Expo Go en modo desarrollo es mucho más lento que la app final: para
  medir velocidad real, `npx expo start --no-dev --minify`.
- **Tablas nuevas:** Supabase les da TODOS los permisos a `anon` y `authenticated` por defecto. En cada
  migración que crea una tabla: `revoke all on public.<tabla> from anon, authenticated;` y después los
  `grant` justos (ver la sección de permisos de `20261113000000_study_sessions_and_reviews.sql`). Lo mismo
  con funciones nuevas: `revoke execute ... from public, anon, authenticated` y `grant` solo a las RPC.
- **Políticas RLS:** no llamar funciones por fila. Usar `columna in (select public.f())`, que Postgres
  evalúa una sola vez por consulta (ver `my_conversation_ids()` en las políticas de `messages`).
- **Después de un `db reset`:** las sesiones del servidor se borran. Cualquier pedido con el token viejo
  responde `PGRST301`-`303`: `toAppError` borra la sesión local (`expireSession`) y la app vuelve al login
  (cerrar sesión a mano también funciona aunque el servidor responda 401/403) y los ids de los matches vuelven a empezar. Las marcas del
  teléfono (aviso de Descubrir visto, matches festejados) no se borran con el reset: en desarrollo, Perfil →
  "Reiniciar avisos y animaciones". Los matches festejados se identifican por id + fecha de creación.
- Matches nuevos: Realtime sobre `matches` (`matchService.onNewMatch`) dispara la animación del alumno. Los
  matches ya festejados se guardan en el dispositivo (`lib/storage.ts`); el aviso de "Descubrir" también.
- `Alert.alert` con botones no funciona en web (react-native-web lo ignora). La app apunta a Android/iOS;
  web es solo para previsualizar.
- Librerías con código nativo fuera de Expo Go → necesitan development build (`npx expo run:android` o
  `eas build --profile development`).
- `ios/` y `android/` se generan (CNG): no crearlos ni editarlos a mano; configurar en `app.json`.

## Stack y roadmap

**En uso ahora:** Expo Router · NativeWind · TanStack Query · React Hook Form + Zod · gifted-chat ·
expo-location · expo-image-picker · lucide-react-native · @react-native-google-signin/google-signin ·
expo-dev-client · EAS Build ·
Firebase JS SDK (`firebase`, sesión en AsyncStorage; Auth, Firestore, Cloud Functions, Storage) ·
Supabase mientras dure la migración.

**Próximas fases (no instalar hasta que haga falta):**
- Terminar la migración a Firebase: crear el proyecto de desarrollo, desplegar, cargar el seed y probar
  todos los flujos; después, proyecto de producción y borrar Supabase.
- Login con Apple (obligatorio antes de publicar en iPhone, porque hay Google) y Google en iPhone
  (`iosUrlScheme` en el plugin + cuenta de Apple Developer).
- Backups programados de Firestore. Verificación de email (Firebase Auth no la exige por defecto).
- Reseñas: falta avisar (push) cuando hay una sesión para confirmar o calificar, y reportar una reseña.
- Push: Expo Notifications.
- Según necesidad: Zustand (si crece el estado global: sesión + ubicación), Sentry, PostHog, Gluestack UI.
- Deploy: EAS Build + EAS Submit, EAS Update para fixes OTA.
- Fase 2 opcional: panel admin en Next.js (Vercel) para moderar reportes.

**Criterios para sumar librerías:** activamente mantenidas, compatibles con el SDK de Expo del proyecto
(`npx expo install`), y solo cuando hacen falta: cada dependencia es mantenimiento futuro.

**Descartados:** Stream Chat / Sendbird (costo y lock-in), Appwrite,
Flutter.

## Pendientes de definir (preguntar antes de asumir)

- Edad mínima / manejo de menores de edad.
- Quién revisa los reportes y en qué plazo.
- Logo y branding definitivos (el nombre ya está decidido: **Particuldando**).
- Monetización futura.
- Radios de distancia definitivos (hoy 50/100/200/500 m, tomados del prototipo).
- Textos legales: completar los datos entre corchetes de `lib/legal.ts` (responsable, CUIT, domicilio, email, registro AAIP, proveedores).

@mobile/AGENTS.md
