import { garment, pickColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'longsleeve', body: [858,752], fabric: [16,16,826,720],
  chest: [136,300,400], back: [110,300,400], neck: [62,80,40], sleeve: [228,716,47,154,80,380],
});

export default {
  id: 'longsleeve',
  title: 'Лонгслив',
  measurementNote: 'Зоны ориентировочные. Мастер сверит отступы и ширину рукава 8 см на выбранном размере.',
  category: 'apparel',
  colors: pickColors('white', 'black', 'melange', 'navy', 'red', 'bottle'),
  defaultColor: 'white',
  sizes: SIZES,
  // В прайсе сайта лонгслива нет — цену уточняет менеджер.
  price: null,
  sides,
};
