// Шаблоны дизайнов: build(area) → готовые элементы в мм внутри области.
// Каждый шаблон нарисован в своей условной рамке (bw×bh единиц) с центром
// в (0,0) и вписывается в любую область: грудь футболки, кружку, худи.
// side/area проставляет редактор, tbox у надписей измеряется после вставки.

import { round } from '../core/util.js';
import { createText } from './text.js';
import { createShape, SHAPES } from './shapes.js';

export const TEMPLATE_GROUPS = [
  { id: 'holidays', title: 'Праздники' },
  { id: 'family', title: 'Семья' },
  { id: 'love', title: 'Любовь' },
  { id: 'city', title: 'Город' },
  { id: 'sport', title: 'Спорт' },
  { id: 'humor', title: 'Юмор' },
  { id: 'company', title: 'Компания' },
];

const C = { ink: '#16141b', pink: '#e5007d', blue: '#00a0dc', yellow: '#ffd21f', white: '#ffffff' };

// Средняя ширина знака, доля кегля — оценка до измерения в браузере
const EM = {
  Unbounded: 0.92, 'Russo One': 0.71, 'Dela Gothic One': 0.9, 'Rubik Mono One': 0.87, Montserrat: 0.67,
  'Great Vibes': 0.42, Pacifico: 0.55, Lobster: 0.51, Caveat: 0.43, 'Press Start 2P': 1, 'Playfair Display': 0.62,
  'Rubik Bubbles': 0.72, Oswald: 0.5,
};
const ASC = 0.95, DESC = 0.27; // ячейка строки над/под базовой линией, доля кегля

/** Масштаб и центр условной рамки bw×bh в области (поле 6%) */
function fit(area, bw, bh) {
  const u = Math.min(area.w / bw, area.h / bh) * 0.94;
  return { u, X: (x) => area.w / 2 + x * u, Y: (y) => area.h / 2 + y * u };
}

const emOf = (o) => (EM[o.font] || 0.62) + (o.spacing || 0);

function textEl(area, L, s, o, size) {
  const e = createText(area, { text: s, size: 10, weight: o.weight || 400, font: o.font, fill: o.fill || C.ink,
    stroke: o.stroke || C.white, spacing: o.spacing || 0, italic: !!o.italic, curve: o.curve || 0 });
  e.size = round(size * L.u, 2);
  e.strokeWidth = round((o.strokeWidth || 0) * L.u, 2);
  e.shadow = o.shadow ? { dx: round(o.shadow.dx * L.u, 2), dy: round(o.shadow.dy * L.u, 2), color: o.shadow.color, opacity: o.shadow.opacity ?? 1, blur: 0 } : null;
  return e;
}

/** Прямая надпись с центром (x, y); maxW — предел ширины в единицах рамки */
function text(area, L, s, x, y, o) {
  const lines = s.split('\n');
  const n = Math.max(...lines.map((l) => l.length));
  const size = o.maxW ? Math.min(o.size, o.maxW / (n * emOf(o))) : o.size;
  const e = textEl(area, L, s, o, size);
  Object.assign(e, { x: round(L.X(x), 2), y: round(L.Y(y), 2), w: round(n * emOf(o) * e.size, 2), h: round(lines.length * 1.2 * e.size, 2) });
  return e;
}

/**
 * Надпись по дуге окружности радиуса R (базовая линия) с центром (cx, cy):
 * side 'top' — аркой сверху, 'bottom' — улыбкой снизу. Кривизна подбирается
 * так, чтобы радиус дуги совпал с R; позиция — центр габаритов надписи.
 */
function arcText(area, L, s, cx, cy, R, side, o) {
  const top = side === 'top';
  const lineW = s.length * emOf(o) * o.size;
  const k = Math.min(1, (0.97 * 2 * Math.PI * R) / lineW); // не больше полного круга
  const size = o.size * k, lw = lineW * k;
  const curve = round(Math.min(100, (100 * lw) / (2 * Math.PI * R)), 2);
  // габариты кольцевого сектора, который займёт надпись
  const half = lw / R / 2;
  const r1 = top ? R - DESC * size : R - ASC * size, r2 = top ? R + ASC * size : R + DESC * size;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i <= 24; i++) {
    const t = -half + (2 * half * i) / 24;
    for (const r of [r1, r2]) {
      const px = r * Math.sin(t), py = (top ? -1 : 1) * r * Math.cos(t);
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
  }
  const e = textEl(area, L, s, { ...o, curve: top ? curve : -curve }, size);
  e.lineW = round(lw * L.u, 3);
  Object.assign(e, { x: round(L.X(cx + (x0 + x1) / 2), 2), y: round(L.Y(cy + (y0 + y1) / 2), 2), w: round((x1 - x0) * L.u, 2), h: round((y1 - y0) * L.u, 2) });
  return e;
}

// Запасные фигуры, если библиотека ещё не знает нужный вид
const FALLBACK = { burst: 'star', sparkle: 'star', crown: 'star', ring: 'ellipse', seal: 'star', 'circle-badge': 'ellipse', wave: 'line', ribbon: 'rect' };
const known = (k) => SHAPES.some((s) => s.kind === k);
// линии рисуются обводкой (stroke), остальные фигуры — заливкой
const LINES = new Set(['line', 'dashed', 'dotted', 'wave', 'curve', 'arrow', 'arrow2', 'chevron']);

/** Фигура с центром (x, y) и размером w×h в единицах рамки; o.fill — цвет и для линий */
function shape(area, L, kind, x, y, w, h, o = {}) {
  const k = known(kind) ? kind : known(FALLBACK[kind]) ? FALLBACK[kind] : 'ellipse';
  const e = createShape(k, area);
  const line = LINES.has(k) || !!SHAPES.find((s) => s.kind === k)?.line;
  Object.assign(e, {
    x: round(L.X(x), 2), y: round(L.Y(y), 2), w: round(w * L.u, 2), h: k === 'line' ? e.h : round(h * L.u, 2),
    rotation: o.rotation || 0,
    fill: line ? 'none' : o.fill ?? C.pink,
    stroke: o.stroke ?? (line ? o.fill || C.ink : 'none'),
    strokeWidth: round((o.strokeWidth ?? (line ? 1.5 : 0)) * L.u, 2),
  });
  if (o.points) e.points = o.points;
  if (k !== kind && kind === 'burst') e.points = 12;
  if (k !== kind && kind === 'sparkle') e.points = 4;
  if (k !== kind && kind === 'ring') Object.assign(e, { stroke: o.fill ?? C.pink, fill: 'none', strokeWidth: round((o.ring || 3) * L.u, 2) });
  return e;
}

const sh = (d, color = C.ink) => ({ dx: d, dy: d, color, opacity: 1 });

export const TEMPLATES = [
  {
    id: 'best-dad', group: 'family', title: 'Лучший папа',
    build(a) {
      const L = fit(a, 100, 100);
      return [
        shape(a, L, 'crown', 0, -33, 30, 20, { fill: C.yellow }),
        text(a, L, 'ЛУЧШИЙ', 0, -13, { font: 'Russo One', size: 11, spacing: 0.18, fill: C.ink, maxW: 90 }),
        text(a, L, 'ПАПА', 0, 10, { font: 'Dela Gothic One', size: 30, fill: C.blue, shadow: sh(1.6), maxW: 96 }),
        text(a, L, 'НА СВЕТЕ', 0, 33, { font: 'Russo One', size: 9, spacing: 0.3, fill: C.pink, maxW: 80 }),
      ];
    },
  },
  {
    id: 'best-mom', group: 'family', title: 'Лучшая мама',
    build(a) {
      const L = fit(a, 100, 96);
      return [
        shape(a, L, 'heart', 0, -4, 74, 66, { fill: C.pink }),
        text(a, L, 'Лучшая', 0, -22, { font: 'Great Vibes', size: 17, fill: C.white, maxW: 60 }),
        text(a, L, 'МАМА', 0, -1, { font: 'Unbounded', weight: 700, size: 13, fill: C.white, maxW: 46 }),
        text(a, L, 'на свете', 0, 40, { font: 'Great Vibes', size: 14, fill: C.ink, maxW: 80 }),
      ];
    },
  },
  {
    id: 'kld-39', group: 'city', title: 'Калининград 39',
    build(a) {
      const L = fit(a, 100, 100);
      return [
        shape(a, L, 'ellipse', 0, 0, 98, 98, { fill: C.ink }),
        shape(a, L, 'ellipse', 0, 0, 64, 64, { fill: 'none', stroke: C.yellow, strokeWidth: 1.4 }),
        arcText(a, L, 'КАЛИНИНГРАД', 0, 0, 36, 'top', { font: 'Russo One', size: 10, spacing: 0.1, fill: C.white }),
        arcText(a, L, '• ЯНТАРНЫЙ КРАЙ •', 0, 0, 42.5, 'bottom', { font: 'Russo One', size: 7, spacing: 0.12, fill: C.blue }),
        text(a, L, '39', 0, 1, { font: 'Dela Gothic One', size: 30, fill: C.yellow, maxW: 52 }),
      ];
    },
  },
  {
    id: 'baltic-sea', group: 'city', title: 'Балтийское море',
    build(a) {
      const L = fit(a, 110, 84);
      return [
        shape(a, L, 'ellipse', 30, -24, 30, 30, { fill: C.yellow }),
        text(a, L, 'Балтийское', -4, -14, { font: 'Lobster', size: 18, fill: C.ink, maxW: 96 }),
        text(a, L, 'МОРЕ', 0, 10, { font: 'Russo One', size: 24, spacing: 0.16, fill: C.blue, maxW: 100 }),
        shape(a, L, 'wave', 0, 27, 96, 8, { fill: C.blue, strokeWidth: 2 }),
        shape(a, L, 'wave', 0, 36, 80, 8, { fill: C.blue, strokeWidth: 2 }),
      ];
    },
  },
  {
    id: 'birthday', group: 'holidays', title: 'С днём рождения',
    build(a) {
      const L = fit(a, 100, 100);
      return [
        shape(a, L, 'burst', 0, 0, 96, 96, { fill: C.yellow, points: 14 }),
        text(a, L, 'С днём', 0, -12, { font: 'Pacifico', size: 15, fill: C.pink, stroke: C.white, strokeWidth: 1.2, maxW: 70 }),
        text(a, L, 'рождения!', 0, 10, { font: 'Pacifico', size: 15, fill: C.pink, stroke: C.white, strokeWidth: 1.2, maxW: 74 }),
        shape(a, L, 'sparkle', -34, -34, 10, 10, { fill: C.blue }),
        shape(a, L, 'sparkle', 36, 32, 8, 8, { fill: C.blue }),
      ];
    },
  },
  {
    id: 'graduate-2026', group: 'holidays', title: 'Выпускник 2026',
    build(a) {
      const L = fit(a, 100, 86);
      return [
        arcText(a, L, 'ВЫПУСКНИК', 0, 40, 64, 'top', { font: 'Russo One', size: 12, spacing: 0.12, fill: C.ink }),
        text(a, L, '2026', 0, 8, { font: 'Unbounded', weight: 700, size: 30, fill: C.pink, shadow: sh(1.6, C.yellow), maxW: 92 }),
        shape(a, L, 'star', -30, 32, 8, 8, { fill: C.yellow }),
        text(a, L, 'ШКОЛА · ВУЗ · НАВСЕГДА', 0, 32, { font: 'Montserrat', weight: 700, size: 4.6, spacing: 0.12, fill: C.ink, maxW: 44 }),
        shape(a, L, 'star', 30, 32, 8, 8, { fill: C.yellow }),
      ];
    },
  },
  {
    id: 'team-bride', group: 'holidays', title: 'Team невеста',
    build(a) {
      const L = fit(a, 100, 80);
      return [
        text(a, L, 'TEAM', 0, -18, { font: 'Unbounded', weight: 700, size: 15, spacing: 0.3, fill: C.ink, maxW: 90 }),
        text(a, L, 'невеста', 0, 6, { font: 'Great Vibes', size: 30, fill: C.pink, maxW: 96 }),
        shape(a, L, 'heart', 0, 30, 10, 9, { fill: C.pink }),
        shape(a, L, 'sparkle', -20, 30, 6, 6, { fill: C.yellow }),
        shape(a, L, 'sparkle', 20, 30, 6, 6, { fill: C.yellow }),
      ];
    },
  },
  {
    id: 'family-look', group: 'family', title: 'Семейный образ',
    build(a) {
      const L = fit(a, 100, 80);
      return [
        shape(a, L, 'heart', -12, -26, 10, 9, { fill: C.pink }),
        shape(a, L, 'heart', 0, -29, 13, 12, { fill: C.blue }),
        shape(a, L, 'heart', 12, -26, 10, 9, { fill: C.yellow }),
        text(a, L, 'Семья', 0, 0, { font: 'Pacifico', size: 26, fill: C.ink, maxW: 90 }),
        text(a, L, 'НАША ГЛАВНАЯ КОМАНДА', 0, 26, { font: 'Montserrat', weight: 700, size: 5.5, spacing: 0.14, fill: C.pink, maxW: 90 }),
      ];
    },
  },
  {
    id: 'sport-back', group: 'sport', title: 'Фамилия и номер (спина)',
    build(a) {
      const L = fit(a, 100, 110);
      return [
        text(a, L, 'ФАМИЛИЯ', 0, -40, { font: 'Russo One', size: 14, spacing: 0.1, fill: C.ink, maxW: 96 }),
        text(a, L, '10', 0, 10, { font: 'Russo One', size: 62, fill: C.pink, stroke: C.ink, strokeWidth: 1.6, maxW: 90 }),
      ];
    },
  },
  {
    id: 'champion', group: 'sport', title: 'Чемпион по жизни',
    build(a) {
      const L = fit(a, 100, 80);
      return [
        shape(a, L, 'star', 0, -26, 18, 18, { fill: C.yellow }),
        text(a, L, 'ЧЕМПИОН', 0, 0, { font: 'Russo One', size: 18, italic: true, spacing: 0.08, fill: C.blue, shadow: sh(1.2), maxW: 96 }),
        text(a, L, 'по жизни', 0, 22, { font: 'Caveat', weight: 700, size: 14, fill: C.pink, maxW: 60 }),
      ];
    },
  },
  {
    id: 'love', group: 'love', title: 'Love с сердцем',
    build(a) {
      const L = fit(a, 100, 92);
      return [
        shape(a, L, 'heart', 0, -6, 84, 76, { fill: C.pink }),
        text(a, L, 'LOVE', 0, -10, { font: 'Unbounded', weight: 700, size: 17, spacing: 0.06, fill: C.white, maxW: 60 }),
        text(a, L, 'навсегда', 0, 39, { font: 'Great Vibes', size: 14, fill: C.ink, maxW: 70 }),
      ];
    },
  },
  {
    id: 'coffee-first', group: 'humor', title: 'Кофе, потом всё остальное',
    build(a) {
      // на широкой кружке — в строку, на футболке — столбиком
      if (a.w / a.h > 1.6) {
        const L = fit(a, 180, 70);
        return [
          text(a, L, 'Кофе,', -48, -2, { font: 'Lobster', size: 30, fill: C.ink, maxW: 74 }),
          text(a, L, 'потом\nвсё остальное', 40, -2, { font: 'Montserrat', weight: 700, size: 9, spacing: 0.04, fill: C.pink, maxW: 90 }),
          shape(a, L, 'line', 0, 26, 150, 4, { fill: C.blue, strokeWidth: 1.4 }),
        ];
      }
      const L = fit(a, 100, 80);
      return [
        text(a, L, 'Кофе,', 0, -14, { font: 'Lobster', size: 30, fill: C.ink, maxW: 80 }),
        text(a, L, 'потом всё остальное', 0, 12, { font: 'Montserrat', weight: 700, size: 7, spacing: 0.04, fill: C.pink, maxW: 94 }),
        shape(a, L, 'line', 0, 25, 60, 4, { fill: C.blue, strokeWidth: 1.4 }),
      ];
    },
  },
  {
    id: 'dont-annoy', group: 'humor', title: 'Не беси меня',
    build(a) {
      const L = fit(a, 100, 80);
      return [
        text(a, L, 'НЕ БЕСИ', 0, -14, { font: 'Rubik Mono One', size: 13, fill: C.pink, shadow: sh(1.2), maxW: 96 }),
        text(a, L, 'МЕНЯ', 0, 6, { font: 'Rubik Mono One', size: 13, fill: C.pink, shadow: sh(1.2), maxW: 96 }),
        text(a, L, 'пожалуйста', 22, 26, { font: 'Caveat', weight: 700, size: 12, fill: C.ink, maxW: 50 }),
      ];
    },
  },
  {
    id: 'new-year', group: 'holidays', title: 'Новый год',
    build(a) {
      const L = fit(a, 100, 92);
      return [
        shape(a, L, 'sparkle', -34, -34, 12, 12, { fill: C.blue }),
        shape(a, L, 'sparkle', 36, -28, 8, 8, { fill: C.yellow }),
        text(a, L, 'С Новым', 0, -16, { font: 'Lobster', size: 18, fill: C.ink, maxW: 80 }),
        text(a, L, 'ГОДОМ!', 0, 4, { font: 'Dela Gothic One', size: 17, fill: C.pink, shadow: sh(1.2, C.yellow), maxW: 92 }),
        text(a, L, '2027', 0, 28, { font: 'Unbounded', weight: 700, size: 11, spacing: 0.3, fill: C.blue, maxW: 70 }),
        shape(a, L, 'sparkle', 34, 34, 10, 10, { fill: C.blue }),
      ];
    },
  },
  {
    id: 'corporate', group: 'company', title: 'Корпоратив',
    build(a) {
      const L = fit(a, 100, 90);
      return [
        shape(a, L, 'ellipse', 0, -24, 34, 34, { fill: C.blue }),
        text(a, L, 'ЛОГО', 0, -24, { font: 'Unbounded', weight: 700, size: 6, fill: C.white, maxW: 26 }),
        text(a, L, 'НАЗВАНИЕ\nКОМПАНИИ', 0, 12, { font: 'Unbounded', weight: 700, size: 10, fill: C.ink, maxW: 96 }),
        shape(a, L, 'line', 0, 30, 44, 4, { fill: C.pink, strokeWidth: 1.2 }),
        text(a, L, 'КОРПОРАТИВ · 2026', 0, 38, { font: 'Montserrat', weight: 700, size: 5, spacing: 0.2, fill: C.pink, maxW: 80 }),
      ];
    },
  },
];
