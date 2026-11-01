// Общие помощники для рисования макетов изделий.
// Все координаты — в миллиметрах, начало — левый верхний угол вида.

/** Округление до 0,1 мм. */
export const r = (n) => Math.round(n * 10) / 10;

/** Цвет деталей (швы, складки) поверх изделия: белый на тёмном, чёрный на светлом. */
export const ink = (dark, a) => {
  const v = String(a).replace(/^0\./, '.');
  return dark ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${v})`;
};

/**
 * Путь из команд, где x отсчитывается от оси симметрии cx.
 * cmds: [['M',x,y], ['L',x,y], ['Q',x1,y1,x,y], ['C',x1,y1,x2,y2,x,y], ['Z']]
 * s = 1 — правая половина, s = -1 — зеркальная левая.
 */
export function rel(cx, cmds, s = 1) {
  return cmds
    .map(([c, ...v]) => c + v.map((n, i) => r(i % 2 ? n : cx + s * n)).join(' '))
    .join('');
}

/** Та же линия на обеих половинах (для симметричных швов и складок). */
export const pair = (cx, cmds) => rel(cx, cmds, 1) + rel(cx, cmds, -1);

/**
 * Замкнутый симметричный контур по правой половине.
 * start — точка на оси [0, y]; segs — сегменты L/Q/C, последний заканчивается на оси.
 */
export function symOutline(cx, start, segs) {
  const ends = [start, ...segs.map((s) => s.slice(-2))];
  let d = `M${r(cx + start[0])} ${r(start[1])}` + rel(cx, segs, 1);
  for (let i = segs.length - 1; i >= 0; i--) {
    const [c, ...v] = segs[i];
    const p0 = ends[i];
    const nv = c === 'L' ? p0 : c === 'Q' ? [v[0], v[1], ...p0] : [v[2], v[3], v[0], v[1], ...p0];
    d += rel(cx, [[c, ...nv]], -1);
  }
  return d + 'Z';
}

/**
 * Плавная кривая через точки (сплайн Катмулла — Рома): сегменты C от pts[0] до последней точки.
 * Без команды M — удобно для symOutline и rel. before/after задают касательные на концах.
 */
export function chain(pts, before, after, k = 1) {
  const P = [before || pts[0], ...pts, after || pts[pts.length - 1]];
  const out = [];
  for (let i = 1; i < P.length - 2; i++) {
    const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    out.push(['C', b[0] + ((c[0] - a[0]) / 6) * k, b[1] + ((c[1] - a[1]) / 6) * k, c[0] - ((d[0] - b[0]) / 6) * k, c[1] - ((d[1] - b[1]) / 6) * k, c[0], c[1]]);
  }
  return out;
}

/** Абсолютный путь из сегментов: M p0 и сегменты. */
export const path = (p0, segs) => `M${r(p0[0])} ${r(p0[1])}` + segs.map(([c, ...v]) => c + v.map(r).join(' ')).join('');

/** Атрибуты обводки (заливка «none» и скругления задаёт обёртка G). */
export const st = (color, w, extra = '') => `stroke="${color}" stroke-width="${w}"${extra}`;

/** Обёртка для слоя over: общие атрибуты линий один раз на группу. */
export const G = (s) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;

/** Прямоугольная зона печати. */
export const area = (id, title, x, y, w, h, more = {}) => ({
  id, title, x: r(x), y: r(y), w, h, rotate: 0, shape: 'rect', radius: 0, bleed: 0, safe: 0, ...more,
});

