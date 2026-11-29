// Запустите с URL редактора, включая базовый путь, затем при необходимости укажите каталог PNG.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:5180/';
const output = resolve(process.argv[3] || 'output/playwright');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  await page.goto(url);
  await page.locator('.kz-prodchip').waitFor();
  await page.locator('.kz-prodchip').click();
  const mugCard = page.locator('.kz-card').filter({ has: page.getByText('Кружка', { exact: true }) });
  await mugCard.scrollIntoViewIfNeeded();
  await mugCard.locator('image[href$="/mug.webp"]').waitFor();

  const { rows, images } = await page.evaluate(async () => {
    const { loadProduct, products } = await import('./src/products/index.js');
    const { rasterize, mockupSVG, thumbnail } = await import('./src/export/export.js');
    const { renderMug } = await import('./src/editor/mug.js');
    const { createDoc, createStore } = await import('./src/core/store.js');
    const { createCanvas } = await import('./src/editor/canvas.js');
    const { createShape } = await import('./src/elements/shapes.js');
    const { createText, measureText } = await import('./src/elements/text.js');
    const pixel = (canvas, x, y) => canvas.getContext('2d').getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    const rows = [], images = {};

    async function checkTshirt(product, doc) {
      const side = product.sides[0], area = side.areas[0];
      const stamp = { ...createShape('rect', area), x: 80, y: 110, w: 100, h: 70, fill: '#ff0000', side: side.id, area: area.id };
      doc.elements.push(stamp);
      const host = document.body.appendChild(document.createElement('div'));
      const store = createStore();
      createCanvas(store, host);
      for (const color of ['white', 'black']) {
        doc.color = color;
        store.load(product, doc);
        const stage = host.querySelector('.kz-svg');
        const layers = ['under','areas','over'].map(name => stage.querySelector('.kz-' + name).outerHTML).join('');
        const scene = await rasterize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + side.width + ' ' + side.height + '">' + layers + '</svg>', side.width, side.height);
        const preview = await rasterize(await mockupSVG(doc, product, side.id), side.width, side.height);
        const thumb = new Image();
        thumb.src = await thumbnail(doc, product, side.id);
        await thumb.decode();
        const small = document.createElement('canvas');
        small.width = thumb.naturalWidth;
        small.height = thumb.naturalHeight;
        small.getContext('2d').drawImage(thumb, 0, 0);
        for (const canvas of [scene, preview, small]) {
          const x = (area.x + stamp.x) * canvas.width / side.width;
          const y = (area.y + stamp.y) * canvas.height / side.height;
          const rgb = pixel(canvas, x, y);
          if (rgb[0] < 215 || rgb[1] > 30) throw Error('Смещение нанесения на футболке ' + color);
          const shade = pixel(canvas, canvas.width / 2, canvas.height * 0.7)[0];
          if (color === 'black' ? shade > 90 : shade < 155) throw Error('Цвет ткани: ' + color + ', значение ' + shade);
        }
        images['tshirt-' + color] = preview.toDataURL();
        rows.push('Футболка ' + color + ' — совпадение холста, миниатюры и превью');
      }
      host.remove();
    }

    async function checkMug(product, doc) {
      const side = product.sides[0], area = side.areas[0];
      for (const [x, fill] of [[34, '#ff0000'], [162, '#0000ff']]) {
        doc.elements.push({ ...createShape('rect', area), x, y: 30, w: 12, h: 12, fill, side: side.id, area: area.id });
        const word = { ...createText(area), text: 'МОРЕ', font: 'Arial', size: 11, x, y: 54, side: side.id, area: area.id };
        await measureText(word);
        doc.elements.push(word);
      }
      for (const view of ['left', 'right']) {
        for (const hot of product.chameleon ? [true, false] : [true]) {
          const canvas = await renderMug(doc, product, { view, hot, scale: 4 });
          const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let red = 0, blue = 0;
          for (let i = 0; i < rgba.length; i += 4) {
            if (rgba[i+3] < 220 || rgba[i+1] > 45) continue;
            if (rgba[i] > 100 && rgba[i+2] < 45) red++;
            if (rgba[i+2] > 100 && rgba[i] < 45) blue++;
          }
          const correct = hot ? (view === 'left' ? red > 100 && !blue : blue > 100 && !red) : !red && !blue;
          if (!correct) throw Error('Ошибка проекции ' + [product.id, view, hot, red, blue].join('/'));
          const name = [product.id, view, hot ? 'hot' : 'cold'].join('-');
          rows.push(name + ' — красных пикселей ' + red + ', синих ' + blue);
          images[name] = canvas.toDataURL();
        }
      }
    }

    for (const entry of products) {
      const product = await loadProduct(entry.id);
      const doc = createDoc(product);
      if (product.preview?.type === 'mug') {
        await checkMug(product, doc);
        continue;
      }
      for (const side of product.sides) {
        const canvas = await rasterize(await mockupSVG(doc, product, side.id), side.width, side.height);
        for (const area of side.areas) {
          const points = area.shape === 'ellipse'
            ? [[0.5,0.1],[0.9,0.5],[0.5,0.9],[0.1,0.5]]
            : [[0.12,0.12],[0.88,0.12],[0.5,0.5],[0.12,0.88],[0.88,0.88]];
          for (const [u,v] of points) {
            if (pixel(canvas, area.x + area.w*u, area.y + area.h*v)[3] < 180) throw Error('Зона за краем заготовки ' + [product.id, side.id, area.id].join('/'));
          }
        }
        rows.push(product.id + '/' + side.id);
      }
      if (product.id === 'tshirt') await checkTshirt(product, doc);
    }
    return { rows, images };
  });
  for (const [name, data] of Object.entries(images)) {
    await writeFile(join(output, 'product-' + name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
  }
  console.log(rows.join('\n'));
} finally {
  await browser.close();
}
