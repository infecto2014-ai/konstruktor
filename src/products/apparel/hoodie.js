import { garment, workshopColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'hoodie', body: [900,850], fabric: [16,16,868,818],
  chest: [249,280,240], back: [282,300,400], neck: [230,80,36], sleeve: [228,716,45,165,80,360],
});

export default {
  id: 'hoodie',
  title: 'Худи',
  measurementNote: 'Раскладка ориентировочная. Мастер проверит отступы от капюшона и кармана и ширину рукава для выбранного размера.',
  category: 'apparel',
  colors: workshopColors,
  defaultColor: 'black',
  sizes: SIZES,
  // Худи по прайсу: 2 600 ₽ на всех тиражах; печать DTF считается отдельно по формату.
  price: { tiers: [1], base: [2600], print: 'dtf' },
  sides,
};
