import { garment, pickColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'sweatshirt', body: [900,730], fabric: [16,16,868,698],
  chest: [124,300,380], back: [118,300,400], neck: [66,80,40], sleeve: [228,716,47,154,80,360],
});

export default {
  id: 'sweatshirt',
  title: 'Свитшот',
  measurementNote: 'Зоны ориентировочные. Мастер сверит отступы и ширину рукава 8 см на выбранном размере.',
  category: 'apparel',
  colors: pickColors('white', 'black', 'melange', 'navy', 'bottle', 'beige', 'sky'),
  defaultColor: 'melange',
  sizes: SIZES,
  // В прайсе сайта свитшота нет — цену уточняет менеджер.
  price: null,
  sides,
};
