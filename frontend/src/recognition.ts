import { normalize, Perfume } from '../../shared/perfume';
import { asset } from './paths';
import Tesseract from 'tesseract.js';

const root = new URL(asset('/scan/'), document.baseURI).href;
const dimensions = 1024;
const generic = new Set(['eau','de','du','pour','men','man','parfum','parfums','toilette','perfume',
  'homme','femme','women','spray','vaporisateur','paris','france','natural','ml','fl','oz']);

async function readLabel(photo: HTMLCanvasElement, signal: AbortSignal) {
  const {createWorker, PSM} = Tesseract;
  signal.throwIfAborted();
  const worker = await createWorker('eng', 1, {
    workerPath:root+'worker.min.js', workerBlobURL:false,
    corePath:root+'tesseract-core-lstm.wasm.js', langPath:root,
    cacheMethod:'none', errorHandler:()=>{}
  });
  const terminate = () => { void worker.terminate(); };
  signal.addEventListener('abort', terminate, {once:true});
  try {
    signal.throwIfAborted();
    await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
    return (await worker.recognize(photo)).data.text;
  } finally {
    signal.removeEventListener('abort', terminate);
    terminate();
  }
}

// Mismo fondo y proporciones que en scripts/scanner.mjs. Una segunda vista
// centrada da menos peso al fondo cuando el frasco no ocupa toda la foto.
function crop(photo: HTMLCanvasElement, zoom: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 224;
  const ctx = canvas.getContext('2d')!;
  const h = zoom ? photo.height*.86 : photo.height;
  const w = zoom ? Math.min(h*.72,photo.width*.82) : photo.width;
  const scale = 224/Math.max(w,h);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,224,224);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(photo,(photo.width-w)/2,(photo.height-h)/2,w,h,
    (224-w*scale)/2,(224-h*scale)/2,w*scale,h*scale);
  return canvas;
}

function compare(index:ArrayBuffer, vectors:number[][]) {
  const bytes = new Uint8Array(index);
  const end = bytes.indexOf(10);
  const names:string[] = JSON.parse(new TextDecoder().decode(bytes.subarray(0,end)));
  const data = new Int8Array(index,end+1);
  if (!names.length || data.length!==names.length*dimensions) throw Error('Índice incompleto');
  const scores = new Map<string,number>();
  const [whole,center] = vectors;
  for (let i=0;i<names.length;i++) {
    let a=0, b=0, length=0;
    for (let j=0;j<dimensions;j++) {
      const value = data[i*dimensions+j];
      length+=value*value;
      a+=value*whole[j];
      b+=value*center[j];
    }
    if (length) scores.set(names[i], Math.max(a,b*.98)/Math.sqrt(length));
  }
  return scores;
}

async function visual(photo: HTMLCanvasElement, signal:AbortSignal) {
  const [{FilesetResolver,ImageEmbedder},index] = await Promise.all([
    import('@mediapipe/tasks-vision'),
    fetch(root+'embeddings.bin',{signal}).then(response=>{
      if (!response.ok) throw Error('Falta el índice');
      return response.arrayBuffer();
    })
  ]);
  signal.throwIfAborted();
  const wasm = await FilesetResolver.forVisionTasks(root.slice(0,-1));
  const model = await ImageEmbedder.createFromOptions(wasm,{
    baseOptions:{modelAssetPath:root+'mobilenet.tflite'}, l2Normalize:true
  });
  try {
    signal.throwIfAborted();
    const vectors = [false,true].map(zoom=>{
      const values = model.embed(crop(photo,zoom)).embeddings[0].floatEmbedding;
      if (values?.length!==dimensions) throw Error('Vector incorrecto');
      return Array.from(values);
    });
    return compare(index,vectors);
  } finally { model.close(); }
}

export interface Match { perfume:Perfume; score:number; label:boolean; }

export function rank(catalog:Perfume[], scores:Map<string,number>, text:string) {
  const words = new Set(normalize(text).split(' ').filter(w=>w.length>=3 && !generic.has(w)));
  function coverage(value:string) {
    const tokens = normalize(value).split(' ').filter(w=>w.length>=3 && !generic.has(w));
    return tokens.filter(w=>words.has(w)).length/(tokens.length||1);
  }
  const results:Match[] = [];
  for (const perfume of catalog) {
    const name = words.size ? coverage(perfume.name) : 0;
    const brand = words.size ? coverage(perfume.brand) : 0;
    const key = perfume.image?.split('/').pop()?.split('.')[0] ?? '';
    const similarity = Math.max(0, scores.get(key) ?? 0);
    if (similarity<.55 && !name && !brand) continue;
    // La coincidencia de texto refuerza el parecido sin convertirlo en una probabilidad.
    const label = name*.7+brand*.3;
    const score = Math.min(1, similarity + (1-similarity)*label*.86);
    results.push({perfume,score,label:label>0});
  }
  return results.sort((a,b)=>b.score-a.score).slice(0,3);
}

export async function recognize(photo:HTMLCanvasElement,catalog:Perfume[],signal:AbortSignal) {
  const [vision,ocr] = await Promise.allSettled([visual(photo, signal),readLabel(photo,signal)]);
  signal.throwIfAborted();
  if (vision.status==='rejected' && ocr.status==='rejected') throw Error('No se pudo analizar');
  const scores = vision.status==='fulfilled' ? vision.value : new Map<string,number>();
  const text = ocr.status==='fulfilled' ? ocr.value : '';
  return {
    matches:rank(catalog,scores,text),
    mode:vision.status==='rejected' ? 'Solo se pudo leer la etiqueta.' :
      ocr.status==='rejected' ? 'Solo se pudo comparar la imagen.' : ''
  };
}
