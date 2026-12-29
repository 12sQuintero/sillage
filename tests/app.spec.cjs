const { test, expect } = require('@playwright/test');
const pages = Boolean(process.env.PAGES_URL);
const prefix = pages ? '/sillage' : '';

test.beforeEach(async ({page}) => {
  await page.goto('./');
  await expect(page.locator('article')).toHaveCount(24,{timeout:15000});
});

test('búsqueda, detalle y navegación por nota', async ({page}) => {
  await page.getByLabel('Buscar perfumes').fill('dior jazmin');
  await page.getByRole('button', {name:'Buscar',exact:true}).click();
  await page.getByRole('button',{name:'Vista rápida de J’adore de Dior',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('J’adore');
  await page.getByRole('dialog').getByRole('button',{name:'Jazmín',exact:true}).click();
  await expect(page.locator('article')).toHaveCount(24);
  await expect(page.locator('main')).toContainText('J’adore');
  await page.getByRole('button',{name:'Filtros (1)'}).click();
  await expect(page.getByRole('combobox',{name:'Nota olfativa'})).toHaveValue('Jazmín');
});

test('familia, filtros, ordenación y directorio de marcas', async ({page}) => {
  await page.getByRole('button',{name:'Floral',exact:true}).click();
  await page.getByText('Filtros',{exact:true}).click();
  await page.getByRole('combobox',{name:'Marca'}).selectOption('Chanel');
  await page.getByText('Aplicar filtros').click();
  await expect(page.locator('article')).toHaveCount(2);
  await page.getByLabel('Ordenar por').selectOption('Más recientes');
  await expect(page.locator('article').first()).toContainText('Chance Eau Tendre');
  await page.getByRole('button',{name:'Marcas',exact:true}).click();
  await page.getByLabel('Buscar en la lista').fill('hermes');
  await page.locator('.row').filter({hasText:/^Hermès/}).first().click();
  await expect(page.locator('.summary')).toContainText('Hermès');
  await expect(page.locator('article').first()).toContainText('Terre d’Hermès');
});

async function waitForOfflineReady(page) {
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // El navegador puede activar el worker antes de completar la precarga de Angular.
  const manifest = await (await page.request.get('./ngsw.json')).json();
  await expect.poll(() => page.evaluate(async required => {
    const entries = await Promise.all(required.map(url => caches.match(url)));
    return entries.every(Boolean);
  }, manifest.assetGroups.filter(group => group.installMode === 'prefetch').flatMap(group => group.urls)),
  { timeout: 30000 }).toBe(true);
}

test('sin red conserva la app, las fotos, los favoritos y los apuntes', async ({page,context}) => {
  await page.getByLabel('Favorito: Sauvage',{exact:true}).click();
  await page.locator('.quick').first().click();
  await page.getByLabel('Mis apuntes').fill('Para verano');
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await expect(page.locator('.status')).toBeAttached();
  await page.reload();
  await expect(page.locator('.status')).toBeVisible();
  await expect(page.locator('article')).toHaveCount(24);
  await page.getByLabel('Buscar perfumes').fill('Alexandria II Xerjoff');
  await expect(page.locator('article').first()).toContainText('Alexandria II');
  await expect.poll(() => page.locator('img').evaluateAll(imgs => imgs.every(i=>i.naturalWidth>0))).toBe(true);
  await page.getByLabel('Favoritos',{exact:true}).click();
  await expect(page.locator('article')).toHaveCount(1);
  await page.locator('.quick').click();
  await expect(page.getByLabel('Mis apuntes')).toHaveValue('Para verano');
  await page.getByText('Quitar de favoritos').click();
  await page.getByLabel('Cerrar').click();
  await expect(page.locator('main')).toContainText('Aún no tienes favoritos');
});

test('móvil permite navegar por notas y volver a explorar', async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole('button',{name:'Menú'}).click();
  await page.getByRole('button',{name:'Notas olfativas'}).click();
  await page.getByLabel('Buscar en la lista').fill('cafe');
  await page.locator('.row').filter({hasText:/^Café\s*\d/}).first().click();
  await expect(page.locator('.summary')).toContainText('Café');
  await expect(page.locator('main')).toContainText('Black Opium');
  await page.getByLabel('Sillage, inicio').click();
  await expect(page.locator('article')).toHaveCount(24);
});

test('amplía la lista y muestra la ficha de 10ML con sus notas traducidas',async ({page})=>{
  await page.getByText('Ver más perfumes').click();
  await expect(page.locator('article')).toHaveCount(48);
  await page.getByLabel('Buscar perfumes').fill('Xerjoff Alexandria II');
  await page.locator('.quick').first().click();
  await expect(page.getByRole('dialog')).toContainText('Sándalo');
  await expect(page.getByRole('dialog')).toContainText('10ML Fragrance Index');
  const image = page.locator('.overview img');
  await expect(image).toHaveAttribute('src',prefix + '/api/photos/17786.' + (pages ? 'webp' : 'jpg'));
  await expect.poll(()=>image.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
});

test('una foto fallida se sustituye por una ilustración de la familia',async ({page})=>{
  const card = page.locator('article').first();
  const img = card.locator('img');
  await img.dispatchEvent('error');
  await expect(img).toHaveAttribute('src',/\/img\/family-\d\.webp/);
  await expect(card.getByText('Ilustración')).toBeVisible();
  await expect.poll(()=>img.evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel('Buscar perfumes').fill('Nabeel Aaber Sabeel');
  await expect(card).toContainText('Aaber Sabeel');
  await expect(img).toHaveAttribute('src',new RegExp('^' + prefix + '/api/photos/'));
  await expect.poll(()=>img.evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
  await card.locator('.quick').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Ilustración')).toHaveCount(0);
  await expect(dialog.getByRole('link',{name:'Fuente de la foto'})).toHaveAttribute('href',/^https:\/\//);
  await expect(dialog.locator('img')).toHaveAttribute('src',await img.getAttribute('src'));
  await expect.poll(()=>dialog.locator('img').evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
});

test('la ficha anima la foto en ambos sentidos y devuelve el foco a su tarjeta',async ({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  const card = page.locator('.quick').first();
  const dialog = page.getByRole('dialog');
  // La transición compartida solo se activa si la foto está dentro de la pantalla.
  await page.locator('article').first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await expect(page.locator('.card img').first()).toBeInViewport();
  await page.evaluate(()=>{
    window.motion = [];
    document.addEventListener('animationstart', e=>window.motion.push(e.pseudoElement || e.animationName));
  });
  await card.click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('dialog')).not.toHaveClass(/sharing/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeFocused();
  await expect(page.locator('dialog')).not.toHaveClass(/sharing/);
  const motion = await page.evaluate(()=>window.motion);
  expect(motion).toContain('reveal-title');
  expect(motion.filter(name=>name==='::view-transition-group(perfume)')).toHaveLength(2);
  await page.getByLabel('Favoritos',{exact:true}).click();
  // Angular conserva la cabecera anterior hasta que acaba animate.leave.
  await expect(page.locator('.hero-copy h1')).toHaveText(['Mis favoritos']);
  await expect.poll(()=>page.evaluate(()=>window.motion)).toContain('fade-away');
});

test('con movimiento reducido la navegación y los modales son inmediatos',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('.quick').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('dialog')).not.toHaveClass(/sharing/);
  expect(await page.evaluate(()=>document.getAnimations().length)).toBe(0);
  await page.mouse.click(4,4);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Favoritos',{exact:true}).click();
  await expect(page.locator('.hero-copy h1')).toHaveText(['Mis favoritos']);
  expect(await page.evaluate(()=>document.getAnimations().length)).toBe(0);
});

test('sin View Transitions se puede abrir, cerrar y cambiar de modal',async ({page})=>{
  await page.evaluate(()=>Object.defineProperty(document,'startViewTransition',{value:undefined}));
  await page.locator('.quick').first().click();
  await expect(page.getByRole('dialog')).toContainText('Sauvage');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Marcas',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Marcas');
  await page.getByLabel('Cerrar').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('las tarjetas abren una URL propia y las notas enlazan con el catálogo',async({page})=>{
  await page.getByRole('link',{name:'Ver Sauvage de Dior',exact:true}).click();
  await expect(page).toHaveURL(/\/perfume\/sauvage$/);
  await expect(page.locator('h1')).toHaveText(['Sauvage']);
  await page.reload();
  await expect(page.locator('.chart')).toHaveCount(3);
  await expect(page.locator('.ingredient')).toHaveCount(12);
  await page.getByRole('button',{name:'Salida',exact:true}).click();
  await expect(page.locator('.ingredient')).toHaveCount(2);
  await page.locator('.ingredient').filter({hasText:'Bergamota'}).click();
  await expect(page.locator('.summary')).toContainText('Bergamota');
  await expect(page.locator('article').first()).toContainText('Sauvage');
  await page.goBack();
  await expect(page.locator('h1')).toHaveText(['Sauvage']);
});

test('vista rápida y ficha en móvil mantienen el favorito',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.locator('.quick').first().click();
  await page.getByRole('link',{name:'Ver ficha completa'}).click();
  await expect(page.locator('.identity')).toBeVisible();
  await page.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.getByRole('button',{name:'Vista rápida',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Quitar de favoritos');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
  await page.getByText('Volver al catálogo').click();
  await expect(page.getByLabel('Favorito: Sauvage',{exact:true})).toHaveAttribute('aria-pressed','true');
});

test('una ficha consultada mantiene sus porcentajes e imágenes sin conexión',async({page,context})=>{
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.locator('.card').first().click();
  const photo = page.locator('.ingredient').filter({hasText:'Bergamota'}).locator('img');
  await photo.scrollIntoViewIfNeeded();
  await photo.evaluate(img=>img.decode());
  const src = await photo.getAttribute('src');
  const detail = prefix + '/api/perfumes/sauvage' + (pages ? '.json' : '');
  await expect.poll(()=>page.evaluate(async ([url,record])=>!!(await caches.match(url)) &&
    !!(await caches.match(record)),[src,detail])).toBe(true);
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.measure')).toHaveCount(9);
  await photo.scrollIntoViewIfNeeded();
  await photo.evaluate(img=>img.decode());
  await expect(photo).toHaveAttribute('src',src);
});
