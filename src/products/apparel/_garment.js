import { sleeveSides } from './_profile.js';
import { area } from '../_lib.js';
import { photo } from '../_photo.js';

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
const colors = {
  white: ['белый', '#ffffff'], black: ['чёрный', '#1b1b1d'], yellow: ['жёлтый', '#ffe000'],
  green: ['зелёный', '#0a7d4a'], brown: ['коричневый', '#7e4e2a'], red: ['красный', '#e31e36'],
  orange: ['оранжевый', '#ff6a2a'], pink: ['розовый', '#f2bccb'], gray: ['серый', '#8c8c8c'],
  blue: ['синий', '#2e5fd8'], lilac: ['сиреневый', '#6a64a8'],
  melange: ['серый меланж', '#b9bbbd'], navy: ['тёмно-синий', '#1f2a44'], bottle: ['бутылочный', '#1f4d3a'],
  beige: ['бежевый', '#e8dcc4'], sky: ['голубой', '#9cc3e6'],
};
export const pickColors = (...ids) => ids.map(id => ({ id, name: colors[id][0], hex: colors[id][1] }));
export const workshopColors = [
  ...pickColors('white','black','yellow','green','brown','red','orange','pink','gray','blue','lilac'),
  ...pickColors('melange','navy','bottle','beige','sky').map(c => ({ ...c, legacy: true })),
];

export function garment({ id, body, fabric, chest, back, neck, sleeve }) {
  const [width, height] = body;
  const centered = (key, label, [y,w,h]) => area(key, label, (width - w) / 2, y, w, h);
  const torso = (key, title, areas) => ({
    id: key, title, width, height, areas,
    mockup: ({ color }) => photo(id + '-' + key, fabric, color),
  });
  return [
    torso('front', 'Спереди', [centered('chest', 'Грудь', chest)]),
    torso('back', 'Сзади', [centered('back', 'Спина', back), centered('neck','Под воротом',neck)]),
    ...sleeveSides(id, sleeve),
  ];
}
