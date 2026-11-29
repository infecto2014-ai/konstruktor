import { area } from '../_lib.js';
import { photo } from '../_photo.js';

export function sleeveSides(id, sleeve) {
  // Смена стороны зеркалит только ткань. Локальные оси нанесения неизменны.
  const arm = (left) => {
    const key = left ? 'left' : 'right';
    const title = left ? 'Левый рукав' : 'Правый рукав';
    const [w, h, x, y, aw, ah] = sleeve;
    const ax = left ? w - x - aw : x;
    const tee = id === 'tshirt';
    const file = tee ? id + (left ? '-sleeve-l' : '-sleeve-r') : id + '-sleeve';
    return { id: key, short: left ? 'Л. рукав' : 'Пр. рукав', title, width:w, height:h,
      mockup: ({ color }) => photo(file, [10, 10, w-20, h-20], color, left && !tee),
      areas: [area('sleeve-' + key, title, ax, y, aw, ah)],
    };
  };
  return [arm(true), arm(false)];
}
