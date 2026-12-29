import { mkdir, readdir, writeFile, rename } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import index from '../backend/ingredients.json' with {type:'json'};

const dir = '.cache/ingredients/';
await mkdir(dir,{recursive:true});
const cached = new Set(await readdir(dir));
const ids = new Set(Object.values(index).map(([id])=>id));
const queue = [...ids].filter(id=>!cached.has(id+'.jpg'));
let saved=0, failed=0, paused=false;
async function download(){
  while (queue.length && !paused) {
    const id=queue.shift();
    if (!Number.isSafeInteger(id) || id<1) throw Error('Identificador de nota inválido');
    try {
      const r=await fetch('https://fimgs.net/mdimg/sastojci/t.'+id+'.jpg',{signal:AbortSignal.timeout(15000),redirect:'error'});
      if (r.status===429 || r.status===403) paused=true;
      if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) throw Error('HTTP '+r.status);
      const bytes=Buffer.from(await r.arrayBuffer());
      if(bytes.length<500 || bytes.length>2000000 || bytes[0]!==255 || bytes[1]!==216) throw Error('Imagen JPEG inválida');
      const path=dir+id+'.jpg';
      await writeFile(path+'.part',bytes);
      await rename(path+'.part',path);
      saved++;
    }catch(error){
      console.warn(id,error.message);
      if(++failed>=15 && failed>saved/5) paused=true;
    }
    await sleep(180);
  }
}
await Promise.all([download(),download(),download()]);
console.log({fotos:ids.size, descargadas:saved, fallidas:failed, pendientes:queue.length});
if (failed) process.exitCode=1;
