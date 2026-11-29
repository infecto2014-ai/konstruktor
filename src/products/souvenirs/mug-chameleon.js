// Кружка-хамелеон 330 мл: чёрная глянцевая, рисунок проявляется от горячего напитка.
import { wrapSide, mugBody, mugPreview } from './_mug.js';

const BLACK = '#1d1d1f';

export default {
  id: 'mug-chameleon',
  title: 'Кружка-хамелеон',
  measurementNote: '330 мл, диаметр 8,2 см. Высоту корпуса 9,5 см, зону 20 × 8,5 см и отступы у ручки мастер сверит с партией.',
  category: 'souvenirs',
  chameleon: true,
  colors: null, // чёрная
  defaultColor: null,
  sizes: null,
  price: { tiers: [1, 5, 10, 50, 200], base: [1100, 980, 890, 815, 650], print: 'included' },
  sides: [wrapSide({ body: '#ffffff', dark: false })],
  // hot = false: корпус чёрный (рисунок скрыт — его закрывает редактор); hot = true: корпус белеет.
  preview: mugPreview(({ hot } = {}) =>
    mugBody({ body: hot ? '#ffffff' : BLACK, handle: BLACK })),
};
