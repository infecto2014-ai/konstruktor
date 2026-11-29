// На запущенном автономном редакторе. Playwright нужен только для проверки.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.argv[2] || 'http://127.0.0.1:5180/';
const output = resolve(process.argv[3] || 'output/playwright');
await mkdir(output, {recursive:true});
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin);
  await page.locator('.kz-prodchip').waitFor();
  const result = await page.evaluate(async () => {
    const { products, loadProduct } = await import('./src/products/index.js');
    const { createDoc } = await import('./src/core/store.js');
    const { createShape } = await import('./src/elements/shapes.js');
    const { createText, measureText } = await import('./src/elements/text.js');
    const { createImage } = await import('./src/elements/image.js');
    const { printPNG, thumbnail, mockupPNG } = await import('./src/export/export.js');
    const { renderMug } = await import('./src/editor/mug.js');
    const { blobToDataURL } = await import('./src/core/util.js');
    const { projectToBlob } = await import('./src/core/storage.js');
    const output = [], catalog = [];
    for (const product of products) {
      const p = await loadProduct(product.id);
      const d = createDoc(p);
      const thumb = await thumbnail(d,p,p.sides[0].id);
      if (thumb.length < 100) throw Error('Пустая миниатюра ' + p.id);
      for (const s of p.sides) {
        for (const a of s.areas) {
          const el = {...createShape('rect',a), fill:'#197bd4', side:s.id, area:a.id, rotation:15};
          d.elements.push(el);
          if (p.id === 'tshirt' && a.id === 'chest') {
            el.group = 'test'; el.w = 110; el.h = 50;
            const text = {...createText(a), id:'text-front', text:'Балтика',side:s.id,area:a.id,
              x:a.w/2,y:a.h/2+45,group:'test'};
            text.tbox = await measureText(text); text.w = text.tbox.w; text.h = text.tbox.h;
            d.elements.push(text);
            const c = document.createElement('canvas'); c.width = 240; c.height = 120;
            const ctx = c.getContext('2d'); ctx.fillStyle = '#ed2929'; ctx.fillRect(40,15,160,90);
            d.assets.logo = { src:c.toDataURL(),w:240,h:120,name:'Балтийский знак.png' };
            d.elements.push({...createImage('logo',d.assets.logo,a),side:s.id,area:a.id,group:'test',w:60,h:30});
          }
          const check = await printPNG(d,p,s.id,a.id,24);
          if (check.blob.size < 90) throw Error('Пустой файл ' + p.id + '/' + s.id);
          catalog.push([p.id,s.id,a.id].join('/'));
        }
      }
      if (!['tshirt','mug'].includes(p.id)) continue;
      const s = p.sides[0], a = s.areas[0];
      if (p.id === 'mug') {
        const text = {...createText(a), text:'ЛЕВО 39 →', side:s.id,area:a.id,x:43,y:35};
        text.tbox = await measureText(text); text.w = text.tbox.w; text.h = text.tbox.h;
        d.elements.push(text);
      }
      const photo = p.id === 'mug' ? (await renderMug(d,p)).toDataURL() : await blobToDataURL(await mockupPNG(d,p,s.id,900));
      const print = await printPNG(d,p,s.id,a.id);
      const bmp = await createImageBitmap(print.blob);
      const c = document.createElement('canvas'); c.width = 180; c.height = 180;
      const ctx = c.getContext('2d'); ctx.drawImage(bmp,0,0,180,180); bmp.close();
      const pixels = ctx.getImageData(0,0,180,180).data;
      if (pixels[3] || !pixels.some((n,i)=>i%4===3 && n===255)) throw Error('Проблема с фоном/краской ' + p.id);
      d.backgrounds[s.id+':'+a.id]='#ddeeff';
      const filled = await createImageBitmap((await printPNG(d,p,s.id,a.id,24)).blob);
      ctx.drawImage(filled,0,0,180,180); filled.close();
      if (ctx.getImageData(1,1,1,1).data[3]!==255) throw Error('Потерян фон зоны');
      delete d.backgrounds[s.id+':'+a.id];
      output.push({id:p.id,mm:[a.w,a.h],print:await blobToDataURL(print.blob),photo,project:await projectToBlob(d).text()});
    }
    return {catalog,output};
  });
  assert.equal(new Set(result.catalog.map(s=>s.split('/')[0])).size,10);
  console.log('Проверены зоны:', result.catalog.join(', '));
  for (const item of result.output) {
    const bytes = Buffer.from(item.print.split(',')[1],'base64');
    const dimensions = [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
    assert.deepEqual(dimensions,item.mm.map(n=>Math.round(n/25.4*300)));
    let density = [];
    for (let pos=8;pos<bytes.length;pos+=12+bytes.readUInt32BE(pos)) {
      if (bytes.toString('ascii',pos+4,pos+8)==='pHYs') density.push([bytes.readUInt32BE(pos+8),bytes.readUInt32BE(pos+12),bytes[pos+16]]);
    }
    assert.deepEqual(density,[[11811,11811,1]]);
    await writeFile(join(output,item.id+'-print.png'),bytes);
    await writeFile(join(output,item.id+'-preview.png'),Buffer.from(item.photo.split(',')[1],'base64'));
    await writeFile(join(output,item.id+'.msuv.json'),item.project);
    console.log(item.id,item.mm,dimensions,density[0]);
    const context = await browser.newContext();
    const fresh = await context.newPage();
    await fresh.goto(origin);
    await fresh.locator('input[accept*="application/json"]').setInputFiles(join(output,item.id+'.msuv.json'));
    await fresh.waitForFunction(()=>document.querySelector('.kz-saved')?.textContent==='Сохранено');
    await fresh.reload();
    await fresh.waitForFunction(id=>document.querySelector('.kz')?.dataset.product===id,item.id);
    await fresh.locator('.kz-done').click();
    const file = fresh.waitForEvent('download');
    await fresh.getByRole('button',{name:'Скачать проект'}).click();
    const restored = JSON.parse(await readFile(await (await file).path(),'utf8'));
    const original = JSON.parse(item.project);
    for (const key of ['elements','backgrounds','assets','color','order']) assert.deepEqual(restored[key],original[key]);
    await context.close();
  }
  await page.locator('input[accept*="application/json"]').setInputFiles(fileURLToPath(new URL('./fixtures/sleeve-v1.msuv.json',import.meta.url)));
  await page.waitForFunction(()=>document.querySelector('.kz-saved')?.textContent==='Сохранено');
  await page.locator('.kz-done').click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Скачать проект'}).click();
  const migrated=JSON.parse(await readFile(await (await download).path(),'utf8'));
  assert.equal(migrated.elements[0].side,'left');
  assert.equal(migrated.elements[0].group,'oldGroup');
  assert.equal(migrated.backgrounds['left:sleeve-left'],'#efefef');
  assert.ok(!Object.hasOwn(migrated.backgrounds,'front:sleeve-left'));
  console.log('Старые координаты, фон и группа рукава перенесены.');
  const full=await browser.newContext();
  await full.addInitScript(() => {
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args) {
      if(this.name==='projects') throw new DOMException('Диск заполнен','QuotaExceededError');
      return put.apply(this,args);
    };
  });
  const offline=await full.newPage();
  await offline.goto(origin);
  await offline.locator('input[accept*="application/json"]').setInputFiles(join(output,'tshirt.msuv.json'));
  const backup=offline.locator('.kz-saved').filter({hasText:'Скачать проект'});
  await backup.waitFor();
  const backupFile=offline.waitForEvent('download');
  await backup.click();
  const recovered=JSON.parse(await readFile(await(await backupFile).path(),'utf8'));
  assert.deepEqual(recovered.elements, JSON.parse(result.output[0].project).elements);
  assert.ok(recovered.assets.logo.src.startsWith('data:image/png'));
  await full.close();
  console.log('При ошибке квоты скачан полный проект с логотипом.');
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
