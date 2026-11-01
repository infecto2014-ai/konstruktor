// Общая геометрия кружки 330 мл: Ø 82 мм, высота 95 мм, длина окружности ≈ 258 мм.
import { r, ink, st, G, area } from '../_lib.js';

export const D = 82, HGT = 95, CIRC = 258;
const M = 10;            // поля вида развёртки
const HANDLE = 40;       // зона ручки (по 20 мм с каждого края развёртки)
const AW = 200, AH = 85; // зона печати
const AX = M + HANDLE / 2 + (CIRC - HANDLE - AW) / 2;

/** Штриховка прямоугольника линиями под 45°. */
function hatch(x0, y0, w, h, step) {
  let d = '';
  for (let k = step; k < w + h; k += step) {
    const ax = x0 + Math.max(0, k - h), ay = y0 + Math.min(k, h);
    const bx = x0 + Math.min(k, w), by = y0 + Math.max(0, k - w);
    d += `M${r(ax)} ${r(ay)}L${r(bx)} ${r(by)}`;
  }
  return d;
}

/** Вид «Развёртка»: плоская поверхность кружки, ручка на шве (по краям). */
export function wrapSide({ body, dark }) {
  const W = CIRC + 2 * M, H = HGT + 2 * M;
  return {
    id: 'wrap', title: 'Развёртка', width: W, height: H,
    mockup() {
      const c = (a) => ink(dark, a);
      const zones = [[M, M + HANDLE / 2], [M + CIRC - HANDLE / 2, M + CIRC]];
      let over = '';
      for (const [x0, x1] of zones) {
        over += `<rect x="${x0}" y="${M}" width="${x1 - x0}" height="${HGT}" fill="${c(0.05)}"/>`;
        over += `<path d="${hatch(x0, M, x1 - x0, HGT, 6)}" ${st(c(0.14), 0.4)}/>`;
      }
      // Значок ручки в каждой полосе.
      const gy = M + HGT / 2;
      over += `<path d="M${M + 5} ${gy - 11}C${M + 17} ${gy - 11} ${M + 17} ${gy + 11} ${M + 5} ${gy + 11}M${M + CIRC - 5} ${gy - 11}C${M + CIRC - 17} ${gy - 11} ${M + CIRC - 17} ${gy + 11} ${M + CIRC - 5} ${gy + 11}" ${st(c(0.45), 2.4)}/>`;
      over += `<path d="M${M + HANDLE / 2} ${M}V${M + HGT}M${M + CIRC - HANDLE / 2} ${M}V${M + HGT}" ${st(c(0.3), 0.4, ' stroke-dasharray="2 1.5"')}/>`;
      over += `<rect x="${M}" y="${M}" width="${CIRC}" height="${HGT}" rx="1.5" ${st(c(0.25), 0.4)}/>`;
      return { under: `<rect x="${M}" y="${M}" width="${CIRC}" height="${HGT}" rx="1.5" fill="${body}"/>`, over: G(over) };
    },
    areas: [area('wrap', 'Вокруг кружки', AX, M + (HGT - AH) / 2, AW, AH)],
  };
}

/**
 * Вид кружки спереди для превью «на кружке».
 * opts: body — цвет корпуса, handle — цвет ручки, inner — цвет внутри, dark — тёмные блики, gloss — сила глянца.
 */
export function mugBody({ body, handle, inner, dark, gloss = 1 }) {
  const x = 18, y = 14, W = 140, H = 122, rx = D / 2, ry = 4.5, cxm = x + rx;
  const c = (a) => ink(dark, a);
  const hp = `M${x + D - 1} 27C${x + D + 18} 25 ${x + D + 31} 37 ${x + D + 30} 56C${x + D + 29} 75 ${x + D + 16} 89 ${x + D - 1} 88L${x + D - 1} 80C${x + D + 11} 80 ${x + D + 21} 70 ${x + D + 22} 56C${x + D + 23} 42 ${x + D + 13} 34 ${x + D - 1} 35Z`;
  const bp = `M${x} ${y}V${y + HGT}A${rx} ${ry} 0 0 0 ${x + D} ${y + HGT}V${y}A${rx} ${ry} 0 0 0 ${x} ${y}Z`;
  const under =
    `<path d="${hp}" fill="${handle}"/>` +
    `<path d="${bp}" fill="${body}"/>` +
    `<ellipse cx="${cxm}" cy="${y}" rx="${rx}" ry="${ry}" fill="${inner}"/>` +
    `<ellipse cx="${cxm}" cy="${y + 0.6}" rx="${rx - 2.4}" ry="${ry - 1}" fill="rgba(0,0,0,.16)"/>`;
  // Мягкие вертикальные полосы — объём цилиндра; блик слева.
  const band = (bx, w, fill) => `<rect x="${bx}" y="${y}" width="${w}" height="${HGT}" fill="${fill}"/>`;
  const over =
    band(x, 4, 'rgba(0,0,0,.06)') + band(x + D - 12, 6, 'rgba(0,0,0,.04)') + band(x + D - 6, 6, 'rgba(0,0,0,.09)') +
    band(x + 10, 4, `rgba(255,255,255,${0.35 * gloss})`) + band(x + 14, 3, `rgba(255,255,255,${0.15 * gloss})`) +
    `<ellipse cx="${cxm}" cy="${y}" rx="${rx - 1.2}" ry="${ry - 0.6}" ${st(`rgba(255,255,255,${0.5 * gloss})`, 0.5)}/>` +
    `<path d="${bp}" ${st(c(0.22), 0.5)}/><path d="${hp}" ${st(c(0.22), 0.5)}/>` +
    `<ellipse cx="${cxm}" cy="${y}" rx="${rx}" ry="${ry}" ${st(c(0.22), 0.5)}/>`;
  return { width: W, height: H, under, over: G(over), face: { x, y, w: D, h: HGT } };
}

/** Параметры превью: смещения отсчитываются от левого края развёртки. */
export const mugPreview = (body) => ({
  type: 'mug', diameter: D, height: HGT, circumference: CIRC,
  areaId: 'wrap', areaOffset: AX - M, handleAt: 0, body,
});
