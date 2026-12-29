import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const base = 'https://mcp.10ml.com/api/v1/perfumes';
const dir = '.cache/10ml';
const snapshot = dir + '/catalog.json';
const partial = dir + '/progress.json';
const headers = { 'User-Agent': 'Sillage/1.0 (local perfume catalog)' };
await mkdir(dir, {recursive:true});

async function request(cursor) {
  const url = new URL(base);
  url.search = new URLSearchParams({limit:'20', format:'detailed', locale:'es'});
  if (cursor) url.searchParams.set('cursor', cursor);
  for (let attempt = 0; attempt < 6; attempt++) {
    let delay = 2000 * 2 ** attempt;
    try {
      const res = await fetch(url, {headers, signal:AbortSignal.timeout(30000)});
      if (res.ok) return await res.json();
      if (res.status !== 429 && res.status < 500) throw new RangeError('HTTP ' + res.status);
      delay = Math.max(delay, Number(res.headers.get('retry-after')) * 1000 || 0);
      console.warn('HTTP', res.status);
    } catch (e) {
      if (e instanceof RangeError || attempt === 5) throw e;
      console.warn(e.cause?.message ?? e.message);
    }
    await sleep(delay);
  }
  throw new Error('No se pudo completar la descarga. Vuelve a ejecutar el comando para reanudar.');
}

async function persist(file, obj) {
  await writeFile(file + '.new', JSON.stringify(obj));
  await rename(file + '.new', file);
}

let state = {cursor:null,total:0,files:[]};
try {
  const previous = JSON.parse(await readFile(partial,'utf8'));
  if (!process.argv.includes('--restart') && previous.cursor && Date.now()-previous.time < 86400000) state = previous;
} catch (e) { if(e.code !== 'ENOENT') throw e; }

const items = new Map();
function merge(page) {
  if (!Array.isArray(page.results) || !page.results.length || !Number.isInteger(page.total) ||
    page.total <= 0 || (state.total && state.total !== page.total)) throw new Error('Respuesta incompleta o catálogo modificado. Reinicia con --restart.');
  state.total = page.total;
  for (const p of page.results) {
    if (!p.id || !p.name || !p.house || items.has(p.id)) throw new Error('Registro incompleto o repetido: ' + p.id);
    items.set(p.id,p);
  }
}
for (const file of state.files) merge(JSON.parse(await readFile(dir+'/'+file,'utf8')));
do {
  const page = await request(state.cursor);
  merge(page);
  const name = 'page-' + state.files.length + '.json';
  await persist(dir+'/'+name,page);
  state.files.push(name);
  state.cursor = page.next_cursor ?? null;
  state.time = Date.now();
  await persist(partial,state);
  if (state.files.length % 20 === 1 || !state.cursor) console.log(items.size, '/', state.total);
  if (state.cursor) await sleep(1000);
} while (state.cursor);
if (items.size !== state.total) throw new Error('El total descargado no coincide con la API');
await persist(snapshot, {source:base, at:new Date().toISOString(), total:state.total, results:[...items.values()]});
console.log('Descarga completa', snapshot);
