// Кружка белая 330 мл (Ø 82 × 95 мм), сублимация по кругу.
import { wrapSide, mugBody, mugPreview } from './_mug.js';

export default {
  id: 'mug',
  title: 'Кружка',
  measurementNote: '330 мл, диаметр 8,2 см. Высоту корпуса 9,5 см, зону 20 × 8,5 см и отступы у ручки мастер сверит с партией.',
  category: 'souvenirs',
  colors: null, // белая
  defaultColor: null,
  sizes: null,
  price: { tiers: [1, 5, 10, 50, 200], base: [650, 450, 350, 315, 250], print: 'included' },
  sides: [wrapSide({ body: '#ffffff', dark: false })],
  preview: mugPreview(() =>
    mugBody({ body: '#ffffff', handle: '#ffffff' })),
};
