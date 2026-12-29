const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../dist/api/backend/app.js');
const { productImage, sources } = require('../dist/api/backend/photos.js');
const {detail} = require('../dist/api/backend/profile.js');
const {existsSync} = require('node:fs');

let app, url;
before(async () => {
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  url = (await app.getUrl()) + '/api/perfumes';
});
after(async () => { await app?.close(); });

test('el catálogo de MySQL incluye todo el volcado y una imagen por perfume', async () => {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const items = await response.json();
  const snapshot = require('../.cache/10ml/catalog.json');
  const originals = new Map(snapshot.results.map(r=>[r.id,r]));
  const notes = new Map();
  const imported = new Set(items.map(p=>p.externalId));
  assert.ok(snapshot.total > 6000);
  assert.equal(snapshot.total,snapshot.results.length);
  for (const p of snapshot.results) assert.ok(imported.has(p.id),p.id);
  assert.equal(new Set(items.map(p => p.id)).size, items.length);
  for (const p of items) {
    assert.match(p.image ?? '',/^\/api\/photos\//,p.id);
    assert.equal(p.image,productImage(p.externalId ?? p.id),p.id);
    assert.ok(sources.has(p.image.slice('/api/photos/'.length)),p.image);
    assert.ok(!('original' in p));
    assert.equal(new URL(p.source).protocol, 'https:');
    for (const key of ['top', 'heart', 'base']) assert.ok(Array.isArray(p.notes[key]));
    assert.ok(Object.values(p.notes).flat().length);
    const {profile} = detail(p,originals.get(p.externalId));
    for (const note of profile.ingredients) {
      assert.match(note.image ?? '',/^\/api\/ingredients\/\d+\.jpg$/,note.name);
      if(notes.has(note.name)) assert.equal(note.image,notes.get(note.name));
      notes.set(note.name,note.image);
      assert.ok(note.intensity===null || (note.intensity>=0 && note.intensity<=100));
    }
    for(const group of [profile.season,profile.time,profile.weather]) {
      assert.equal(group.percentages.reduce((a,b)=>a+b,0),100,p.id);
    }
  }
  for(const src of new Set(notes.values())) assert.ok(existsSync('.cache'+src.slice(4)),src);
});

test('la ficha diferencia intensidad, votos y estimaciones sin exponer el volcado',async()=>{
  const p = await (await fetch(url+'/sauvage')).json();
  assert.ok(!('original' in p));
  assert.ok(p.profile.season.votes>0);
  assert.ok(p.profile.time.votes>0);
  assert.equal(p.profile.weather.votes,0);
  const bergamot = p.profile.ingredients.find(n=>n.name==='Bergamota');
  assert.equal(bergamot.intensity,77);
  const image = await fetch(new URL(bergamot.image,url));
  assert.equal(image.headers.get('content-type'),'image/jpeg');
  const rare = await (await fetch(url+'/10ml-nabeel-aaber-sabeel')).json();
  assert.ok(rare.profile.ingredients.every(n=>n.intensity===null));
  assert.equal(rare.profile.season.votes,0);
});

test('la foto de Aaber Sabeel se sirve desde Nest y conserva su fuente', async () => {
  const perfume = await (await fetch(url + '/10ml-nabeel-aaber-sabeel')).json();
  assert.equal(new URL(perfume.photoSource).protocol,'https:');
  const photo = await fetch(new URL(perfume.image,url),{redirect:'manual'});
  assert.equal(photo.status,200);
  assert.match(photo.headers.get('content-type'),/^image\//);
  assert.ok((await photo.arrayBuffer()).byteLength>1200);
  assert.equal((await fetch(new URL('/api/photos/no-existe.jpg',url))).status,404);
});

test('la búsqueda permite combinar marca y notas sin tildes', async () => {
  const items = await (await fetch(url + '?q=DIOR%20jazmin')).json();
  assert.ok(items.some(p=>p.id === 'jadore'));
  assert.ok(items.some(p=>p.image.startsWith('/api/photos/') && p.externalId));
  assert.deepEqual(await (await fetch(url + '?q=xyzzy')).json(), []);
});

test('paginación estable y validación de los límites', async () => {
  const first = await (await fetch(url+'?limit=2')).json();
  const second = await (await fetch(url+'?limit=1&offset=1')).json();
  assert.equal(first.length,2);
  assert.deepEqual(second,[first[1]]);
  assert.equal((await fetch(url+'?limit=-1')).status,400);
});

test('la ficha responde por id y devuelve 404 para ids inexistentes', async () => {
  assert.equal((await (await fetch(url + '/libre')).json()).brand, 'Yves Saint Laurent');
  assert.equal((await fetch(url + '/no-existe')).status, 404);
});
