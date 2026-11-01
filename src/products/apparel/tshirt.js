// Футболка унисекс, короткий рукав. Размер M на манекене: корпус ≈ 390 мм в видимой ширине, длина 712 мм.
// Рукав отведён от корпуса на 30°; печать на рукаве — на отдельных видах сбоку.
import { garment, pickColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'tshirt', W: 720, H: 752, top: 24,
  neck: { half: 84, front: 76, back: 18, rib: 15 },
  S: [210, 42], A: [190, 196],
  side: [[187, 330], [189, 480], [196, 712]],
  sleeve: { angle: 30, len: 92, rows: [[0, 0, 0], [0.06, 0, 126], [0.5, 2, 122], [1, 4, 120]] },
  areas: {
    chest: { y: 112, w: 300, h: 400 },
    back: { y: 86, w: 300, h: 400 },
    neck: { y: 36, w: 80, h: 40 },
    sleeve: { w: 90, h: 90, dy: 72 },
  },
  profile: {
    W: 320, D: 116, len: 712,
    neck: { front: [-54, 64], back: [40, 6], rib: 15 },
    arm: { y: 176, top: 36, end: 238, bicep: 80 },
  },
});

export default {
  id: 'tshirt',
  title: 'Футболка',
  category: 'apparel',
  colors: pickColors('white', 'black', 'melange', 'navy', 'red', 'bottle', 'beige', 'sky'),
  defaultColor: 'white',
  sizes: SIZES,
  // Футболка унисекс по прайсу: 750 / 650 / 550 ₽; печать DTF считается отдельно по формату.
  price: { tiers: [1, 5, 20], base: [750, 650, 550], print: 'dtf' },
  sides,
};
