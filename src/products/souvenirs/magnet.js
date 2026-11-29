import { area } from '../_lib.js';
import { photo } from '../_photo.js';

function side(id, title) {
  return {
    id, title, width: 129, height: 94,
    mockup: ({ color } = {}) => photo('magnet', [10,10,109,74], color, id === 'back'),
    areas: [area(id, title, 12, 12, 105, 70, { shape: 'round', radius: 5, safe: 3 })],
  };
}

export default {
  id: 'magnet',
  title: 'Магнит',
  measurementNote: 'Корпус 10,5 × 7 см по каталогу. Поле 3 мм и скругление углов мастер сверит со вставкой.',
  category: 'souvenirs',
  colors: null,
  defaultColor: null,
  sizes: null,
  price: { tiers: [100, 200, 300, 400, 500], base: [160, 140, 120, 110, 90], print: 'included' },
  sides: [side('front', 'Лицевая сторона')],
};
