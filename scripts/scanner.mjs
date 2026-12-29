import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import photos from '../backend/photos.json' with {type:'json'};

const dir = '.cache/scan/';
await mkdir(dir,{recursive:true});
const mobileNet = 'https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite';
const digest = 'bbbb4c51a55a53905af1daec995ca1aae355046f8839bb8c9f5ce9271394bc40';
const model = dir+'mobilenet.tflite';
let bytes = await readFile(model).catch(()=>null);
if (!bytes) {
  const response = await fetch(mobileNet,{signal:AbortSignal.timeout(90000)});
  if (!response.ok) throw Error('No se pudo obtener MobileNet');
  bytes = Buffer.from(await response.arrayBuffer());
}
if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('Modelo no válido');
await writeFile(model,bytes);
const vision = 'node_modules/@mediapipe/tasks-vision/';
for (const file of [
  vision+'wasm/vision_wasm_internal.js', vision+'wasm/vision_wasm_internal.wasm',
  'node_modules/tesseract.js/dist/worker.min.js',
  'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
]) await copyFile(file,dir+basename(file));
await writeFile(dir+'licenses.txt', (await Promise.all([
  vision+'LICENSE',vision+'NOTICE','node_modules/tesseract.js/LICENSE.md',
  'node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt','node_modules/tesseract.js-core/LICENSE'
].map(async file=>file+'\n'+await readFile(file,'utf8')))).join('\n'));

const files = [...new Set(Object.values(photos).map(v=>typeof v==='number'?v+'.jpg':v.file))].sort();
if (!files.length || files.some(f=>!/^[-a-z0-9]+\.(jpg|webp|png|avif)$/.test(f))) throw Error('Índice de fotos no válido');
const names = files.map(f=>f.split('.')[0]);
const header = Buffer.from(JSON.stringify(names)+'\n');
const index = dir+'embeddings.bin';
const previous = await readFile(index).catch(()=>null);
if (!process.argv.includes('--force') && previous?.length===header.length+files.length*1024 &&
    previous.subarray(0,header.length).equals(header)) {
  console.log('Índice visual disponible para',files.length,'fotos');
  process.exit(0);
}

// La misma implementación WASM y el mismo modelo que en el móvil.
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page = await browser.newPage();
  await page.route('**/*', route=>{
    const url = new URL(route.request().url());
    if (url.origin!=='http://localhost') return route.abort();
    const file = basename(url.pathname);
    if (!file) return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
    if (!['mobilenet.tflite','vision_bundle.mjs','vision_wasm_internal.js','vision_wasm_internal.wasm'].includes(file)) return route.abort();
    return route.fulfill({path:file==='vision_bundle.mjs'?vision+file:dir+file});
  });
  await page.goto('http://localhost/');
  await page.evaluate(async ()=>{
    const {ImageEmbedder,FilesetResolver} = await import('/vision_bundle.mjs');
    const wasm = await FilesetResolver.forVisionTasks('http://localhost');
    window.embedder = await ImageEmbedder.createFromOptions(wasm,{
      baseOptions:{modelAssetPath:'/mobilenet.tflite'},l2Normalize:true
    });
  });
  const parts = [header];
  for (let i=0;i<files.length;i+=40) {
    const images = await Promise.all(files.slice(i,i+40).map(async file=>
      (await sharp('.cache/photos/'+file).autoOrient().flatten({background:'white'})
        .resize(224,224,{fit:'contain',background:'white'}).jpeg({quality:95}).toBuffer()).toString('base64')));
    const block = await page.evaluate(async images=>{
      let output = '';
      for (const data of images) {
        const img = new Image();
        img.src = 'data:image/jpeg;base64,'+data;
        await img.decode();
        const values = window.embedder.embed(img).embeddings[0].floatEmbedding;
        if (values.length!==1024) throw Error('Dimensión inesperada');
        const scale = 127/Math.max(...values.map(Math.abs));
        output += String.fromCharCode(...Uint8Array.from(values,v=>Math.round(v*scale)));
      }
      return btoa(output);
    },images);
    parts.push(Buffer.from(block,'base64'));
    if (i%400===0) console.log(i+images.length,'/',files.length);
  }
  await writeFile(index,Buffer.concat(parts));
  console.log('Referencias visuales generadas:',files.length);
} finally { await browser.close(); }
