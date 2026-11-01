// Заявка в мастерскую: предварительная цена, сборка файлов и отправка.
// Пока сервера нет, заявка отправляется «вручную»: файлы скачиваются,
// а клиент получает контакты. Когда появится приём заявок, достаточно
// передать orderEndpoint в mountKonstruktor — уйдёт multipart POST.

import { usedAreas, designBox, printPNG, mockupPNG, fileBase } from '../export/export.js';
import { projectToBlob } from '../core/storage.js';
import { renderMug } from '../editor/mug.js';

// Цены печати DTF по формату (с сайта, раздел «Цены»), по тиражам 1–4 / 5–19 / 20+
export const DTF = [
  { name: 'А6', w: 105, h: 148, price: [600, 350, 280] },
  { name: 'А5', w: 148, h: 210, price: [600, 450, 330] },
  { name: 'А4', w: 210, h: 297, price: [800, 650, 450] },
  { name: 'А3', w: 297, h: 420, price: [1100, 900, 680] },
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
  return DTF.find((f) => a <= f.w + 1 && b <= f.h + 1) || DTF[DTF.length - 1];
}

/**
 * Предварительная стоимость. Возвращает { total, perItem, lines[], approx }
 * или null, если у изделия нет цены в конфигурации.
 */
export function estimate(doc, product, quantity = 1) {
  const p = product.price;
  if (!p || !p.base) return null;
  quantity = Math.max(quantity, product.minQty || 1);
  const ti = tierIndex(p.tiers, quantity);
  // полиграфия: если есть дизайн на обороте — цена двусторонней печати
  const duplex = p.duplex && usedAreas(doc, product).some((u) => u.side.id !== product.sides[0].id);
  const lines = [{ title: product.title + (duplex ? ', двусторонняя' : ''), price: (duplex ? p.duplex : p.base)[ti] }];
  if (p.print === 'dtf') {
    for (const { side, area } of usedAreas(doc, product)) {
      const box = designBox(doc, side.id, area);
      if (!box || !box.w) continue;
      const f = dtfFormat(box);
      lines.push({ title: `Печать: ${area.title} (${f.name})`, price: f.price[ti] });
    }
  }
  const perItem = lines.reduce((s, l) => s + l.price, 0);
  return { perItem, total: Math.round(perItem * quantity), quantity, lines, unit: p.priceUnit || null, note: product.priceNote || null, approx: true };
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
