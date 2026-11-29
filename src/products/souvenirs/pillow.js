import { area } from '../_lib.js';
import { photo } from '../_photo.js';

function side(id, title) {
  return {
    id, title, width: 440, height: 440,
    mockup: ({ color } = {}) => photo('pillow', [20,20,400,400], color, id === 'back'),
    areas: [area(id, id === 'front' ? 'Лицевая сторона' : 'Обратная сторона', 40, 40, 360, 360, { shape: 'round', radius: 20 })],
  };
}

export default {
  id: 'pillow',
  title: 'Подушка',
  measurementNote: 'Размер 40 × 40 см и зона 36 × 36 см взяты из первого конструктора. Мастер сверит их с наволочкой.',
  category: 'souvenirs',
  colors: null, // белая
  defaultColor: null,
  sizes: null,
  // «Подушка с фото» — 1 450 ₽ за штуку, печать включена (скидок от тиража в прайсе нет).
  price: { tiers: [1, 5, 20], base: [1450, 1450, 1450], print: 'included' },
  sides: [side('front', 'Спереди'), side('back', 'Сзади')],
};
