import { readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { Prisma } from './generated/prisma/client';
import { PrismaService } from './prisma.service';
import { Family, Perfume, searchText } from '../shared/perfume';
import { localize } from './notes';
import { catalog } from './catalog';
import { productImage } from './photos';

interface Remote {
  id: string; house: string; name: string; year?: number;
  gender: 'men' | 'women' | 'unisex'; concentration?: string;
  family: string; accords: string[]; key_notes: string[];
  pyramid: Perfume['notes']; links: { type: string; url: string }[];
}

// Un mismo perfume puede tener varias concentraciones. Solo se enlazan ediciones comprobadas.
const aliases: Record<string,string> = {
  'dior-sauvage-edt':'sauvage', 'ysl-libre':'libre', 'creed-aventus-edp':'aventus',
  'maison-francis-kurkdjian-baccarat-rouge-540-edp':'baccarat',
  'lancome-la-vie-est-belle':'vie', 'hermes-terre-d-hermes':'terre',
  'parfums-de-marly-delina-edp':'delina', 'tom-ford-private-blend-tobacco-vanille-edp':'tobacco',
  'armani-acqua-di-gio':'acqua', 'le-labo-santal-33-edp':'santal', 'dior-jadore':'jadore',
  'dolce-gabbana-light-blue':'light', 'ysl-black-opium':'opium',
  'jo-malone-wood-sage-and-sea-salt':'sage', 'guerlain-shalimar':'shalimar'
};
const concentrations: Record<string,string> = {EDT:'Eau de Toilette',EDP:'Eau de Parfum',EDC:'Eau de Cologne'};
const genders = { men:'Hombre',women:'Mujer',unisex:'Unisex' };
const families: [RegExp,Family][] = [
  [/floral|rose|jasmine|lavender|violet|iris|tuberose/, 'Floral'],
  [/wood|oud|vetiver|cedar|patchouli/, 'Amaderado'],
  [/citrus|lemon|orange|bergamot/, 'Cítrico'],
  [/amber|oriental|resinous|incense|balsamic/, 'Oriental'],
  [/fresh|aquatic|marine|green|clean|aromatic/, 'Fresco'],
  [/gourmand|vanilla|chocolate|coffee|caramel|honey/, 'Gourmand']
];
const local = new Map(catalog.map((p,i) => [p.id, {p,i}]));

function adapt(r: Remote): Perfume {
  const featured = local.get(aliases[r.id])?.p;
  const { top,heart,base } = r.pyramid;
  const notes = { top:localize(top),heart:localize(heart),base:localize(base) };
  const labels = families.filter(([pattern]) => pattern.test([r.family,...r.accords].join(' ').toLowerCase()))
    .map(([,label]) => label);
  const keys = localize(r.key_notes);
  const source = new URL(r.links.find(l => l.type === 'try')?.url ?? 'https://10ml.com/perfume-api');
  if (source.origin !== 'https://10ml.com') throw new Error('URL de origen inesperada');
  return {
    id: featured?.id ?? '10ml-' + r.id, externalId:r.id,
    name:featured?.name ?? r.name, brand:r.house, year:r.year ?? featured?.year ?? null,
    gender:genders[r.gender], type:concentrations[r.concentration ?? ''] ?? r.concentration ?? featured?.type ?? '',
    families:featured?.families ?? labels.slice(0,3),
    notes, source:source.href, image:productImage(r.id),
    description:featured?.description ?? (keys.length ? 'Notas principales · ' + keys.join(', ') : '')
  };
}

async function load() {
  const path = '.cache/10ml/catalog.json';
  try { await access(path); } catch {
    execFileSync(process.execPath,['scripts/download.mjs'],{stdio:'inherit'});
  }
  const { results, total } = JSON.parse(await readFile(path,'utf8')) as { results:Remote[]; total:number };
  if (!Array.isArray(results) || !total || results.length !== total || new Set(results.map(r=>r.id)).size !== total) {
    throw new Error('La descarga está incompleta o contiene identificadores repetidos.');
  }
  for (const r of results) {
    if (!r.name || !r.house || !/^[a-z0-9-]+$/.test(r.id) || !genders[r.gender] ||
      ![r.pyramid?.top,r.pyramid?.heart,r.pyramid?.base,r.key_notes,r.accords].every(a =>
        Array.isArray(a) && a.every(n => typeof n === 'string' && n.trim()))) {
      throw new Error('Registro no válido: ' + r.id);
    }
  }
  return results;
}

const db = new PrismaService();
async function seed() {
  const records = await load();
  const brands = new Map<string,string>();
  function row(p: Perfume, position: number, original?:Remote) {
    const { brand, externalId, image, ...fields } = p;
    const brandId = createHash('sha256').update(brand).digest('hex');
    brands.set(brandId,brand);
    return {
      ...fields, brandId, externalId: externalId ?? null, image: image ?? null,
      position, searchText: searchText(p), original: original ? original as unknown as Prisma.InputJsonObject : null
    };
  }
  const rows = records.map((r,i) => row(adapt(r), local.get(aliases[r.id])?.i ?? i + catalog.length, r));
  const ids = new Set(rows.map(r=>r.id));
  for (const [id,{p,i}] of local) {
    if (!ids.has(id)) rows.push(row({...p,image:productImage(id)},i));
  }
  if (new Set(rows.map(r=>r.id)).size !== rows.length) throw new Error('Conflicto de identificadores locales');
  const missing = rows.filter(p => !p.image).map(p => p.externalId ?? p.id);
  if (missing.length) {
    console.warn('Pendientes de foto en backend/photos.json:', missing.length, missing.slice(0,10));
  }
  await db.$transaction(async tx => {
    await tx.brand.createMany({data:[...brands].map(([id,name])=>({id,name})), skipDuplicates:true});
    const existing = new Map((await tx.perfume.findMany({omit:{importedAt:true}})).map(p=>[p.id,p]));
    let created = 0, updated = 0;
    for (let start=0; start<rows.length; start+=200) {
      const insert: Prisma.PerfumeCreateManyInput[] = [];
      for (const item of rows.slice(start,start+200)) {
        const previous = existing.get(item.id);
        // Una ampliación del catálogo nunca sustituye una foto existente por una ilustración.
        if (!item.image && previous?.image?.startsWith('/api/photos/')) item.image = previous.image;
        const data = {...item, original:item.original ?? Prisma.DbNull};
        if (!previous) insert.push(data);
        else if (!isDeepStrictEqual(previous,item)) {
          await tx.perfume.update({where:{id:item.id},data:{...data,importedAt:new Date()}});
          updated++;
        }
      }
      if (insert.length) created += (await tx.perfume.createMany({data:insert})).count;
    }
    const count = await tx.perfume.count({where:{externalId:{in:records.map(r=>r.id)}}});
    if (count !== records.length) throw new Error('Faltan registros en MySQL');
    return {descargados:records.length, verificados:count, nuevos:created, actualizados:updated,
      perfumes:await tx.perfume.count(), marcas:await tx.brand.count(),
      conFoto:await tx.perfume.count({where:{image:{startsWith:'/api/photos/'}}})};
  },{timeout:180000}).then(result=>console.log(result));
}

seed().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>db.$disconnect());
