const { test, expect } = require('@playwright/test');
const sharp = require('sharp');

const upload = async (page, buffer) => page.locator('s-scanner input').first()
  .setInputFiles({ name:'prueba.jpg', mimeType:'image/jpeg', buffer });

test.beforeEach(async ({page})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:375,height:812});
  await page.goto('./');
  await page.getByRole('button',{name:'Buscar por foto'}).click({timeout:20000});
});

test('compara la galería en local, reutiliza los modelos sin red y abre la ficha', async ({page,context})=>{
  const unexpected=[];
  context.on('request',req=>{
    if (req.url().startsWith('http') && (req.method()!=='GET'||new URL(req.url()).origin!==new URL(page.url()).origin))
      unexpected.push(req.method()+' '+req.url());
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const image = await sharp('.cache/photos/31861.jpg').resize(700).rotate(4,{background:'#eee'}).jpeg().toBuffer();
  await upload(page,image);
  const result = page.locator('.match').first();
  await expect(result).toContainText('Sauvage',{timeout:90000});
  await expect(page.locator('.result-title')).toContainText('Comparación de frasco y etiqueta');
  await expect(page.locator('.match')).toHaveCount(3);
  expect(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.getByText('Probar otra foto').click();
  await context.setOffline(true);
  await upload(page,image);
  await expect(result).toContainText('Sauvage',{timeout:15000});
  await expect(page.locator('.result-title')).toContainText('Comparación de frasco y etiqueta');
  await context.setOffline(false);
  await result.click();
  await expect(page).toHaveURL(/\/perfume\/sauvage$/);
  await expect(page.locator('.identity h1')).toHaveText('Sauvage');
  expect(unexpected).toEqual([]);
});

test('lee una etiqueta sin frasco y descarta una imagen vacía', async({page})=>{
  await upload(page,Buffer.from('inválida'));
  await expect(page.getByRole('alert')).toContainText('No se pudo leer');
  const label = await sharp(Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="100%" height="100%" fill="white"/>'+
    '<text x="300" y="280" text-anchor="middle" font-family="Arial" font-size="75">SAUVAGE</text>'+
    '<text x="300" y="400" text-anchor="middle" font-family="Arial" font-size="80">DIOR</text></svg>'
  )).jpeg().toBuffer();
  await upload(page,label);
  await expect(page.locator('.match').first()).toContainText('Sauvage',{timeout:90000});
  await page.getByText('Probar otra foto').click();
  await upload(page,await sharp({create:{width:400,height:400,channels:3,background:'white'}}).jpeg().toBuffer());
  await expect(page.locator('.result-title')).toContainText('Sin coincidencias claras',{timeout:15000});
});

test('captura desde una cámara simulada y apaga el vídeo al capturar y al cerrar',async({page})=>{
  await page.evaluate(()=>{
    const canvas = document.createElement('canvas');
    canvas.width=640;canvas.height=480;
    navigator.mediaDevices.getUserMedia = async ()=>{
      const stream=canvas.captureStream(10);
      window.cameraTrack = stream.getVideoTracks()[0];
      canvas.getContext('2d').fillRect(0,0,640,480);
      return stream;
    };
  });
  await page.getByText('Abrir cámara').click();
  await expect(page.getByText('Hacer foto')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.cameraTrack.readyState)).toBe('ended');
  await page.getByRole('button',{name:'Buscar por foto'}).click();
  await page.getByText('Abrir cámara').click();
  await page.getByText('Hacer foto').click();
  await expect.poll(()=>page.evaluate(()=>window.cameraTrack.readyState)).toBe('ended');
  await page.getByLabel('Cerrar').click();
  await expect(page.locator('s-scanner')).toHaveCount(0);
});
