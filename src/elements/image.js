// Изображения клиента: проверка, оптимизация, размещение, обрезка, оценка
// качества для печати. Сюда же подключаются внешние обработчики (удаление фона).

import { uid, round, blobToDataURL, loadImage } from '../core/util.js';
import { shapePath } from './library.js';

export const ACCEPT = 'image/jpeg,image/png,image/webp';
export const MAX_SIDE = 4000; // px: хватает на 300 dpi при ширине печати 33 см
const MAX_FILE = 25 * 1024 * 1024;

/**
 * Реестр обработчиков картинок. Пример подключения удаления фона:
 *   registerImageProcessor({ id: 'remove-bg', title: 'Удалить фон',
 *     run: async (blob) => fetch('/api/remove-bg', { method: 'POST', body: blob }).then(r => r.blob()) })
 * Кнопка появляется в настройках картинки автоматически.
 */
export const imageProcessors = [];
export function registerImageProcessor(p) {
  imageProcessors.push(p);
}

function hasAlpha(img) {
  const c = document.createElement('canvas');
  const s = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
  c.width = Math.max(1, Math.round(img.naturalWidth * s));
  c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

/** Файл → оптимизированный ресурс { src, w, h, name } */
export async function prepareImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Поддерживаются JPG, PNG и WEBP');
  if (file.size > MAX_FILE) throw new Error('Файл больше 25 МБ — уменьшите его, пожалуйста');
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const W = img.naturalWidth, H = img.naturalHeight;
    const scale = Math.min(1, MAX_SIDE / Math.max(W, H));
    // небольшой JPG без изменений — не пережимаем лишний раз
    if (scale === 1 && file.type === 'image/jpeg' && file.size < 4 * 1024 * 1024) {
      return { src: await blobToDataURL(file), w: W, h: H, name: file.name };
    }
    const alpha = file.type !== 'image/jpeg' && hasAlpha(img);
    const c = document.createElement('canvas');
    c.width = Math.round(W * scale);
    c.height = Math.round(H * scale);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    const type = alpha ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => c.toBlob(r, type, 0.92));
    return { src: await blobToDataURL(blob), w: c.width, h: c.height, name: file.name };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Новый элемент-картинка, вписанный в область (или в точку сброса) */
export function createImage(assetId, asset, area, at) {
  const fit = Math.min((area.w * 0.8) / asset.w, (area.h * 0.8) / asset.h);
  return {
    id: uid(),
    type: 'image',
    asset: assetId,
    x: at ? at.x : area.w / 2,
    y: at ? at.y : area.h / 2,
    w: asset.w * fit,
    h: asset.h * fit,
    rotation: 0,
    opacity: 1,
    crop: { x: 0, y: 0, w: asset.w, h: asset.h },
    filter: 'none', // id из IMAGE_FILTERS
    mask: null, // kind формы из MASKS (library.js) или null
    border: null, // { width, color } мм — рамка фото
  };
}

/** Фильтры фото — только цветовые (без размытия), одинаково в редакторе и в печати */
export const IMAGE_FILTERS = [
  { id: 'none', title: 'Без фильтра' },
  { id: 'bw', title: 'Чёрно-белый' },
  { id: 'sepia', title: 'Сепия' },
  { id: 'vivid', title: 'Сочный' },
  { id: 'warm', title: 'Тёплый' },
  { id: 'cold', title: 'Холодный' },
  { id: 'fade', title: 'Выцветший' },
  { id: 'contrast', title: 'Контраст' },
];

const matrix = (m) => `<feColorMatrix type="matrix" values="${m}"/>`;
const linear = (slope, icpt) =>
  `<feComponentTransfer>${['R', 'G', 'B'].map((c) => `<feFunc${c} type="linear" slope="${slope}" intercept="${icpt}"/>`).join('')}</feComponentTransfer>`;

const FILTER_BODY = {
  bw: '<feColorMatrix type="saturate" values="0"/>' + linear(1.08, -0.04),
  sepia: matrix('0.393 0.769 0.189 0 0 0.349 0.686 0.168 0 0 0.272 0.534 0.131 0 0 0 0 0 1 0'),
  vivid: '<feColorMatrix type="saturate" values="1.55"/>' + linear(1.1, -0.05),
  warm: matrix('1.08 0 0 0 0.03 0 1.02 0 0 0.01 0 0 0.86 0 -0.02 0 0 0 1 0'),
  cold: matrix('0.9 0 0 0 -0.02 0 1 0 0 0.01 0 0 1.12 0 0.04 0 0 0 1 0'),
  fade: '<feColorMatrix type="saturate" values="0.7"/>' + linear(0.78, 0.13),
  contrast: linear(1.35, -0.175),
};

/** Контур маски (путь с центром в 0,0) или '' — если маски нет или форма неизвестна */
function maskPath(e) {
  if (!e.mask) return '';
  try {
    return shapePath(e.mask, e.w, e.h) || '';
  } catch {
    return '';
  }
}

/**
 * Разметка картинки. Эффекты: filter (цветовой фильтр), mask (обрезка по форме
 * из библиотеки), border { width, color } — рамка по контуру маски/прямоугольника,
 * целиком внутри габаритов. ghost (призрак обрезки) — без эффектов.
 */
export function imageMarkup(e, assets, { ghost } = {}) {
  const a = assets[e.asset];
  if (!a) return '';
  const c = ghost ? { x: 0, y: 0, w: a.w, h: a.h } : e.crop || { x: 0, y: 0, w: a.w, h: a.h };
  const fx = !ghost && FILTER_BODY[e.filter];
  const fid = 'kzf-' + e.id, mid = 'kzm-' + e.id;
  const img =
    `<svg x="${round(-e.w / 2, 3)}" y="${round(-e.h / 2, 3)}" width="${round(e.w, 3)}" height="${round(e.h, 3)}"` +
    ` viewBox="${round(c.x, 2)} ${round(c.y, 2)} ${round(c.w, 2)} ${round(c.h, 2)}" preserveAspectRatio="none" overflow="hidden">` +
    `<image href="${a.src}" width="${a.w}" height="${a.h}" preserveAspectRatio="none"${fx ? ` filter="url(#${fid})"` : ''}/></svg>`;
  if (ghost) return img;
  const d = maskPath(e);
  const bw = e.border && e.border.width > 0 ? Math.min(+e.border.width, e.w / 2, e.h / 2) : 0;
  if (!fx && !d && !bw) return img;
  let defs = '';
  if (fx) defs += `<filter id="${fid}" color-interpolation-filters="sRGB">${fx}</filter>`;
  if (d) defs += `<clipPath id="${mid}"><path d="${d}"/></clipPath>`;
  let out = `<g>${defs ? `<defs>${defs}</defs>` : ''}`;
  out += d ? `<g clip-path="url(#${mid})">${img}</g>` : img;
  if (bw) {
    const col = e.border.color || '#ffffff';
    // рамка внутри формы: двойная толщина, срезанная той же маской
    out += d
      ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${round(bw * 2, 3)}" stroke-linejoin="round" clip-path="url(#${mid})"/>`
      : `<rect x="${round(-e.w / 2 + bw / 2, 3)}" y="${round(-e.h / 2 + bw / 2, 3)}" width="${round(e.w - bw, 3)}" height="${round(e.h - bw, 3)}" fill="none" stroke="${col}" stroke-width="${round(bw, 3)}"/>`;
  }
  return out + '</g>';
}

/** Эффективное разрешение печати, dpi */
export function imageDpi(e, assets) {
  const a = assets[e.asset];
  if (!a) return 0;
  const cw = e.crop ? e.crop.w : a.w;
  return Math.round(cw / (e.w / 25.4));
}

export function dpiVerdict(dpi) {
  if (dpi >= 250) return { level: 'ok', text: 'Отличное качество для печати' };
  if (dpi >= 150) return { level: 'mid', text: 'Хорошее качество, допустимо для печати' };
  return { level: 'low', text: 'Низкое разрешение — при печати будет размыто. Уменьшите картинку или загрузите крупнее' };
}

/**
 * Обрезка в «оконной» модели: окно элемента (w×h) показывает часть картинки
 * crop (в пикселях). Масштаб картинки (мм на пиксель) при обрезке не меняется.
 * edge — какие края двигаем: {l,r,t,b} — смещения в мм в локальных осях элемента.
 */
export function applyCrop(e0, asset, d) {
  const k = e0.w / e0.crop.w; // мм на пиксель
  const c = { ...e0.crop };
  let l = c.x + (d.l || 0) / k, r = c.x + c.w + (d.r || 0) / k, t = c.y + (d.t || 0) / k, b = c.y + c.h + (d.b || 0) / k;
  const min = 4 / k; // окно не меньше 4 мм
  l = Math.max(0, Math.min(l, r - min));
  t = Math.max(0, Math.min(t, b - min));
  r = Math.min(asset.w, Math.max(r, l + min));
  b = Math.min(asset.h, Math.max(b, t + min));
  return { x: l, y: t, w: r - l, h: b - t, k };
}
