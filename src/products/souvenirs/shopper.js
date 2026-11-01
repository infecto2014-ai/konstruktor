// Шоппер 380×420 мм из хлопкового канваса, две длинные ручки шириной 25 мм.
import { r, ink, st, G, area } from '../_lib.js';

const W = 460, H = 730, BX = 40, BY = 285, BW = 380, BH = 420;
const HX = 95;   // ручки пришиты в 95 мм от боковых краёв
const TOP = -36; // высота контрольных точек дуги ручки (вершина ≈ на 50 мм)
const DASH = ' stroke-dasharray="2.6 2"';

/** Ручка: дуга от точки пришива до точки пришива. o — смещение кромки (± к центру дуги). */
const strap = (dx, dy, o = 0) => {
  const a = BX + HX + dx + o, b = BX + BW - HX + dx - o, y0 = BY + 38, t = r(TOP + dy + o * 1.3);
  return `M${a} ${y0}C${a} ${t} ${b} ${t} ${b} ${y0}`;
};
// Корпус с лёгким объёмом: бока чуть выгнуты, дно провисает.
const BODY = `M${BX} ${BY + 2}Q${BX + BW / 2} ${BY - 2} ${BX + BW} ${BY + 2}Q${BX + BW + 4} ${BY + 210} ${BX + BW + 1} ${BY + BH}` +
  `Q${BX + BW / 2} ${BY + BH + 5} ${BX - 1} ${BY + BH}Q${BX - 4} ${BY + 210} ${BX} ${BY + 2}Z`;

function blob(url, x, y, rx, ry, a, rot = 0) {
  return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''} fill="url(#${url})" opacity="${a}"/>`;
}

function side(id, title) {
  return {
    id, title, width: W, height: H,
    mockup({ color, isDark }) {
      const c = (a) => ink(isDark, a);
      const pre = `shopper-${id}-${isDark ? 'd' : 'l'}`;
      const k = isDark ? 2.2 : 1;
      const stop = (o, a, col = '#000') => `<stop offset="${o}" stop-color="${col}" stop-opacity="${a}"/>`;
      const e = isDark ? 0.3 : 0.12;
      const defs = `<defs><linearGradient id="${pre}-side" gradientUnits="userSpaceOnUse" x1="${BX}" y1="0" x2="${BX + BW}" y2="0">` +
        stop(0, e) + stop(0.12, r(e * 30) / 100) + stop(0.35, 0) + stop(0.65, 0) + stop(0.88, r(e * 30) / 100) + stop(1, e) +
        `</linearGradient><radialGradient id="${pre}-soft">${stop(0, 1)}${stop(0.55, 0.45)}${stop(1, 0)}</radialGradient>` +
        `<radialGradient id="${pre}-hi">${stop(0, 1, '#fff')}${stop(1, 0, '#fff')}</radialGradient></defs>`;
      const back = strap(12, -10), front = strap(0, 0);
      const band = (d, shade) =>
        `<path d="${d}" fill="none" stroke="${c(0.3)}" stroke-width="26"/>` +
        `<path d="${d}" fill="none" stroke="${color}" stroke-width="24.4"/>` +
        (shade ? `<path d="${d}" fill="none" stroke="rgba(0,0,0,${isDark ? 0.35 : 0.12})" stroke-width="24.4"/>` : '');
      const under = defs + band(back, true) + `<path d="${BODY}" fill="${color}"/>` + band(front, false);

      // Объём: боковое затенение, мягкие заломы под ручками и у дна, блик по центру.
      const xs = [BX + HX, BX + BW - HX];
      let soft = `<path d="${BODY}" fill="url(#${pre}-side)"/>`;
      for (const x of xs) soft += blob(`${pre}-soft`, x, BY + 105, 6, 64, r(0.05 * k * 100) / 100);
      soft += blob(`${pre}-soft`, BX + 22, BY + BH - 30, 14, 40, r(0.1 * k * 100) / 100, -18) +
        blob(`${pre}-soft`, BX + BW - 22, BY + BH - 30, 14, 40, r(0.1 * k * 100) / 100, 18) +
        blob(`${pre}-soft`, BX + BW / 2, BY + 34, 185, 6, r(0.09 * k * 100) / 100) +
        blob(`${pre}-soft`, BX + BW / 2, BY + BH - 6, 180, 7, r(0.07 * k * 100) / 100);
      const hi = blob(`${pre}-hi`, BX + BW / 2, BY + 220, 120, 190, isDark ? 0.06 : 0.25);

      // Строчки: подгибка верха (двойная), кромки ручек, крепление «коробочкой с крестом», боковые швы.
      const boxes = xs.map((x) => `M${x - 10} ${BY + 8}h20v24h-20zM${x - 10} ${BY + 8}l20 24M${x + 10} ${BY + 8}l-20 24`).join('');
      const lines =
        `<path d="M${BX + 3} ${BY + 22}Q${BX + BW / 2} ${BY + 19} ${BX + BW - 3} ${BY + 22}M${BX + 3} ${BY + 26}Q${BX + BW / 2} ${BY + 23} ${BX + BW - 3} ${BY + 26}" ${st(c(0.32), 0.7, DASH)}/>` +
        `<path d="M${BX + 1} ${BY + 30}Q${BX + BW / 2} ${BY + 27} ${BX + BW - 1} ${BY + 30}" ${st(c(0.1), 1.6)}/>` +
        `<path d="${strap(0, 0, 8.5)}${strap(0, 0, -8.5)}" ${st(c(0.3), 0.6, DASH)}/>` +
        `<path d="${boxes}" ${st(c(0.3), 0.7)}/>` +
        `<path d="M${BX + 5} ${BY + 34}Q${BX + 2} ${BY + 210} ${BX + 4} ${BY + BH - 4}M${BX + BW - 5} ${BY + 34}Q${BX + BW - 2} ${BY + 210} ${BX + BW - 4} ${BY + BH - 4}" ${st(c(0.14), 0.6, DASH)}/>` +
        `<path d="${BODY}" ${st(c(0.26), 1)}/>`;
      return { under, over: `<g style="mix-blend-mode:multiply">${soft}</g>${hi}${G(lines)}` };
    },
    areas: [area(id, 'Макет', BX + (BW - 280) / 2, BY + 60, 280, 300)],
  };
}

export default {
  id: 'shopper',
  title: 'Шоппер',
  category: 'souvenirs',
  colors: [
    { id: 'natural', name: 'натуральный', hex: '#efe6d2' },
    { id: 'white', name: 'белый', hex: '#ffffff' },
    { id: 'black', name: 'чёрный', hex: '#1d1d1f' },
  ],
  defaultColor: 'natural',
  sizes: null,
  // Шоппер по прайсу: 450 / 350 / 250 ₽; печать DTF считается отдельно (до А4).
  price: { tiers: [1, 5, 20], base: [450, 350, 250], print: 'dtf' },
  sides: [side('front', 'Спереди'), side('back', 'Сзади')],
};
