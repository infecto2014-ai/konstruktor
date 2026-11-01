// Брелок акриловый круглый Ø 50 мм с ушком и металлическим кольцом.
import { st, G, area } from '../_lib.js';

const W = 70, H = 95, CX = 35, CY = 60, RD = 25;   // диск
const EY = 33, ER = 7, HR = 2.3;                    // ушко и отверстие
const RY = EY - 12, RR = 12;                        // кольцо проходит через отверстие

function side(id, title) {
  return {
    id, title, width: W, height: H,
    mockup() {
      // Ушко с настоящим отверстием (evenodd), затем диск. Толщину акрила передаёт двойной кант.
      const ear = `M${CX - ER} ${EY}a${ER} ${ER} 0 1 0 ${2 * ER} 0a${ER} ${ER} 0 1 0 ${-2 * ER} 0Z` +
        `M${CX - HR} ${EY}a${HR} ${HR} 0 1 0 ${2 * HR} 0a${HR} ${HR} 0 1 0 ${-2 * HR} 0Z`;
      const under =
        `<path d="${ear}" fill="#ffffff" fill-rule="evenodd"/>` +
        `<circle cx="${CX}" cy="${CY}" r="${RD}" fill="#ffffff"/>`;
      const over =
        `<path d="M${CX - 19} ${CY - 14}A${RD - 1.4} ${RD - 1.4} 0 0 1 ${CX + 8} ${CY - 23}" ${st('rgba(255,255,255,.8)', 0.8)}/>` +
        `<circle cx="${CX}" cy="${CY}" r="${RD - 1.1}" ${st('rgba(120,140,160,.35)', 0.3)}/>` +
        `<circle cx="${CX}" cy="${CY}" r="${RD}" ${st('rgba(0,0,0,.3)', 0.4)}/>` +
        `<path d="${ear}" ${st('rgba(0,0,0,.28)', 0.4)}/>` +
        // Разъёмное кольцо: два витка и блик.
        `<circle cx="${CX}" cy="${RY}" r="${RR}" ${st('#8b9097', 1.7)}/>` +
        `<path d="M${CX - 11.2} ${RY + 2}A${RR - 0.8} ${RR - 0.8} 0 0 1 ${CX + 6} ${RY - 9.6}" ${st('#a9adb3', 1.3)}/>` +
        `<path d="M${CX - 9} ${RY - 6}A${RR} ${RR} 0 0 1 ${CX + 2} ${RY - RR}" ${st('rgba(255,255,255,.85)', 0.5)}/>`;
      return { under, over: G(over) };
    },
    areas: [area(id, title, CX - RD, CY - RD, 2 * RD, 2 * RD, { shape: 'ellipse', safe: 2 })],
  };
}

export default {
  id: 'keychain',
  title: 'Брелок',
  category: 'souvenirs',
  colors: null,
  defaultColor: null,
  sizes: null,
  // «Брелок акриловый»: 1–24 шт 150, 25–99 шт 130, 100–199 шт 65 ₽ (печать включена).
  // Дальше: 200–299 шт 60, 300–399 шт 54, 400–499 шт 49, от 500 шт 43 ₽ — см. table.
  price: {
    tiers: [1, 25, 100], base: [150, 130, 65], print: 'included',
    table: { tiers: [1, 25, 100, 200, 300, 400, 500], base: [150, 130, 65, 60, 54, 49, 43] },
  },
  sides: [side('front', 'Лицевая сторона'), side('back', 'Обратная сторона')],
};
