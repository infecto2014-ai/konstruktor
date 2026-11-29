// Смета 4.0 получает проект, состав нанесений и отдельный PNG каждой зоны.
// Для автономного редактора сохранён прежний маршрут скачивания файлов.

import { usedAreas, designBox, printPNG, mockupPNG, fileBase, feasibleDpi } from '../export/export.js';
import { projectToBlob } from '../core/storage.js';
import { elementLabel } from '../elements/index.js';
import { round } from '../core/util.js';
import { renderMug } from '../editor/mug.js';

// Цены печати DTF по формату (с сайта, раздел «Цены»), по тиражам 1–4 / 5–19 / 20+
export const DTF = [
  { name: 'А6', w: 100, h: 150, price: [600, 350, 280] },
  { name: 'А5', w: 150, h: 210, price: [600, 450, 330] },
  { name: 'А4', w: 210, h: 280, price: [800, 650, 450] },
  { name: 'А3', w: 280, h: 380, price: [1100, 900, 680] },
];

export const CONTACTS = {
  phone: '+7 952 114-23-50',
  email: 'msuvenirov39@yandex.ru',
  telegram: 'https://t.me/msuvenirov39zakaz',
  vk: 'https://vk.com/msuvenirov39',
};

const tierIndex = (tiers, qty) => {
  let i = 0;
  tiers.forEach((t, k) => qty >= t && (i = k));
  return i;
};

/** Формат DTF, в который помещается дизайн (с учётом поворота листа) */
export function dtfFormat(box) {
  const [a, b] = [Math.min(box.w, box.h), Math.max(box.w, box.h)];
  return DTF.find((f) => a > 0 && a <= f.w + 1e-6 && b <= f.h + 1e-6);
}

function applicationsIn(doc, sideId, area) {
  const defaultId = sideId + ':' + area.id;
  const ids = new Set(doc.elements.filter(e => !e.hidden && e.side === sideId && e.area === area.id)
    .map(e => e.placement || defaultId));
  if (doc.backgrounds[defaultId]) ids.add(defaultId);
  return [...ids].map(id => {
    const first = doc.elements.find(e => !e.hidden && e.side === sideId && e.area === area.id && (e.placement || defaultId) === id);
    return { id, name: first?.placementName || area.title, ...designBox(doc, sideId, area, id) };
  });
}

/**
 * Предварительная стоимость. Возвращает { total, perItem, lines[], approx }
 * или null, если у изделия нет цены в конфигурации.
 */
export function estimate(doc, product, quantity = 1) {
  const p = product.price;
  if (!p || !p.base) return null;
  quantity = Math.max(quantity, product.minQty || 1);
  const areas = usedAreas(doc, product);
  if (p.print === 'dtf' && quantity > 50) return null;
  if (product.preview?.type === 'mug' && quantity > 300) return null;
  if (product.id === 'magnet' && (quantity < 100 || quantity > 3000)) return null;
  if (product.id === 'pillow' && (areas.length !== 1 || quantity > 100)) return null;
  const lines = [{ title: product.title, price: p.base[tierIndex(p.tiers, quantity)] }];
  if (p.print === 'dtf') {
    if (!product.colors?.some(c => c.id === doc.color && !c.legacy)) return null;
    if (!['white','black'].includes(doc.color) && quantity < (product.id === 'shopper' ? 10 : 5)) return null;
    const prints = [];
    for (const { side, area } of areas) {
      for (const box of applicationsIn(doc, side.id, area)) {
        const f = dtfFormat(box);
        if (!f || (product.id === 'shopper' && f === DTF[3]) ||
            (product.id === 'tshirt' && area.id.includes('sleeve') && f !== DTF[0])) return null;
        prints.push({ title: `Печать: ${area.title} (${f.name})`, price: f.price[tierIndex([1,5,20], quantity)] });
      }
    }
    if (prints.length > (product.id === 'shopper' ? 2 : 5)) return null;
    prints.sort((a,b) => b.price - a.price);
    prints.forEach((line, i) => lines.push(i ? { title: line.title + ' (−30%)', price: round(line.price * 0.7) } : line));
  }
  const perItem = lines.reduce((s, l) => s + l.price, 0);
  return { perItem, total: Math.round(perItem * quantity), quantity, lines, unit: p.priceUnit || null, note: product.priceNote || null, approx: true };
}

/** Снимок для общей сметы. Одна запись соответствует одному печатному PNG. */
export function estimatePayload(doc, product, quantity) {
  const placements = usedAreas(doc, product).map(({ side, area }) => {
    const { x, y, w, h } = designBox(doc, side.id, area);
    const dpi = feasibleDpi(area);
    const fileName = `${fileBase(product,side,area)}_${doc.id}_${dpi}dpi.png`;
    const objects = doc.elements.filter(e => !e.hidden && e.side === side.id && e.area === area.id)
      .map(e => ({
        label: e.type === 'image' ? doc.assets[e.asset]?.name || 'Изображение' : elementLabel(e),
        x: round(e.x), y: round(e.y), w: round(e.w), h: round(e.h), rotation: round(e.rotation || 0), group: e.group || null,
        placement: e.placement || (side.id + ':' + area.id),
      }));
    return { sideId: side.id, areaId: area.id, sideTitle: side.title, areaTitle: area.title,
      x: round(x), y: round(y), w: round(w), h: round(h), zoneW: area.w, zoneH: area.h, applications: applicationsIn(doc, side.id, area), objects, fileName, dpi };
  });
  const colorName = product.colors?.find(c => c.id === doc.color)?.name || '';
  return { doc, quantity, productTitle: product.title, colorName, placements };
}

export async function estimateFiles(payload, product, onProgress) {
  const files = [];
  for (const placement of payload.placements) {
    onProgress(placement.areaTitle);
    const result = await printPNG(payload.doc, product, placement.sideId, placement.areaId);
    files.push(new File([result.blob], placement.fileName, { type: 'image/png' }));
  }
  return files;
}

/** Все файлы заявки: печатные макеты, изображения изделия, проект */
export async function buildFiles(doc, product, onProgress = () => {}) {
  const files = [];
  const used = usedAreas(doc, product);
  let i = 0;
  for (const { side, area } of used) {
    onProgress(`Печатный макет: ${area.title}`, i++ / (used.length + 2));
    const r = await printPNG(doc, product, side.id, area.id);
    files.push({ kind: 'print', name: `${fileBase(product, side, area)}_${r.dpi}dpi.png`, blob: r.blob, meta: { side: side.id, area: area.id, mm: [area.w, area.h], dpi: r.dpi } });
  }
  onProgress('Изображение изделия', i++ / (used.length + 2));
  const sides = new Set(used.map((u) => u.side.id));
  for (const s of product.sides) {
    if (!sides.has(s.id)) continue;
    files.push({ kind: 'mockup', name: `${fileBase(product, s)}_mockup.png`, blob: await mockupPNG(doc, product, s.id) });
  }
  if (product.preview?.type === 'mug' && used.length) {
    for (const view of ['right', 'left']) {
      const c = await renderMug(doc, product, { view, hot: true, scale: 8 });
      files.push({ kind: 'mockup', name: `${fileBase(product)}_mug_${view}.png`, blob: await new Promise((r) => c.toBlob(r, 'image/png')) });
    }
  }
  onProgress('Файл проекта', i / (used.length + 2));
  files.push({ kind: 'project', name: `${fileBase(product)}.msuv.json`, blob: projectToBlob(doc) });
  onProgress('Готово', 1);
  return files;
}

/** Данные заявки без файлов — то, что увидит администратор */
export function orderSummary(doc, product, form) {
  const color = product.colors?.find((c) => c.id === doc.color);
  const est = estimate(doc, product, form.quantity);
  return {
    product: { id: product.id, title: product.title },
    color: color ? color.name : null,
    size: form.size || null,
    quantity: form.quantity,
    customer: { name: form.name, contact: form.contact },
    comment: form.comment || '',
    areas: usedAreas(doc, product).map(({ side, area }) => ({ side: side.title, area: area.title, mm: [area.w, area.h] })),
    estimate: est && { perItem: est.perItem, total: est.total, unit: est.unit },
    projectId: doc.id,
    created: new Date().toISOString(),
  };
}

export function summaryText(s) {
  const lines = [
    `Заявка из конструктора: ${s.product.title}`,
    s.color && `Цвет: ${s.color}`,
    s.size && `Размер: ${s.size}`,
    `Количество: ${s.quantity}`,
    `Печать: ${s.areas.map((a) => `${a.side} — ${a.area}`).join('; ')}`,
    s.estimate && `Предварительно: ${s.estimate.total.toLocaleString('ru-RU')} ₽${s.estimate.unit ? ' (' + s.estimate.unit + ')' : ''}`,
    `Имя: ${s.customer.name}`,
    `Контакт: ${s.customer.contact}`,
    s.comment && `Комментарий: ${s.comment}`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Отправить заявку. С endpoint — POST multipart (поле order — JSON, файлы — files[]).
 * Без endpoint — возвращает { manual: true }: интерфейс скачает файлы и покажет контакты.
 */
export async function submitOrder(summary, files, endpoint) {
  if (!endpoint) return { manual: true };
  const fd = new FormData();
  fd.append('order', JSON.stringify(summary));
  for (const f of files) fd.append('files[]', f.blob, f.name);
  const r = await fetch(endpoint, { method: 'POST', body: fd });
  if (!r.ok) throw new Error('Сервер не принял заявку (' + r.status + ')');
  return { manual: false, response: await r.json().catch(() => ({})) };
}
