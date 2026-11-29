// Проверка видимых действий клиента в Chromium на запущенном статическом сервере.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.argv[2] || 'http://127.0.0.1:5180/';
const output = resolve(process.argv[3] || 'output/playwright');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const saved = (page) => page.waitForFunction(() => document.querySelector('.kz-saved')?.textContent === 'Сохранено');
const widthField = (page) => page.getByLabel(/^Ширина/);
async function setWidth(page, width) {
  await widthField(page).fill(String(width));
  await widthField(page).press('Enter');
}

async function open(width) {
  const mobile = width < 860;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 812 : 900 }, hasTouch: mobile, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(new URL('?product=tshirt&color=black', origin).href);
  return page;
}

async function checkViewport(width) {
  const page = await open(width);
  const mobile = width < 860;
  const activate = (locator) => mobile ? locator.tap() : locator.click();
  await activate(button(page, 'Добавить принт'));
  await activate(page.locator('.kz-add-menu').getByText('Текст', { exact: true }));
  await page.getByRole('textbox', { name: 'Текст надписи' }).fill('КАЛИНИНГРАД');
  await activate(button(page, 'Просмотр без рамок'));
  await activate(button(page, 'Вернуться к редактированию'));
  if (mobile) await activate(page.locator('.kz-task-tabs').getByText('Размер', { exact: true }));
  await setWidth(page, 12);
  assert.equal(Number(await widthField(page).inputValue()), 12);
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth,
    frame: document.querySelector('.kz-frame').getBoundingClientRect().toJSON(),
    props: document.querySelector('.kz-props').getBoundingClientRect().toJSON(),
    onest: document.fonts.check('14px Onest', 'Привет'),
  }));
  assert.ok(layout.onest && !layout.overflow);
  assert.ok(mobile ? layout.frame.bottom < layout.props.top : layout.frame.right < layout.props.left);
  if (mobile) {
    await activate(button(page, 'Готово'));
    await activate(button(page, 'Рукава'));
    await activate(button(page, 'Левый рукав'));
  }
  await page.close();
  console.log(width, 'px · кириллица, просмотр, ширина, доступность холста');
}

async function checkComposition() {
  const page = await open(1440);
  const click = (name) => button(page, name).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#85d7e5';
    ctx.beginPath();
    ctx.moveTo(20, 420); ctx.lineTo(270, 20); ctx.lineTo(520, 420); ctx.fill();
    ctx.fillStyle = '#e8fdc3'; ctx.fillRect(590, 70, 400, 120);
    return canvas.toDataURL().split(',')[1];
  });
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'Балтика.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await setWidth(page, 21);
  const suggested = page.getByRole('button', { name: /Для 300 dpi/ });
  assert.match(await suggested.textContent(), /10,2/);
  await suggested.click();
  assert.ok(Math.abs(Number(await widthField(page).inputValue()) - 10.16) < .02);
  await saved(page);
  await click('Удалить (Delete)');
  await saved(page);
  await click('Отменить');
  assert.match(await page.locator('.kz-el image').getAttribute('href'), /^data:image/);

  await click('Текст');
  await page.locator('.kz-tpreset').first().click();
  const text = page.getByRole('textbox', { name: 'Текст надписи' });
  await text.fill('БАЛТИКА');
  await text.press('Tab');
  const y = page.locator('.kz-props').getByLabel(/Центр Y/);
  await y.fill('26'); await y.press('Enter');
  await click('Закрыть панель');
  await page.locator('.kz').focus();
  await page.keyboard.press('Control+a'); await page.keyboard.press('Control+g');
  assert.equal(await page.locator('.kz-frame-sub').count(), 2);
  await setWidth(page, 12); await setWidth(page, 21);
  const camera = await page.locator('.kz-svg').getAttribute('viewBox');
  await page.getByRole('button', { name: /^Меньше ·/ }).click();
  assert.equal(Number(await widthField(page).inputValue()), 21);
  assert.equal(await page.locator('.kz-svg').getAttribute('viewBox'), camera);
  await click('Отменить примерку');
  await page.getByRole('button', { name: /^Больше ·/ }).click();
  await click('Применить размер');
  assert.ok(Number(await widthField(page).inputValue()) > 21);
  await click('Отменить');
  assert.equal(Number(await widthField(page).inputValue()), 21);

  await click('Левый рукав'); await click('Элементы');
  await page.getByRole('searchbox').fill('Звезда');
  await page.locator('.kz-shape').first().click(); await click('Закрыть панель');
  await setWidth(page, 21); assert.ok(Number(await widthField(page).inputValue()) <= 9);
  await click('Сзади'); await click('Добавить принт');
  await page.locator('.kz-add-menu').getByText('Текст').click();
  await text.fill('Калининград');
  await page.locator('.kz-placements').getByRole('button', { name: /Левый рукав/ }).click();
  await click('Просмотр без рамок'); assert.equal(await page.locator('.kz-sides button').count(), 3);
  await click('Спереди'); assert.equal(await page.locator('.kz-guides').isVisible(), false);
  await click('Вернуться к редактированию'); assert.equal(await page.locator('.kz-side.is-on').textContent(), 'Левый рукав');
  await page.locator('.kz-placements').getByRole('button', { name: /Грудь/ }).click();
  await saved(page);
  await page.waitForFunction(() => !document.querySelector('.kz-toast').classList.contains('is-on'));
  await page.screenshot({ path: join(output, 'editor-1440.png') });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('.kz-task-tabs').getByText('Размер', { exact: true }).click();
  await page.screenshot({ path: join(output, 'editor-375.png') });
  await page.locator('.kz-done').click();
  await page.getByRole('button', { name: 'Скачать проект' }).waitFor();
  await page.close();
  console.log('Группа 12/21 см, DPI исходника, восстановление PNG через Undo, сравнение, рукав, три ракурса и файлы.');
}

async function checkPlacements() {
  const page = await open(1440);
  const click = (name) => button(page, name).click();
  await click('Элементы'); await page.getByRole('searchbox').fill('Звезда');
  await page.locator('.kz-shape').first().click(); await click('Закрыть панель');
  for (let i = 1; i <= 10; i++) {
    if (i > 1) await click('Дублировать (Ctrl+D)');
    await page.getByRole('textbox', { name: 'Имя нанесения' }).fill('Знак ' + i);
    await click('Отдельное нанесение');
  }
  const list = page.locator('.kz-placements .kz-placement-list');
  assert.equal(await list.getByRole('button').count(), 10);
  assert.ok(await list.evaluate((node) => node.scrollHeight > node.clientHeight && document.documentElement.scrollHeight === innerHeight));
  await list.getByRole('button', { name: /^Знак 10 / }).click();
  await saved(page); await page.reload();
  await list.getByRole('button').first().waitFor();
  assert.equal(await list.getByRole('button').count(), 10);
  const count = await page.evaluate(async () => {
    const { loadProject, lastProjectId } = await import('./src/core/storage.js');
    const doc = await loadProject(lastProjectId());
    return new Set(doc.elements.map((e) => e.placement)).size;
  });
  assert.equal(count, 10);
  await page.close();
  console.log('Десять самостоятельных нанесений в одной зоне с сохранением и прокруткой.');
}

async function checkTools() {
  const page = await open(1440);
  const click = (name) => button(page, name).click();
  await click('Шаблоны');
  assert.equal(await page.locator('button.kz-tpl:not([data-photo-layout])').count(), 0);
  await click('Закрыть панель');
  await click('Текст'); await page.locator('.kz-tpreset').first().click();
  await click('Закрыть панель');
  const templateText = page.locator('.kz-el').filter({ has: page.locator('text') }).first();
  await templateText.dblclick();
  const templateField = page.getByRole('textbox', { name: 'Текст надписи' });
  await templateField.fill('Мой шаблон'); await templateField.press('Tab');
  await page.waitForFunction(() => [...document.querySelectorAll('.kz-el text')].some((e) => e.textContent.includes('Мой шаблон')));
  await click('Слои');
  const first = page.locator('.kz-layer').first();
  await first.getByRole('button', { name: 'Скрыть' }).click();
  await first.getByRole('button', { name: 'Показать' }).click();
  await first.getByRole('button', { name: 'Заблокировать' }).click();
  await first.getByRole('button', { name: 'Разблокировать' }).click();
  await click('Закрыть панель');
  await click('Текст'); await page.locator('.kz-tpreset').first().click();
  await click('Закрыть панель');
  await page.locator('.kz-fontbtn').click();
  await page.getByRole('searchbox', { name: 'Найти шрифт' }).fill('Lobster');
  await page.getByRole('option', { name: /Lobster/ }).click();
  await click('Арка'); await click('Жёсткая'); await click('Курсив');
  await page.getByRole('slider', { name: /^Толщина/ }).press('ArrowRight');
  await page.getByRole('slider', { name: /^Между буквами/ }).press('ArrowRight');
  const input = page.getByRole('textbox', { name: 'Текст надписи' });
  await input.fill('Янтарный край'); await input.press('Tab');
  await saved(page);
  assert.ok(await page.locator('.kz-el textPath').count());
  assert.ok(await page.evaluate(() => document.fonts.check('16px Lobster', 'Янтарный край')));
  const width = Number(await widthField(page).inputValue());
  await page.getByRole('checkbox', { name: 'Сохранять пропорции' }).uncheck();
  const height = await page.getByLabel(/^Высота/).inputValue();
  await setWidth(page, width * .75);
  assert.equal(await page.getByLabel(/^Высота/).inputValue(), height);
  await page.close();
  console.log('Каталог фотопринтов, слои, блокировка, кириллический шрифт, дуга, тень и свободные пропорции.');
}

async function checkPhotoTools() {
  const page = await open(1440);
  const click = (name) => button(page, name).click();
  const drop = await page.evaluateHandle(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600; canvas.height = 400;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ff4011'; ctx.fillRect(40, 50, 280, 310);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'Первый.png', { type: 'image/png' }));
    return dt;
  });
  await page.locator('.kz-area-bg').dispatchEvent('drop', { dataTransfer: drop, clientX: 450, clientY: 310 });
  await page.locator('.kz-el image').waitFor();
  await click('Увеличить'); assert.equal(await page.locator('.kz-zoomv').textContent(), '125%');
  await page.locator('.kz-zoomv').click();
  const initialDpi = await page.locator('.kz-dpi b').textContent();
  await click('Обрезать');
  const handle = await page.locator('.kz-overlay [data-crop="se"]').boundingBox();
  const cx = handle.x + handle.width / 2, cy = handle.y + handle.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 24, cy - 18, { steps: 4 }); await page.mouse.up();
  await page.locator('.kz-props-body').getByRole('button', { name: 'Готово' }).click();
  const cropped = await page.locator('.kz-el svg').first().getAttribute('viewBox');
  assert.notEqual(cropped, '0 0 600 400');
  assert.equal(await page.locator('.kz-dpi b').textContent(), initialDpi);
  await page.locator('.kz-masks .kz-mask').nth(1).click();
  await page.getByRole('slider', { name: /^Рамка/ }).press('ArrowRight');
  await click('Сепия');
  await click('Отразить по горизонтали');
  await page.getByRole('slider', { name: /^Поворот/ }).press('ArrowRight');
  assert.ok(await page.locator('.kz-el clipPath').count());
  assert.ok(await page.locator('.kz-el filter').count());
  assert.ok(await page.locator('.kz-el [stroke-width]').count());
  assert.match(await page.locator('.kz-el').getAttribute('transform'), /rotate\(1\).*scale\(-1 1\)/);
  await click('Дублировать (Ctrl+D)');
  const before = await page.locator('.kz-el').evaluateAll((els) => els.map((el) => el.dataset.id));
  await click('На задний план');
  assert.deepEqual(await page.locator('.kz-el').evaluateAll((els) => els.map((el) => el.dataset.id)), before.reverse());
  const choose = page.waitForEvent('filechooser');
  await click('Заменить');
  const replacement = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 80; c.height = 80;
    c.getContext('2d').fillRect(20, 20, 40, 40); return c.toDataURL().split(',')[1];
  });
  await (await choose).setFiles({ name: 'Замена.png', mimeType: 'image/png', buffer: Buffer.from(replacement, 'base64') });
  await page.locator('.kz-placements').getByText(/Замена.png/).waitFor();
  const prepared = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 9000; c.height = 1;
    const blob = await new Promise((resolve) => c.toBlob(resolve));
    const { prepareImage } = await import('./src/elements/image.js');
    const { w, h } = await prepareImage(new File([blob], 'Узкий.png', { type: 'image/png' }));
    return [w, h];
  });
  assert.deepEqual(prepared, [4000, 1]);
  await page.close();
  console.log('Drop, замена, кадрирование мышью, маска, рамка, фильтр, поворот, отражение, масштаб, порядок и дубль.');
}

async function checkTouchMug() {
  const page = await open(375);
  await page.goto(new URL('?product=mug', origin).href);
  const tap = (name) => button(page, name).tap();
  await tap('Добавить принт');
  await page.locator('.kz-add-menu').getByText('Текст', { exact: true }).tap();
  await page.getByRole('textbox', { name: 'Текст надписи' }).fill('Л • КАЛИНИНГРАД • П');
  await page.locator('.kz-task-tabs').getByText('Размер', { exact: true }).tap();
  await setWidth(page, 8);
  await saved(page);
  const frame = await page.locator('rect.kz-frame').boundingBox();
  const before = Number(await page.getByLabel(/Центр X/).inputValue());
  const point = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  // Несколько касаний с реальной скоростью моделируют перетаскивание, без инерционного жеста Chromium.
  for (let dx = 3; dx <= 24; dx += 3) {
    await page.waitForTimeout(32);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + dx, y: point.y + dx / 5 }] });
  }
  await page.waitForTimeout(120);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.ok(Number(await page.getByLabel(/Центр X/).inputValue()) > before);
  await tap('Просмотр без рамок');
  const view = page.locator('canvas.kz-mugcanvas');
  await view.waitFor();
  const right = await view.evaluate((canvas) => canvas.toDataURL());
  await page.getByTitle('Повернуть кружку').tap();
  await page.waitForFunction((previous) => document.querySelector('.kz-mugcanvas')?.toDataURL() !== previous, right);
  await tap('Вернуться к редактированию');
  assert.ok(await page.locator('rect.kz-frame').isVisible());
  await page.close();
  console.log('Кружка на 375 px · сенсорное перемещение, две проекции, возврат к выделению.');
}

try {
  for (const width of [1440, 1024, 768, 375, 360]) await checkViewport(width);
  await checkComposition();
  await checkPlacements();
  await checkTools();
  await checkPhotoTools();
  await checkTouchMug();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
