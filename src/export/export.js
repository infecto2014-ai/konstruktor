// Экспорт. Печатный макет и изображение изделия — разные файлы:
//  • печатный макет — только дизайн области печати, в натуральную величину
//    (мм), 300 dpi, прозрачный фон (для DTF), с вылетами для полиграфии;
//  • изображение изделия — превью для клиента и менеджера.
// Всё строится из модели документа, а не из скриншота экрана.

import { elementMarkup, areaShapeMarkup, areaTransform } from '../elements/index.js';
import { photoFonts } from '../elements/photo-template.js';
import { embeddedFontCSS } from '../fonts/fonts.js';
import { isDarkColor, loadImage, elementAABB, unionBox, blobToDataURL } from '../core/util.js';
import { productColor } from '../editor/canvas.js';

export const PRINT_DPI = 300;
// Предел холста: в iOS Safari ≈ 16,7 Мп, в настольных браузерах намного больше
const IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const MAX_PIXELS = IOS ? 16_000_000 : 64_000_000;
const MAX_SIDE = 16_000;

const areaEls = (doc, sideId, areaId) => doc.elements.filter((e) => e.side === sideId && e.area === areaId && !e.hidden);

/** Области, в которых есть дизайн */
export function usedAreas(doc, product) {
  const out = [];
  for (const s of product.sides) {
    for (const a of s.areas) {
      const n = areaEls(doc, s.id, a.id).length;
      if (n || doc.backgrounds[s.id + ':' + a.id]) out.push({ side: s, area: a, count: n });
    }
  }
  return out;
}

/** Габариты дизайна в области (мм), обрезанные границей области */
export function designBox(doc, sideId, area, application) {
  const els = areaEls(doc, sideId, area.id);
  const defaultId = sideId + ':' + area.id;
  if ((!application || application === defaultId) && doc.backgrounds[defaultId]) return { x: 0, y: 0, w: area.w, h: area.h };
  const list = application ? els.filter(e => (e.placement || defaultId) === application) : els;
  const b = unionBox(list.map(elementAABB));
  if (!b) return null;
  const x = Math.max(0, b.x), y = Math.max(0, b.y), x2 = Math.min(area.w, b.x2), y2 = Math.min(area.h, b.y2);
  return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
}

function fontsOf(els) {
  return els.flatMap((e) => e.type === 'photoPrint' ? photoFonts(e) : e.type === 'text' ? [e.font] : []);
}

/** Печатный SVG одной области: размер в мм, всё, что за границей, обрезано */
export async function areaSVG(doc, product, sideId, areaId) {
  const side = product.sides.find((s) => s.id === sideId);
  const a = side.areas.find((x) => x.id === areaId);
  const els = areaEls(doc, sideId, areaId);
  const css = await embeddedFontCSS(fontsOf(els));
  const bg = doc.backgrounds[sideId + ':' + areaId];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${a.w}mm" height="${a.h}mm" viewBox="0 0 ${a.w} ${a.h}">` +
    `<title>${product.title} — ${side.title}, ${a.title}: ${a.w}×${a.h} мм</title>` +
    (css ? `<style>${css}</style>` : '') +
    `<defs><clipPath id="clip">${areaShapeMarkup(a)}</clipPath></defs>` +
    `<g clip-path="url(#clip)">${bg ? `<rect width="${a.w}" height="${a.h}" fill="${bg}"/>` : ''}` +
    els.map((e) => elementMarkup(e, doc.assets)).join('') +
    `</g></svg>`
  );
}

/** Изделие целиком с дизайном (без направляющих) */
export async function mockupSVG(doc, product, sideId) {
  const side = product.sides.find((s) => s.id === sideId);
  const color = productColor(product, doc);
  const m = side.mockup({ color, isDark: isDarkColor(color) });
  const els = doc.elements.filter((e) => e.side === sideId && !e.hidden);
  const css = await embeddedFontCSS(fontsOf(els));
  let areas = '';
  for (const a of side.areas) {
    const list = areaEls(doc, sideId, a.id);
    const bg = doc.backgrounds[sideId + ':' + a.id];
    if (!list.length && !bg) continue;
    areas +=
      `<g transform="${areaTransform(a)}"><clipPath id="c-${a.id}">${areaShapeMarkup(a)}</clipPath><g clip-path="url(#c-${a.id})">` +
      (bg ? `<rect width="${a.w}" height="${a.h}" fill="${bg}"/>` : '') +
      list.map((e) => elementMarkup(e, doc.assets)).join('') +
      `</g></g>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side.width} ${side.height}" width="${side.width}" height="${side.height}">` +
    (css ? `<style>${css}</style>` : '') +
    (m.under || '') + areas + (m.over || '') + `</svg>`
  );
}

// SVG внутри <img> не загружает внешние изображения. Заготовки ограничены origin редактора.
const imageData = new Map();
async function embedMockupImages(svg) {
  const refs = [...svg.matchAll(/<image\b[^>]*?\bhref="([^"]+)"/g)];
  for (const href of new Set(refs.map(match => match[1]))) {
    if (href.startsWith('data:')) continue;
    const url = new URL(href, document.baseURI);
    if (url.origin !== location.origin) throw new Error('Заготовка находится на другом сайте');
    if (!imageData.has(url.href)) {
      imageData.set(url.href, fetch(url).then(response => {
        if (!response.ok) throw new Error('Не удалось загрузить заготовку изделия');
        return response.blob();
      }).then(blobToDataURL).catch(error => {
        imageData.delete(url.href);
        throw error;
      }));
    }
    svg = svg.replaceAll(`href="${href}"`, `href="${await imageData.get(url.href)}"`);
  }
  return svg;
}

/** SVG-строка → холст нужного размера */
export async function rasterize(svg, w, h, background) {
  const url = URL.createObjectURL(new Blob([await embedMockupImages(svg)], { type: 'image/svg+xml' }));
  try {
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = Math.round(w);
    c.height = Math.round(h);
    const g = c.getContext('2d');
    if (background) {
      g.fillStyle = background;
      g.fillRect(0, 0, c.width, c.height);
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- PNG с записанным разрешением (чанк pHYs), чтобы программы печати видели 300 dpi ---
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function withDpi(blob, dpi) {
  const src = new Uint8Array(await blob.arrayBuffer());
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  dv.setUint32(8, ppm);
  dv.setUint32(12, ppm);
  chunk[16] = 1; // единица — метр
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Некоторые браузеры уже записывают 96 dpi. В итоговом PNG допустим один pHYs.
  const parts = [src.subarray(0, 33), chunk];
  const original = new DataView(src.buffer);
  for (let pos = 33; pos < src.length;) {
    const end = pos + original.getUint32(pos) + 12;
    if (original.getUint32(pos + 4) !== 0x70485973) parts.push(src.subarray(pos, end));
    pos = end;
  }
  return new Blob(parts, { type: 'image/png' });
}

const toBlob = canvas => new Promise((resolve, reject) => canvas.toBlob(blob =>
  blob ? resolve(blob) : reject(new Error('Браузеру не хватило памяти для PNG')), 'image/png'));

/** Разрешение, которое реально поместится в холст браузера */
export function feasibleDpi(a, dpi = PRINT_DPI) {
  const px = (mm) => (mm / 25.4) * dpi;
  let k = Math.min(1, Math.sqrt(MAX_PIXELS / (px(a.w) * px(a.h))), MAX_SIDE / Math.max(px(a.w), px(a.h)));
  return Math.floor(dpi * k);
}

/** Печатный PNG области: { blob, dpi, px:[w,h] } */
export async function printPNG(doc, product, sideId, areaId, dpi = PRINT_DPI) {
  const a = product.sides.find((s) => s.id === sideId).areas.find((x) => x.id === areaId);
  const real = feasibleDpi(a, dpi);
  const w = (a.w / 25.4) * real, h = (a.h / 25.4) * real;
  const c = await rasterize(await areaSVG(doc, product, sideId, areaId), w, h);
  return { blob: await withDpi(await toBlob(c), real), dpi: real, px: [c.width, c.height] };
}

/** Изображение изделия с дизайном (PNG, по умолчанию 2000 px по большей стороне) */
export async function mockupPNG(doc, product, sideId, size = 2000, background = '#ffffff') {
  const side = product.sides.find((s) => s.id === sideId);
  const k = size / Math.max(side.width, side.height);
  const c = await rasterize(await mockupSVG(doc, product, sideId), side.width * k, side.height * k, background);
  return toBlob(c);
}

/** Маленькая картинка для списка проектов */
export async function thumbnail(doc, product, sideId) {
  if (product.preview?.type === 'mug') {
    const { renderMug } = await import('../editor/mug.js');
    const canvas = await renderMug(doc, product, { view: 'right', hot: true, scale: 2 });
    return canvas.toDataURL('image/webp', 0.8);
  }
  const side = product.sides.find((s) => s.id === sideId) || product.sides[0];
  const k = 240 / Math.max(side.width, side.height);
  const c = await rasterize(await mockupSVG(doc, product, side.id), side.width * k, side.height * k, '#f7f1e3');
  return c.toDataURL('image/webp', 0.8);
}

export const fileBase = (product, side, area) =>
  ['msuvenirov', product.id, side?.id, area?.id].filter(Boolean).join('_');
