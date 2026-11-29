// Общая отрисовка элементов дизайна — одна и та же для редактора и экспорта,
// поэтому печатный файл совпадает с тем, что клиент видит на экране.

import { round, uid } from '../core/util.js';
import { photoTemplateMarkup } from './photo-template.js';
import { textMarkup } from './text.js';
import { imageMarkup } from './image.js';
import { shapeMarkup } from './shapes.js';
import { LIBRARY } from './library.js';

export const TYPE_TITLES = { text: 'Текст', image: 'Изображение', shape: 'Фигура', photoPrint: 'Фотопринт' };

export function innerMarkup(e, assets) {
  if (e.type === 'photoPrint') return photoTemplateMarkup(e, assets);
  if (e.type === 'text') return textMarkup(e);
  if (e.type === 'image') return imageMarkup(e, assets);
  if (e.type === 'shape') return shapeMarkup(e);
  return '';
}

export function transformOf(e) {
  let t = `translate(${round(e.x, 3)} ${round(e.y, 3)})`;
  if (e.rotation) t += ` rotate(${round(e.rotation, 3)})`;
  if (e.flipX || e.flipY) t += ` scale(${e.flipX ? -1 : 1} ${e.flipY ? -1 : 1})`;
  return t;
}

export function elementMarkup(e, assets) {
  if (e.hidden) return '';
  const op = e.opacity < 1 ? ` opacity="${round(e.opacity, 3)}"` : '';
  return `<g transform="${transformOf(e)}"${op}>${innerMarkup(e, assets)}</g>`;
}

/** Подпись для списка слоёв */
export function elementLabel(e) {
  if (e.type === 'photoPrint') return 'Фотопринт «' + e.word + '»';
  if (e.type === 'text') return (e.text || '').split('\n')[0].slice(0, 28) || 'Текст';
  if (e.type === 'shape') return LIBRARY.find((x) => x.kind === e.kind)?.title || 'Фигура';
  return 'Изображение';
}

/** Сигнатура содержимого: при её изменении узел перерисовывается целиком */
export function contentSig(e) {
  const { x, y, rotation, flipX, flipY, opacity, locked, group, ...rest } = e;
  return JSON.stringify(rest);
}

export function duplicateOf(e, offset = 6) {
  return { ...structuredClone(e), id: uid(), x: e.x + offset, y: e.y + offset, locked: false };
}

/** Форма области печати в её собственных координатах */
export function areaShapeMarkup(a, attrs = '') {
  if (a.shape === 'ellipse') return `<ellipse cx="${a.w / 2}" cy="${a.h / 2}" rx="${a.w / 2}" ry="${a.h / 2}" ${attrs}/>`;
  const r = a.shape === 'round' ? a.radius || 0 : 0;
  return `<rect width="${a.w}" height="${a.h}" rx="${r}" ${attrs}/>`;
}

export const areaTransform = (a) => `translate(${a.x} ${a.y})${a.rotate ? ` rotate(${a.rotate} ${a.w / 2} ${a.h / 2})` : ''}`;
