// Небольшие общие помощники без зависимостей.

export const uid = (p = 'e') => p + Math.random().toString(36).slice(2, 9);

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const round = (v, d = 2) => {
  const k = 10 ** d;
  return Math.round(v * k) / k;
};

export const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

export function debounce(fn, ms) {
  let t;
  const d = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  d.flush = (...a) => {
    clearTimeout(t);
    fn(...a);
  };
  return d;
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const SVGNS = 'http://www.w3.org/2000/svg';

/** Создать DOM-элемент: h('div', { class: 'x', onclick }, ...children) */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Яркость цвета #rrggbb → тёмный ли он */
export function isDarkColor(hex) {
  if (!hex || hex[0] !== '#') return false;
  const n = parseInt(hex.length === 4 ? hex.replace(/(\w)/g, '$1$1').slice(1) : hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
}

export const rad = (deg) => (deg * Math.PI) / 180;

/** Повернуть точку на угол (градусы) */
export function rot(x, y, deg) {
  const a = rad(deg), c = Math.cos(a), s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Габариты элемента (центр, размеры, поворот) по осям его области */
export function elementAABB(e) {
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => rot((sx * e.w) / 2, (sy * e.h) / 2, e.rotation || 0));
  const xs = pts.map((p) => p.x + e.x), ys = pts.map((p) => p.y + e.y);
  return { x: Math.min(...xs), y: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

export function unionBox(boxes) {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2) }));
}

export const blobToDataURL = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });

export const loadImage = (src) =>
  new Promise((res, rej) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Не удалось загрузить изображение'));
    i.src = src;
  });
