import { area } from '../_lib.js';
import { photo } from '../_photo.js';

function side(id, title) {
  return {
    id, title, width: 70, height: 95,
    mockup: ({ color } = {}) => photo('keychain', [9,4,52,82], color, id === 'back'),
    areas: [area(id, title, 10, 35, 50, 50, { shape: 'ellipse', safe: 2 })],
  };
}

export default {
  id: 'keychain',
  title: 'Брелок',
  measurementNote: 'Диаметр вставки 5 см и поле 2 мм взяты из первого конструктора. Мастер сверит их с заготовкой.',
  category: 'souvenirs',
  colors: null,
  defaultColor: null,
  sizes: null,
  price: null,
  priceNote: 'Мастер рассчитает круглый брелок Ø 50 мм. В прайсе есть акриловый брелок 40 × 56 мм.',
  sides: [side('front', 'Лицевая сторона'), side('back', 'Обратная сторона')],
};
