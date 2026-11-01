// Подушка 40×40 см с наволочкой под сублимацию.
import { ink, st, G, area } from '../_lib.js';

const S = 440;
// Мягкий «надутый» контур: углы чуть вытянуты, стороны прогнуты внутрь на 6 мм.
const OUT = 'M30 22Q220 34 410 22Q418 21 418 30Q406 220 418 410Q419 418 410 418Q220 406 30 418Q22 419 22 410Q34 220 22 30Q21 22 30 22Z';
const SEAM = 'M33 27Q220 38 407 27Q413 27 413 33Q402 220 413 407Q413 413 407 413Q220 402 33 413Q27 413 27 407Q38 220 27 33Q27 27 33 27Z';
const WRINKLES = 'M27 27Q52 44 66 70M413 27Q388 44 374 70M413 413Q388 396 374 370M27 413Q52 396 66 370M120 30Q140 42 170 44M320 410Q300 398 270 396';

function side(id, title, areaTitle, extra) {
  return {
    id, title, width: S, height: S,
    mockup({ color, isDark = false } = {}) {
      color = color || '#ffffff';
      const c = (a) => ink(isDark, a);
      const over =
        `<path d="${WRINKLES}" ${st(c(0.07), 2)}/>` +
        `<path d="${SEAM}" ${st(c(0.18), 0.7, ' stroke-dasharray="2.5 2"')}/>` +
        (extra ? `<path d="${extra}" ${st(c(0.2), 0.8)}/>` : '') +
        `<path d="${OUT}" ${st(c(0.28), 1.1)}/>`;
      return { under: `<path d="${OUT}" fill="${color}"/>`, over: G(over) };
    },
    areas: [area(id, areaTitle, 40, 40, 360, 360, { shape: 'round', radius: 20 })],
  };
}

export default {
  id: 'pillow',
  title: 'Подушка',
  category: 'souvenirs',
  colors: null, // белая
  defaultColor: null,
  sizes: null,
  // «Подушка с фото» — 1 450 ₽ за штуку, печать включена (скидок от тиража в прайсе нет).
  price: { tiers: [1, 5, 20], base: [1450, 1450, 1450], print: 'included' },
  sides: [side('front', 'Спереди', 'Лицевая сторона'), side('back', 'Сзади', 'Обратная сторона', 'M80 404Q220 397 360 404')],
};
