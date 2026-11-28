# firebase/ — backend de Particuldando

Firestore + Cloud Functions + Auth + Storage, en São Paulo (`southamerica-east1`).
La app lo usa cuando `mobile/.env.local` tiene las variables `EXPO_PUBLIC_FIREBASE_*`.

| Archivo | Qué es |
|---|---|
| `firestore.rules` | Qué puede leer/escribir la app directo (perfil propio, chats, mensajes, sesiones, reportes). Todo lo demás, denegado. |
| `firestore.indexes.json` | Índices compuestos de las consultas. |
| `storage.rules` | Fotos de perfil: cada uno escribe solo en `avatars/<uid>/`. |
| `functions/src/` | Cloud Functions (lógica que en Supabase eran funciones RPC). El modelo de datos está documentado en `lib.ts`. |
| `functions/src/seed/` | Datos de prueba (los mismos usuarios demo que `supabase/seed.sql`). |

## Crear el proyecto de desarrollo (una sola vez)

1. En <https://console.firebase.google.com> → **Agregar proyecto** (por ejemplo `particuldando-dev`).
   Google Analytics no hace falta.
2. **Plan Blaze** (Uso y facturación → Modificar plan). Las Cloud Functions lo requieren. Tiene una
   cuota gratis amplia; conviene poner una **alerta de presupuesto** (por ejemplo, USD 5) en
   Google Cloud → Facturación → Presupuestos y alertas.
3. **Firestore Database** → Crear base de datos → edición **Standard**, ubicación
   **`southamerica-east1` (São Paulo)**, modo producción. La ubicación no se puede cambiar después.
4. **Authentication** → Comenzar → **Correo electrónico/contraseña** → Habilitar.
5. **Storage** → Comenzar → misma ubicación.
6. Configuración del proyecto → General → **Tus apps** → agregar app **web** (`</>`). Copiar los
   valores de `firebaseConfig` a `mobile/.env.local` (ver `mobile/.env.example`).

## Desplegar reglas, índices y funciones

Desde `firebase/` (necesita Node 22 o superior):

```bash
npx firebase-tools@15.36.0 login
cp .firebaserc.example .firebaserc      # y poner el ID del proyecto
(cd functions && npm install)
npx firebase-tools@15.36.0 deploy       # reglas + índices + storage + funciones
```

El primer deploy tarda varios minutos (habilita APIs de Google Cloud). Los índices tardan unos
minutos más en construirse: hasta entonces, la lista de chats y las reseñas dan error.

Para desplegar solo una parte: `--only firestore:rules`, `--only firestore:indexes`,
`--only storage`, `--only functions`, `--only functions:searchTeachers`.

## Cargar los datos de prueba

1. Configuración del proyecto → **Cuentas de servicio** → Generar nueva clave privada. Guardar el
   archivo como `firebase/functions/service-account.json` (está en `.gitignore`: **nunca** subirlo
   ni compartirlo, da acceso total al proyecto).
2. Desde `firebase/functions/`:

```bash
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json npm run seed -- --yes
# Para empezar de cero (borra TODOS los datos de la app y las cuentas @particuldando.com):
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json npm run seed -- --yes --reset
```

Usuarios (contraseña `123456`): `alumno@`, `sofia@`, `profe@`, `lucia@`, `esteban@`, `renata@`,
`bautista@particuldando.com`, más 13 profesores alrededor del Obelisco y 13 en Tandil.
Hay que desplegar los índices antes de correr el seed (el promedio de reseñas los usa).

## Login con Google (Android)

El botón "Continuar con Google" aparece solo en Android con un **build propio** de la app (no en
Expo Go: la librería tiene código nativo) y cuando `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` está cargado.
En web (`npx expo start --web`) funciona con la ventana de Google de Firebase.

1. **Huella SHA-1 del build.** Google solo acepta builds firmados con una clave registrada. Desde
   `mobile/` (la primera vez pide crear una cuenta gratis en expo.dev):

   ```bash
   npx eas-cli@27.10.0 login
   npx eas-cli@27.10.0 init                        # vincula la app con EAS (agrega el id a app.json)
   npx eas-cli@27.10.0 credentials -p android      # perfil "preview" -> Keystore -> crear uno nuevo
   ```

   Copiar el **SHA1 Fingerprint** que muestra. La misma clave se usa para los perfiles
   `development` y `preview`.
2. En Firebase: Configuración del proyecto → General → **Agregar app → Android**. Nombre del paquete
   **`com.particuldando.app`** y pegar la huella SHA-1. Registrar (no hace falta bajar
   `google-services.json`).
3. **Authentication → Método de acceso → Agregar proveedor → Google** → Habilitar, elegir el email de
   asistencia → Guardar. Abrir de nuevo Google → **Configuración del SDK web** → copiar el **ID de
   cliente web** a `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` en `mobile/.env.local`.

Si al elegir la cuenta aparece "No se pudo ingresar con Google" y en la consola de Metro
`DEVELOPER_ERROR`, la huella SHA-1 o el ID de cliente web no coinciden con el proyecto.

Cómo funciona: en **Registrarse** la persona elige Alumno/Profesor, acepta los términos y toca
"Registrarte con Google" (nombre y email salen de Google). En el **login**, "Continuar con Google"
entra si ya tiene cuenta; si no, le pide que se registre (así siempre elige su rol).

## Build para probar la app (testers)

Las builds se compilan en la nube con **EAS Build** (no hace falta Android Studio). El plan gratis de
Expo tiene un cupo mensual de builds y a veces cola de espera.

1. **Variables en EAS.** El build no usa `mobile/.env.local` (no se sube). Hay que cargar las mismas
   variables en EAS, una vez. Desde `mobile/`, en bash:

   ```bash
   grep '^EXPO_PUBLIC_FIREBASE\|^EXPO_PUBLIC_GOOGLE' .env.local | while IFS='=' read -r name value; do
     npx eas-cli@27.10.0 env:set --name "$name" --value "$value" \
       --environment development --environment preview --visibility plaintext --non-interactive < /dev/null
   done
   ```

   `env:set` crea o actualiza: se puede volver a correr si cambia algún valor. (También se pueden
   cargar a mano en expo.dev → el proyecto → Environment variables.)
2. **APK para testers:**

   ```bash
   npx eas-cli@27.10.0 build -p android --profile preview
   ```

   Al terminar da un link y un QR. Cualquiera con el link instala el APK (Android pide permitir
   "instalar apps de origen desconocido"). Los testers pueden entrar con Google o con los usuarios
   demo. Cada cambio en el código necesita un build nuevo.
3. **Build de desarrollo (para vos):** igual que Expo Go pero con el login de Google. Se instala una
   vez y después se usa con el servidor de desarrollo, con recarga en caliente:

   ```bash
   npx eas-cli@27.10.0 build -p android --profile development   # una vez (o si cambian librerías nativas)
   npx expo start                                               # y abrir la app instalada
   ```

   Hay que volver a compilarla solo si se agrega una librería con código nativo o cambia `app.json`.

## Cambios

- **Funciones:** editar `functions/src/`, `npm run build` (en `functions/`) y desplegar.
- **Filtro de insultos:** la lista vive solo en `mobile/src/lib/moderation.ts`. `npm run build`
  la copia a `functions/src/shared/` y el deploy la sube. Después de cambiarla, volver a desplegar
  las funciones.
- **Reglas o índices:** editar el archivo y `deploy --only firestore`.
- Firestore no tiene migraciones: si cambia la forma de un documento, las funciones y la app
  tienen que tolerar los documentos viejos (o escribir un script que los actualice).
