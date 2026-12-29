import photos from './photos.json';
import hosts from './photo-hosts.json';

type Photo = number | { file:string; url:string; page?:string };
const index = new Map<string, Photo>(Object.entries(photos));
const origins = new Set(hosts.map(host => 'https://' + host));

function filename(photo: Photo): string {
  return typeof photo === 'number' ? photo + '.jpg' : photo.file;
}

export function productImage(externalId: string): string | undefined {
  const photo = index.get(externalId);
  return photo ? '/api/photos/' + filename(photo) : undefined;
}

export function productPage(id: string): string | undefined {
  const photo = index.get(id);
  return typeof photo === 'object' ? photo.page : undefined;
}

// Solo se permiten las rutas del índice revisado. El cliente no especifica la URL remota.
export const sources = new Map<string,string>();
for (const photo of index.values()) {
  const file = filename(photo);
  const url = typeof photo === 'number' ? 'https://fimgs.net/mdimg/perfume/375x500.' + file : photo.url;
  const target = new URL(url);
  if (!/^[a-z0-9-]+\.(jpg|webp|png|avif)$/.test(file) ||
      !origins.has(target.origin) || target.username || target.password ||
      (typeof photo === 'object' && photo.page && new URL(photo.page).protocol !== 'https:') ||
      (sources.has(file) && sources.get(file) !== url)) {
    throw new Error('Imagen de catálogo no válida: ' + file);
  }
  sources.set(file, url);
}
