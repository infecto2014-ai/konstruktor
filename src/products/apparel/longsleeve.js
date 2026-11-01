// Лонгслив: приталенный корпус как у футболки, руки опущены и чуть отведены, узкий манжет.
import { garment, pickColors, SIZES } from './_garment.js';

const sides = garment({
  id: 'longsleeve', W: 680, H: 752, top: 24,
  neck: { half: 84, front: 76, back: 18, rib: 15 },
  S: [210, 42], A: [174, 192],
  side: [[188, 330], [188, 480], [196, 712]],
  sleeve: {
    angle: 8, len: 470,
    rows: [[0, 0, 0], [0.07, 0, 116], [0.32, 3, 106], [0.58, 6, 96], [0.86, 9, 86]],
    cuff: { t: 0.88, w: 66 },
  },
  areas: {
    chest: { y: 112, w: 300, h: 400 },
    back: { y: 86, w: 300, h: 400 },
    neck: { y: 36, w: 80, h: 40 },
    sleeve: { w: 80, h: 380, dy: 72 },
  },
  profile: {
    W: 320, D: 116, len: 712,
    neck: { front: [-54, 64], back: [40, 6], rib: 15 },
    arm: { y: 180, top: 36, end: 652, bicep: 74, wrist: 36, bend: -12 },
  },
});

export default {
  id: 'longsleeve',
  title: 'Лонгслив',
  category: 'apparel',
  colors: pickColors('white', 'black', 'melange', 'navy', 'red', 'bottle'),
  defaultColor: 'white',
  sizes: SIZES,
  // В прайсе сайта лонгслива нет — цену уточняет менеджер.
  price: null,
  sides,
};
