// Copia a functions/src/shared/ el código que comparten la app y el servidor, para que haya una
// sola fuente de verdad. Hoy: el filtro de insultos de las reseñas (mobile/src/lib/moderation.ts).
// Lo corre `npm run build` antes de compilar; la copia no se sube a git.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const files = [['mobile/src/lib/moderation.ts', 'firebase/functions/src/shared/moderation.ts']];

for (const [from, to] of files) {
  const target = resolve(root, to);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(resolve(root, from), target);
}
