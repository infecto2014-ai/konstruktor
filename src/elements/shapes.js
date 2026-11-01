// Фигуры, линии, значки и бейджи. Каждая рисуется в рамке w×h с центром в (0,0).
// Геометрия — в library.js (shapePath), здесь — создание элемента и разметка.

import { uid, round } from '../core/util.js';
import { LIBRARY, EVENODD, shapePath } from './library.js';

const r1 = (v) => round(v, 2);
const BY_KIND = new Map(LIBRARY.map((s) => [s.kind, s]));
const THIN = new Set(['line', 'dashed', 'dotted']);
const isLine = (kind) => !!BY_KIND.get(kind)?.line;
const has = (c) => c && c !== 'none';

/** Каталог для панели (обратная совместимость) */
export const SHAPES = LIBRARY;

export function createShape(kind, area) {
  const s = BY_KIND.get(kind) || LIBRARY[0];
  kind = s.kind;
  const k = Math.min(1, (Math.min(area.w, area.h) * 0.5) / Math.max(s.w, s.h));
  const line = !!s.line, w = s.w * k, h = THIN.has(kind) ? 4 : s.h * k;
  return {
    id: uid(),
    type: 'shape',
    kind,
    x: area.w / 2,
    y: area.h / 2,
    w,
    h,
    rotation: 0,
    opacity: 1,
    fill: line ? 'none' : s.group === 'icons' ? '#16141b' : '#e5007d',
    stroke: line ? '#16141b' : 'none',
    strokeWidth: line ? 2 : 0,
    radius: kind === 'rounded' ? r1(Math.min(w, h) * 0.2) : 0,
    points: 5,
    sides: 6,
  };
}

// старая залитая стрелка-блок (проекты прошлой версии: fill есть, обводки нет)
function blockArrow(w, h) {
  const x0 = -w / 2, x1 = w / 2, head = Math.min(w * 0.45, h * 0.9), sh = h * 0.18;
  return `M${r1(x0)},${r1(-sh)}H${r1(x1 - head)}V${r1(-h / 2)}L${r1(x1)},0L${r1(x1 - head)},${r1(h / 2)}V${r1(sh)}H${r1(x0)}Z`;
}

/** Путь линии обводкой; штрихи пропорциональны толщине */
function strokePath(kind, d, color, sw) {
  const dash = kind === 'dashed' ? ` stroke-dasharray="${r1(sw * 2)} ${r1(sw * 3)}"` : kind === 'dotted' ? ` stroke-dasharray="0 ${r1(sw * 2)}"` : '';
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${r1(sw)}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
}

/** Разметка фигуры (без внешней трансформации) */
export function shapeMarkup(e) {
  const { w, h, kind } = e;
  if (!(w > 0) || !(h > 0)) return '';
  const fill = has(e.fill) ? e.fill : 'none';
  const sw = e.strokeWidth > 0 && has(e.stroke) ? e.strokeWidth : 0;
  if (kind === 'arrow' && !sw && fill !== 'none') return `<path d="${blockArrow(w, h)}" fill="${fill}"/>`;
  if (isLine(kind)) {
    // прозрачная подложка — чтобы тонкую линию было легко схватить
    const hh = Math.max(h, 4);
    const color = has(e.stroke) ? e.stroke : fill !== 'none' ? fill : '#16141b';
    return `<rect x="${r1(-w / 2)}" y="${r1(-hh / 2)}" width="${r1(w)}" height="${r1(hh)}" fill="transparent" data-hit="1"/>` +
      strokePath(kind, shapePath(kind, w, h, e), color, Math.max(0.2, e.strokeWidth || 1));
  }
  const st = sw ? ` stroke="${e.stroke}" stroke-width="${r1(sw)}" stroke-linejoin="round"` : '';
  const eo = EVENODD.has(kind) ? ' fill-rule="evenodd"' : '';
  return `<path d="${shapePath(kind, w, h, e)}" fill="${fill}"${eo}${st}/>`;
}

/** Иконка фигуры для панели (24×24) */
export function shapeIcon(kind) {
  const s = BY_KIND.get(kind) || LIBRARY[0];
  const k = 20 / Math.max(s.w, s.h);
  let w = s.w * k, h = s.h * k, body;
  if (s.line) {
    if (THIN.has(s.kind)) h = 4;
    else if (h < 9 && w > h) h = 9;
    body = strokePath(s.kind, shapePath(s.kind, w, h, {}), 'currentColor', 2);
  } else {
    body = `<path d="${shapePath(s.kind, w, h, {})}" fill="currentColor"${EVENODD.has(s.kind) ? ' fill-rule="evenodd"' : ''}/>`;
  }
  return `<svg viewBox="-12 -12 24 24" width="28" height="28" aria-hidden="true">${body}</svg>`;
}
