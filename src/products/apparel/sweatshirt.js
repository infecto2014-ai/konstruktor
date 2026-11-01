// Свитшот: свободный крой, спущенное плечо, резинки ворота, манжет и низа.
import { garment, pickColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'sweatshirt', W: 690, H: 732, top: 24,
  neck: { half: 90, front: 66, back: 20, rib: 22 },
  S: [226, 54], A: [180, 206],
  side: [[200, 330], [198, 480], [204, 628]],
  hem: { rib: 62, in: 8 },
  sleeve: {
    angle: 8, len: 452,
    rows: [[0, 0, 0], [0.07, 0, 124], [0.34, 3, 114], [0.6, 6, 106], [0.86, 8, 102]],
    cuff: { t: 0.875, w: 70 },
  },
  areas: {
    chest: { y: 100, w: 300, h: 380 },
    back: { y: 94, w: 300, h: 400 },
    neck: { y: 42, w: 80, h: 40 },
    sleeve: { w: 80, h: 360, dy: 80 },
  },
  profile: {
    W: 340, D: 126, len: 690,
    neck: { front: [-58, 60], back: [42, 8], rib: 22 },
    arm: { y: 190, top: 42, end: 652, bicep: 82, wrist: 38, bend: -12 },
  },
});

export default {
  id: 'sweatshirt',
  title: 'Свитшот',
  category: 'apparel',
  colors: pickColors('white', 'black', 'melange', 'navy', 'bottle', 'beige', 'sky'),
  defaultColor: 'melange',
  sizes: SIZES,
  // В прайсе сайта свитшота нет — цену уточняет менеджер.
  price: null,
  sides,
};
