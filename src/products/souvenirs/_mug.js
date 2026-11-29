// Общая геометрия кружки 330 мл: Ø 82 мм, высота 95 мм, длина окружности ≈ 258 мм.
import { photo } from '../_photo.js';
import { r, ink, st, G, area } from '../_lib.js';

export const D = 82, HGT = 95, CIRC = Math.PI * D;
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
 * body — цвет корпуса, handle — цвет ручки.
 */
export function mugBody({ body, handle }) {
  // Измерение маски заготовки: корпус занимает 69,8 % ширины изображения.
  const box = [12, 12, D / 0.698, HGT];
  const base = photo('mug', box, body);
  let over = '';
  if (handle !== body) {
    // У нагретого хамелеона ручка сохраняет тёмное покрытие.
    const handleLayer = photo('mug', box, handle);
    over = '<defs><clipPath id="mug-handle"><rect x="94" y="12" width="37" height="95"/></clipPath></defs><g clip-path="url(#mug-handle)">' + handleLayer.under + '</g>';
  }
  return { width: 142, height: 119, under: base.under, over, face: { x: 12, y: 12, w: D, h: HGT } };
}

/** Параметры превью: смещения отсчитываются от левого края развёртки. */
export const mugPreview = (body) => ({
  type: 'mug', diameter: D, height: HGT, circumference: CIRC,
  areaId: 'wrap', areaOffset: AX - M, handleAt: 0, body,
});
