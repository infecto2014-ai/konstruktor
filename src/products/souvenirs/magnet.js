// Магнит акриловый 105×70 мм (прозрачный акрил со вставкой на магнитной основе, от 1 шт).
import { st, G, area } from '../_lib.js';

const M = 12, W = 105, H = 70, R = 5;

export default {
  id: 'magnet',
  title: 'Магнит',
  category: 'souvenirs',
  colors: null,
  defaultColor: null,
  sizes: null,
  // Прайс: «Фотомагнит акриловый, 1 шт» — 250 ₽; акриловый 105×70 мм: 100–199 шт 160 ₽, 200–299 шт 140 ₽.
  // Дальше: 300–399 шт 120, 400–499 шт 110, от 500 шт 90 ₽ — см. table. Печать включена.
  price: {
    tiers: [1, 100, 200], base: [250, 160, 140], print: 'included',
    table: { tiers: [1, 100, 200, 300, 400, 500], base: [250, 160, 140, 120, 110, 90] },
  },
  sides: [{
    id: 'front', title: 'Лицевая сторона', width: W + 2 * M, height: H + 2 * M,
    mockup() {
      const box = `x="${M}" y="${M}" width="${W}" height="${H}" rx="${R}"`;
      const under = `<rect ${box} fill="#ffffff"/>`;
      // Поверх: фаска-блик и кант толщины акрила по краю, лёгкий диагональный отблеск.
      const over =
        `<path d="M${M + 30} ${M}h34l-24 ${H}h-22z" fill="rgba(255,255,255,.12)"/>` +
        `<rect x="${M + 1.2}" y="${M + 1.2}" width="${W - 2.4}" height="${H - 2.4}" rx="${R - 1}" ${st('rgba(255,255,255,.7)', 0.6)}/>` +
        `<rect x="${M + 2.2}" y="${M + 2.2}" width="${W - 4.4}" height="${H - 4.4}" rx="${R - 1.8}" ${st('rgba(120,140,160,.3)', 0.3)}/>` +
        `<rect ${box} ${st('rgba(0,0,0,.3)', 0.4)}/>`;
      return { under, over: G(over) };
    },
    areas: [area('front', 'Лицевая сторона', M, M, W, H, { shape: 'round', radius: R, safe: 3 })],
  }],
};
