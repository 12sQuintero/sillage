import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PrismaService } from '../dist/api/backend/prisma.service.js';
import { selection, present } from '../dist/api/backend/public-catalog.js';
import { detail } from '../dist/api/backend/profile.js';

const root = 'dist/pages/browser';
const db = new PrismaService();
const rows = await db.perfume.findMany({
  select: { ...selection, original: true },
  orderBy: [{ position: 'asc' }, { id: 'asc' }]
}).finally(() => db.$disconnect());
if (!rows.length) throw Error('Catálogo vacío. Ejecuta npm run db:setup.');
for (const dir of ['photos', 'ingredients', 'perfumes']) {
  await mkdir(root + '/api/' + dir, { recursive: true });
}

// Publica únicamente los recursos que aparecen en las fichas. Sin originales ni metadatos EXIF.
const files = new Map();
function image(path, group) {
  const prefix = '/api/' + group + '/';
  if (!path?.startsWith(prefix) || !/^[a-z0-9-]+\.(jpg|webp|png|avif)$/.test(path.slice(prefix.length))) {
    throw Error('Falta una imagen del catálogo. Comprueba los índices y ejecuta npm run db:images.');
  }
  const output = path.replace(/\.[^.]+$/, '.webp');
  if (files.has(output) && files.get(output) !== path) throw Error('Imágenes duplicadas: ' + output);
  files.set(output, path);
  return output;
}

const catalog = [];
for (const { original, ...row } of rows) {
  if (!/^[a-z0-9-]+$/.test(row.id)) throw Error('Identificador no válido');
  const perfume = present(row);
  perfume.image = image(perfume.image, 'photos');
  catalog.push(perfume);
  const page = detail(perfume, original);
  for (const note of page.profile.ingredients) {
    if (note.image) note.image = image(note.image, 'ingredients');
  }
  await writeFile(root + '/api/perfumes/' + perfume.id + '.json', JSON.stringify(page));
}
await writeFile(root + '/api/perfumes.json', JSON.stringify(catalog));
console.log(catalog.length, 'fichas y', files.size, 'imágenes únicas');

const queue = files.entries();
async function convert() {
  for (const [output, path] of queue) {
    const size = path.startsWith('/api/photos/') ? 540 : 200;
    await sharp('.cache/' + path.slice('/api/'.length))
      .autoOrient().resize(size, size, { fit:'inside', withoutEnlargement:true })
      .webp({quality:82, effort:3}).toFile(root + output);
  }
}
await Promise.all(Array.from({length:4}, convert));
await writeFile(root + '/.nojekyll', '');
console.log('Sitio preparado en', root);
