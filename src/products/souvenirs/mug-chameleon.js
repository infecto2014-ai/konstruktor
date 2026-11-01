// Кружка-хамелеон 330 мл: чёрная глянцевая, рисунок проявляется от горячего напитка.
import { wrapSide, mugBody, mugPreview } from './_mug.js';

const BLACK = '#1d1d1f';

export default {
  id: 'mug-chameleon',
  title: 'Кружка-хамелеон',
  category: 'souvenirs',
  chameleon: true,
  colors: null, // чёрная
  defaultColor: null,
  sizes: null,
  // «Хамелеон»: 1–4 шт 1 100, 5–9 шт 980, 10–49 шт 890 ₽ (печать включена).
  // Дальше по прайсу: 50–199 шт 815 ₽, от 200 шт 650 ₽ — см. table.
  price: {
    tiers: [1, 5, 10], base: [1100, 980, 890], print: 'included',
    table: { tiers: [1, 5, 10, 50, 200], base: [1100, 980, 890, 815, 650] },
  },
  sides: [wrapSide({ body: BLACK, dark: true })],
  // hot = false: корпус чёрный (рисунок скрыт — его закрывает редактор); hot = true: корпус белеет.
  preview: mugPreview(({ hot } = {}) =>
    mugBody({ body: hot ? '#ffffff' : BLACK, handle: BLACK, inner: BLACK, dark: !hot, gloss: hot ? 0.8 : 0.55 })),
};
