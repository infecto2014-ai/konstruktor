// Худи: капюшон со шнурками, карман-кенгуру, спущенное плечо, резинки манжет и пояса.
import { garment, pickColors, SIZES } from './_garment.js';

const T = 290; // уровень плеча у горловины; выше стоит капюшон
const sides = garment({
  id: 'hoodie', W: 700, H: T + 718, top: T,
  neck: { half: 96, front: 0, back: 26, rib: 0 },
  hood: { h: 272, w: 140 },
  S: [228, 56], A: [182, 210],
  side: [[202, 330], [200, 480], [206, 632]],
  hem: { rib: 64, in: 8 },
  sleeve: {
    angle: 8, len: 456,
    rows: [[0, 0, 0], [0.07, 0, 126], [0.34, 3, 116], [0.6, 6, 108], [0.86, 8, 104]],
    cuff: { t: 0.875, w: 72 },
  },
  pocket: { top: 404, half: 116, sideX: 176 },
  areas: {
    chest: { y: 124, w: 280, h: 240 },
    back: { y: 100, w: 300, h: 400 },
    neck: { y: 46, w: 80, h: 36 },
    sleeve: { w: 80, h: 360, dy: 82 },
  },
  profile: {
    W: 380, D: 128, len: 696,
    neck: { front: [-58, 60], back: [42, 8], rib: 0 },
    arm: { y: 192, top: 44, end: 656, bicep: 84, wrist: 40, bend: -12 },
  },
});

export default {
  id: 'hoodie',
  title: 'Худи',
  category: 'apparel',
  colors: pickColors('white', 'black', 'melange', 'navy', 'red', 'bottle', 'beige', 'sky'),
  defaultColor: 'black',
  sizes: SIZES,
  // Худи по прайсу: «от 2 000 ₽» на всех тиражах; печать DTF считается отдельно по формату.
  price: { tiers: [1, 5, 20], base: [2000, 2000, 2000], print: 'dtf' },
  sides,
};
