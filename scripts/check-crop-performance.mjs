// Compare two running copies using the same Chrome build and fixture.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const origin = process.argv[2] || 'http://127.0.0.1:5180/';
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.goto(origin);
  await page.locator('.kz-tool[data-panel="templates"]').click();
  await page.locator('[data-photo-word="GIRLFRIEND"]').click();
  const dialog = page.getByRole('dialog', { name: 'Настроить фотопринт' });
  const folder = new URL('../assets/photo-templates/', import.meta.url);
  await dialog.locator('input[multiple]').setInputFiles(['couple', 'couple-2', 'couple-3', 'couple-4']
    .map(name => fileURLToPath(new URL(name + '.webp', folder))));
  await dialog.getByText('4 из 4', { exact: true }).waitFor();
  await dialog.getByLabel('Код внизу').selectOption('qr');
  await dialog.getByLabel('Ссылка или текст для QR').fill('https://example.org/our-song');
  await page.evaluate(() => document.fonts.ready);
  const timings = await page.evaluate(() => {
    const slider = document.querySelector('[aria-label="Масштаб фото"]');
    const preview = document.querySelector('.kz-photo-preview > svg');
    const runs = [];
    for (let trial = 0; trial < 5; trial++) {
      const observer = new MutationObserver(() => {});
      observer.observe(preview, { childList: true, subtree: true });
      const start = performance.now();
      for (let n = 0; n < 60; n++) {
        slider.value = String(1 + n * .05);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const elapsed = performance.now() - start;
      const childReplacements = observer.takeRecords().filter(r => r.removedNodes.length > 0).length;
      observer.disconnect();
      runs.push({ elapsed, childReplacements });
    }
    return runs;
  });
  const view = dialog.locator('.kz-photo-preview svg:has(> use)').first();
  const before = await view.getAttribute('viewBox');
  await dialog.getByLabel('Масштаб фото').fill('2.25');
  assert.notEqual(await view.getAttribute('viewBox'), before);
  const values = timings.map(t => t.elapsed).sort((a, b) => a - b);
  console.log(JSON.stringify({ medianMsFor60Inputs: values[2], previewReplacements: timings[2].childReplacements, timings }));
  if (!process.argv.includes('--baseline')) {
    assert.ok(timings.every(t => t.childReplacements === 0), 'Кадрирование пересоздало SVG предпросмотра');
  }
} finally {
  await browser.close();
}
