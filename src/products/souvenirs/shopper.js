import { workshopColors } from '../apparel/_garment.js';
import { area } from '../_lib.js';
import { photo } from '../_photo.js';

function side(id, title) {
  return {
    id, title, width: 460, height: 730,
    mockup: ({ color } = {}) => photo('shopper', [40,5,380,700], color, id === 'back'),
    areas: [area(id, 'Макет', 90, 345, 280, 300)],
  };
}

export default {
  id: 'shopper',
  title: 'Шоппер',
  measurementNote: 'Хлопковый шоппер 38 × 42 см. Предельный формат DTF по каталогу — А4. Мастер сверит поля у швов и ручек.',
  category: 'souvenirs',
  colors: [...workshopColors.filter(c => !c.legacy), { id: 'natural', name: 'натуральный', hex: '#efe6d2', legacy: true }],
  defaultColor: 'white',
  sizes: null,
  // Шоппер по прайсу: 450 / 350 / 250 ₽; печать DTF считается отдельно (до А4).
  price: { tiers: [1, 5, 20], base: [450, 350, 250], print: 'dtf' },
  sides: [side('front', 'Спереди'), side('back', 'Сзади')],
};
