// Run against the integrated site started by serve-workshop.mjs. No order is sent.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://127.0.0.1:' + Number(process.env.WORKSHOP_PORT || 5181);
const output = resolve(process.argv[2] || 'output/playwright');
const colors = [[222, 44, 57], [34, 172, 82], [43, 100, 224], [189, 49, 199]];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const button = (host, name) => host.getByRole('button', { name, exact: true });
const form = page => page.getByRole('dialog', { name: 'Настроить фотопринт' });
const touch = page => page.viewportSize().width < 768;
const activate = (page, locator) => touch(page) ? locator.tap() : locator.click();
const saved = page => page.waitForFunction(() => document.querySelector('.kz-saved')?.textContent === 'Сохранено');

async function open(page) {
  await page.goto(origin + '/konstruktor?product=tshirt&color=white');
  const cookies = page.locator('[data-cookie-choice="off"]:visible');
  if (await cookies.count()) await activate(page, cookies);
  await page.locator('#konstruktor.kz[data-product="tshirt"]').waitFor();
}

async function choose(page, layout) {
  await activate(page, page.locator('.kz-tool[data-panel="templates"]'));
  await activate(page, page.locator('button[data-photo-layout="' + layout + '"]').first());
  await form(page).waitFor();
  assert.equal(await form(page).getByLabel('Формат фотопринта').count(), 0);
  const footer = await button(form(page), 'Применить').boundingBox();
  assert.ok(footer && footer.y >= 0 && footer.y + footer.height <= page.viewportSize().height + 1, 'Кнопка применения должна быть видна');
}

async function makePhotos(page) {
  const images = await page.evaluate(colors => colors.map(([r, g, b], index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900; canvas.height = 640;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgb(' + [r, g, b] + ')';
    ctx.fillRect(0, 0, 900, 640);
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    for (let x = 12; x < 900; x += 83) ctx.fillRect(x, 0, 19, 640);
    for (let y = 27; y < 640; y += 113) ctx.fillRect(0, y, 900, 10);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 143px sans-serif';
    ctx.fillText(String(index + 1), 390, 358);
    ctx.beginPath(); ctx.moveTo(90, 60); ctx.lineTo(153, 68); ctx.lineTo(92, 129); ctx.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  }), colors);
  return images.map((data, i) => ({ name: 'photo-' + (i + 1) + '.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }));
}

async function upload(page, files) {
  const dialog = form(page);
  await dialog.locator('input[type=file][multiple]').setInputFiles(files);
}

async function apply(page) {
  await activate(page, button(form(page), 'Применить'));
  await form(page).waitFor({ state: 'detached' });
  await saved(page);
}

async function reopen(page) {
  const edit = button(page, 'Редактировать фотопринт');
  const photoTab = page.locator('.kz-task-tabs').getByRole('button', { name: 'Фото', exact: true });
  if (!await edit.isVisible() && !await photoTab.isVisible()) {
    if (touch(page)) {
      await activate(page, page.locator('.kz-tool[data-panel="layers"]'));
      await activate(page, page.locator('.kz-placement:visible').first());
    } else {
      // Selecting the group must also work in the transparent gap between two letters.
      const object = page.locator('.kz-el').first();
      const bounds = await object.locator(':scope > rect[pointer-events="all"]').boundingBox();
      assert.ok(bounds, 'Не видна зона выбора фотопринта');
      await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    }
  }
  if (!await edit.isVisible() && touch(page)) {
    await activate(page, photoTab);
  }
  await activate(page, edit);
  await form(page).waitFor();
}

async function finish(page) {
  await activate(page, page.locator('.kz-done'));
  const sheet = page.locator('.kz-modal [role="dialog"]');
  await sheet.waitFor();
  return sheet;
}

async function exportFile(page, name, label = 'PNG') {
  const sheet = await finish(page);
  const pending = page.waitForEvent('download');
  await activate(page, button(sheet, label));
  const download = await pending;
  const file = join(output, name);
  await download.saveAs(file);
  await activate(page, button(sheet, 'Закрыть'));
  await sheet.waitFor({ state: 'detached' });
  return readFile(file);
}

function verifyDpi(bytes) {
  assert.equal(bytes.readUInt32BE(16), Math.round(300 / 25.4 * 300));
  assert.equal(bytes.readUInt32BE(20), Math.round(400 / 25.4 * 300));
  const density = [];
  for (let p = 8; p + 12 <= bytes.length; p += bytes.readUInt32BE(p) + 12) {
    if (bytes.toString('ascii', p + 4, p + 8) === 'pHYs') {
      density.push([bytes.readUInt32BE(p + 8), bytes.readUInt32BE(p + 12), bytes[p + 16]]);
    }
  }
  assert.deepEqual(density, [[11811, 11811, 1]]);
}

// Inspect the downloaded production PNG, independently of the editor's SVG renderer.
async function sample(page, bytes) {
  verifyDpi(bytes);
  const image = await page.evaluate(async base64 => {
    const blob = await (await fetch('data:image/png;base64,' + base64)).blob();
    const bitmap = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = 480; c.height = 640;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close();
    const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
    // Base64 avoids marshalling more than a million individual JS numbers through CDP.
    let binary = '';
    for (let i = 0; i < rgba.length; i += 8192) binary += String.fromCharCode(...rgba.subarray(i, i + 8192));
    return btoa(binary);
  }, bytes.toString('base64'));
  const rgba = Buffer.from(image, 'base64'), width = 480, height = 640;
  const boxes = colors.map(() => ({ x0: width, y0: height, x1: -1, y1: -1, count: 0 }));
  let ink = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 200) continue;
    ink++;
    const index = colors.findIndex(color => color.every((n, c) => Math.abs(rgba[i + c] - n) < 18));
    if (index < 0) continue;
    const box = boxes[index], x = (i / 4) % width, y = Math.floor(i / 4 / width);
    box.x0 = Math.min(x, box.x0); box.x1 = Math.max(x, box.x1);
    box.y0 = Math.min(y, box.y0); box.y1 = Math.max(y, box.y1); box.count++;
  }
  assert.ok(ink > 200 && ink < width * height * .95, 'На прозрачном фоне должен остаться видимый принт');
  return { rgba, width, height, boxes };
}

function verifyLetters(image) {
  const { boxes, rgba, width } = image;
  for (const [n, box] of boxes.entries()) {
    assert.ok(box.count > 40, 'Нет фотографии в букве ' + (n + 1));
    if (n) assert.ok(box.x0 >= boxes[n - 1].x1, 'Порядок фотографий в слове');
  }
  for (const n of [1, 3]) {
    // A transparent counter must be surrounded on all four axes by this letter's ink.
    const { x0, x1, y0, y1 } = boxes[n];
    const alpha = (x, y) => rgba[(y * width + x) * 4 + 3];
    let holes = 0;
    for (let y = y0 + 1; y < y1; y++) {
      for (let x = x0 + 1; x < x1; x++) {
        if (alpha(x, y) > 10) continue;
        const hasInk = (dx, dy) => {
          for (let u = x + dx, v = y + dy; u >= x0 && u <= x1 && v >= y0 && v <= y1; u += dx, v += dy) {
            if (alpha(u, v) > 240) return true;
          }
          return false;
        };
        if (hasInk(1, 0) && hasInk(-1, 0) && hasInk(0, 1) && hasInk(0, -1)) holes++;
      }
    }
    assert.equal(holes, 0, 'Внутри силуэта А осталась прозрачная дырка');
  }
}

function changedPixels(before, after, box) {
  let changed = 0;
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
    const p = (y * before.width + x) * 4;
    if ([0, 1, 2, 3].some(c => Math.abs(before.rgba[p + c] - after.rgba[p + c]) > 20)) changed++;
  }
  return changed;
}

async function filled(page, n) {
  await page.waitForFunction(n => document.querySelectorAll('.kz-photo-dialog[open] [data-slot] img').length === n, n);
}

async function checkStoredPrint(page, bytes, quantity) {
  const sheet = await finish(page);
  await sheet.getByRole('spinbutton', { name: 'Количество' }).fill(String(quantity));
  await activate(page, button(sheet, 'Сохранить в смету'));
  const order = page.locator('dialog.order[open]');
  await order.waitFor();
  const stored = await page.evaluate(async () => {
    const rows = JSON.parse(localStorage.getItem('msuvenirov:estimate:v1'));
    if (rows.length !== 1) throw Error('В смете ожидалась одна позиция');
    const row = rows[0];
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open('msuv-order-designs');
      req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
    });
    const record = await new Promise((res, rej) => {
      const req = db.transaction('files').objectStore('files').get(row.design.key);
      req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
    });
    db.close();
    const digest = await crypto.subtle.digest('SHA-256', await record.files[0].arrayBuffer());
    return { count: record.files.length, qty: row.qty, placement: row.design.placements[0], file: record.files[0].name,
      sha: [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, '0')).join('') };
  });
  assert.equal(stored.qty, quantity);
  assert.equal(stored.count, 1);
  assert.equal(stored.file, stored.placement.fileName);
  assert.equal(stored.sha, hash(bytes), 'PNG позиции отличается от скачанного печатного файла');
  await activate(page, order.locator('summary'));
  await activate(page, order.getByRole('link', { name: /Редактировать макет/ }));
  await saved(page);
  return stored;
}

async function letters(page, files) {
  const tag = touch(page) ? 'touch' : 'desktop';
  await open(page);
  await choose(page, 'letters');
  const d = form(page);
  assert.equal(await d.getByLabel('Слово', { exact: true }).inputValue(), 'ПАПА');
  assert.equal(await d.locator('[data-slot]').count(), 4);
  assert.equal(await d.getByText('Пример · замените фотографии').isVisible(), true);
  await activate(page, button(d, 'Применить'));
  assert.equal(await d.isVisible(), true);
  assert.match(await d.locator('[role=status]').textContent(), /фото/i);
  await upload(page, files);
  await filled(page, 4);
  assert.equal(await d.getByText('Пример · замените фотографии').isVisible(), false);
  await d.getByLabel('Обработка фото').selectOption('color');
  await d.getByLabel('Подпись', { exact: true }).fill('Семейный альбом');
  await apply(page);
  const png = await exportFile(page, 'photo-' + tag + '-papa.png');
  const initial = await sample(page, png);
  verifyLetters(initial);
  const svg = (await exportFile(page, 'photo-' + tag + '-papa.svg', 'SVG')).toString();
  const images = [...svg.matchAll(/<image\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(images).size, 4, 'Экспорт четырёх разных клиентских фотографий');
  assert.ok(images.every(src => src.startsWith('data:image/')), 'В макет попал внешний или демонстрационный ресурс');
  assert.ok(svg.includes('Семейный альбом'));
  assert.ok(!svg.includes('Пример · замените фотографии') && !svg.includes('assets/photo-templates/'));

  await reopen(page);
  await activate(page, d.locator('[data-slot="1"]'));
  await d.getByLabel('Масштаб фото').press('End');
  await d.getByLabel('По горизонтали').press('Home');
  await d.getByLabel('По вертикали').press('End');
  assert.ok(Number(await d.getByLabel('Масштаб фото').inputValue()) > 1);
  await d.screenshot({ path: join(output, 'photo-' + tag + '-crop.png') });
  await apply(page);
  const cropped = await exportFile(page, 'photo-' + tag + '-cropped.png');
  const after = await sample(page, cropped);
  verifyLetters(after);
  const deltas = initial.boxes.map(box => changedPixels(initial, after, box));
  assert.ok(deltas[1] > 30, 'Кадрирование второй буквы не повлияло на печать');
  assert.deepEqual([deltas[0], deltas[2], deltas[3]], [0, 0, 0], 'Кадр соседней буквы изменился');

  await reopen(page);
  await d.getByLabel('Слово', { exact: true }).fill('МАМА');
  await d.getByLabel('Подпись', { exact: true }).fill('Наше лето');
  await apply(page);
  const mama = await exportFile(page, 'photo-' + tag + '-mama.png');
  assert.notEqual(hash(mama), hash(cropped));
  await activate(page, button(page, 'Отменить'));
  await saved(page);
  const undone = await exportFile(page, 'photo-' + tag + '-undo.png');
  assert.equal(hash(undone), hash(cropped), 'Отмена не вернула точный исходный принт');
  await activate(page, button(page, 'Повторить'));
  await saved(page);

  await reopen(page);
  const initialFont = await d.getByLabel('Шрифт заголовка').inputValue();
  const otherFont = await d.getByLabel('Шрифт заголовка').locator('option').nth(1).getAttribute('value');
  await d.getByLabel('Шрифт заголовка').selectOption(otherFont);
  await activate(page, button(d, 'Отмена'));
  await d.waitFor({ state: 'detached' });
  await reopen(page);
  assert.equal(await d.getByLabel('Шрифт заголовка').inputValue(), initialFont);
  await d.getByLabel('Шрифт заголовка').selectOption(otherFont);
  await apply(page);
  const changedFont = await exportFile(page, 'photo-' + tag + '-font.png');
  assert.notEqual(hash(changedFont), hash(mama));
  await reopen(page);
  assert.equal(await d.getByLabel('Шрифт заголовка').inputValue(), otherFont);
  await activate(page, button(d, 'Отмена'));
  await activate(page, button(page, 'Отменить'));
  await saved(page);

  const draft = await exportFile(page, 'photo-' + tag + '.msuv.json', 'Скачать проект');
  const project = JSON.parse(draft);
  assert.equal(project.elements.length, 1);
  const [el] = project.elements;
  assert.equal(el.type, 'photoPrint');
  assert.equal(el.word, 'МАМА');
  assert.equal(el.caption, 'Наше лето');
  assert.equal(new Set(el.slots.map(slot => slot.asset)).size, 4);
  for (const slot of el.slots) assert.match(project.assets[slot.asset].src, /^data:image\//);

  await page.reload();
  await saved(page);
  const restored = await exportFile(page, 'photo-' + tag + '-reopened.png');
  assert.equal(hash(restored), hash(mama), 'После перезагрузки PNG изменился');
  await checkStoredPrint(page, restored, 3);
  await reopen(page);
  assert.equal(await d.getByLabel('Слово', { exact: true }).inputValue(), 'МАМА');
  assert.equal(await d.locator('[data-slot] img').count(), 4);
  await activate(page, button(d, 'Отмена'));
  console.log(tag + ': 4 фото в ПАПА, сплошные силуэты А, изменённые пиксели по буквам', deltas,
    '; МАМА, отмена/повтор, проект, PNG 3543×4724 @ 300 dpi и смета.');
  return draft;
}

async function otherLayouts(page, files) {
  for (const layout of ['archive', 'strip', 'poster']) {
    await open(page);
    await choose(page, layout);
    const d = form(page), slots = d.locator('[data-slot]');
    const n = await slots.count();
    assert.ok(layout === 'archive' ? n === 1 : n >= 2);
    await d.getByLabel(layout === 'archive' ? 'Отчество' : 'Заголовок').fill(layout === 'archive' ? 'Алексеевич' : 'СЕМЕЙНЫЙ АЛЬБОМ');
    await d.getByLabel('Подпись', { exact: true }).fill('На Балтике');
    await d.getByLabel('Дата', { exact: true }).fill('12.08.2026');
    await d.getByLabel('Обработка фото').selectOption('color');
    await upload(page, Array.from({ length: n }, (_, i) => files[i % files.length]));
    await filled(page, n);
    await apply(page);
    const image = await sample(page, await exportFile(page, 'photo-' + layout + '.png'));
    assert.ok(image.boxes.slice(0, Math.min(n, files.length)).every(box => box.count > 30), 'В макете ' + layout + ' исчезла одна из фотографий');
    const photoBottom = Math.max(...image.boxes.map(b => b.y1));
    let footerInk = 0;
    for (let i = (photoBottom + 2) * image.width * 4; i < image.rgba.length; i += 4) {
      if (image.rgba[i + 3] > 200 && Math.max(...image.rgba.subarray(i, i + 3)) < 90) footerInk++;
    }
    assert.ok(footerInk > 15, 'Не видны подпись и дата под фотографиями макета ' + layout);
    if (layout === 'poster') {
      await reopen(page);
      assert.equal(await d.getByLabel('Код внизу').inputValue(), 'barcode');
      await d.getByLabel('Данные штрихкода').fill('КИРИЛЛИЦА');
      await activate(page, button(d, 'Применить'));
      assert.ok(await d.isVisible());
      await d.getByLabel('Шрифт подписи').selectOption('Roboto Condensed');
      await d.getByLabel('Код внизу').selectOption('qr');
      await d.getByLabel('Ссылка или текст для QR').fill('Только ты');
      await apply(page);
      await exportFile(page, 'photo-poster-qr.png');
      await page.reload();
      await saved(page);
      await reopen(page);
      assert.equal(await d.getByLabel('Шрифт подписи').inputValue(), 'Roboto Condensed');
      assert.equal(await d.getByLabel('Код внизу').inputValue(), 'qr');
      assert.equal(await d.getByLabel('Ссылка или текст для QR').inputValue(), 'Только ты');
      await d.getByLabel('Код внизу').selectOption('none');
      await apply(page);
      const noCode = await exportFile(page, 'photo-poster-no-code.svg', 'SVG');
      assert.ok(!noCode.toString().includes('fill="#000" d="M'));
    }
    if (layout === 'archive') {
      await reopen(page);
      await d.getByLabel('Обработка фото').selectOption('mono');
      await apply(page);
      const mono = await sample(page, await exportFile(page, 'photo-archive-mono.png'));
      assert.equal(mono.boxes[0].count, 0, 'Архивный портрет сохранил цвет после Ч/Б');
    }
    console.log(layout + ': ' + n + ' кадр(ов), заголовок, подпись, дата и печатный PNG.');
  }
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let activePage;
let portable;
try {
  for (const width of [1440, 375]) {
    const mobile = width === 375;
    const context = await browser.newContext({ viewport: { width, height: mobile ? 812 : 900 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    const page = await context.newPage();
    activePage = page;
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const photos = await makePhotos(page);
    const draft = await letters(page, photos);
    if (!mobile) {
      portable = draft;
      await otherLayouts(page, photos);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  const clean = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const freshPage = await clean.newPage();
  activePage = freshPage;
  const errors = [];
  freshPage.on('pageerror', error => errors.push(error.message));
  await open(freshPage);
  await freshPage.locator('#konstruktor input[accept*="application/json"]').setInputFiles({
    name: 'portable.msuv.json', mimeType: 'application/json', buffer: portable,
  });
  await saved(freshPage);
  const imported = await exportFile(freshPage, 'photo-imported.png');
  assert.equal(hash(imported), hash(await readFile(join(output, 'photo-desktop-mama.png'))), 'В чистом профиле PNG изменился');
  assert.deepEqual(errors, []);
  console.log('Переносимый проект открылся в чистом профиле. Печатный PNG совпал байт в байт.');
  await clean.close();
} catch (error) {
  if (activePage && !activePage.isClosed()) {
    await activePage.screenshot({ path: join(output, 'photo-templates-failure.png') }).catch(() => {});
    console.error(activePage.url(), (await activePage.locator('body').innerText()).slice(-1250));
  }
  throw error;
} finally {
  await browser.close();
}


