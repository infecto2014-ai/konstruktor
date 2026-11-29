import { garment, workshopColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'tshirt', body: [832,752], fabric: [16,16,800,720],
  chest: [134,300,400], back: [115,300,400], neck: [55,80,40], sleeve: [360,392,91,169,90,90],
});

export default {
  id: 'tshirt',
  title: 'Футболка',
  measurementNote: 'Раскладка для размера M (52 × 72 см). Размер нанесения сохраняется при смене размера одежды. Мастер сверит положение по швам и зону рукава 9 × 9 см.',
  category: 'apparel',
  colors: workshopColors,
  defaultColor: 'white',
  sizes: SIZES,
  // Футболка унисекс по прайсу: 750 / 650 / 550 ₽; печать DTF считается отдельно по формату.
  price: { tiers: [1, 5, 20], base: [750, 650, 550], print: 'dtf' },
  sides,
};
