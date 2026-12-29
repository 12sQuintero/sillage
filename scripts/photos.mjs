import { mkdir, readdir, writeFile, rename } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { sources } from '../dist/api/backend/photos.js';

const dir = '.cache/photos/';
await mkdir(dir,{recursive:true});
const cached = new Set(await readdir(dir));
const queue = [...sources].filter(([file])=>!cached.has(file));
const total = queue.length;
const paused = new Set();
let saved=0, failed=0, skipped=0;
async function download() {
  while (queue.length) {
    const [file,url] = queue.shift();
    const host = new URL(url).host;
    if (paused.has(host)) { skipped++; continue; }
    try {
      const result = await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
      if (!result.ok || !/^image\/(jpeg|png|webp|avif)/.test(result.headers.get('content-type') ?? '')) {
        if (result.status===429 || result.status===403) paused.add(host);
        throw Error('Respuesta inválida HTTP ' + result.status);
      }
      const bytes = Buffer.from(await result.arrayBuffer());
      if (bytes.length < 1200 || bytes.length > 8000000) throw Error('Tamaño de imagen inesperado');
      await writeFile(dir+file+'.part',bytes);
      await rename(dir+file+'.part',dir+file);
      if (++saved % 500===0) console.log(saved,'/',total);
    } catch (error) {
      console.warn(file,error.message);
      failed++;
    }
    await sleep(200);
  }
}
await Promise.all([download(),download(),download()]);
console.log({descargadas:saved, fallidas:failed, pendientes:skipped});
if (failed) process.exitCode=1;
