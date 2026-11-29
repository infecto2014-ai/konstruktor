import { elementAABB, unionBox, clamp } from '../core/util.js';

export const bounds = (elements) => {
  const box = unionBox(elements.map(elementAABB));
  return box && { ...box, w: box.x2 - box.x, h: box.y2 - box.y };
};
export const cm = (mm) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(mm / 10);
export const dimensions = (box) => `${cm(box.w)} × ${cm(box.h)} см`;

// Сохраняем измеренный контур текста и положение всех слоёв относительно центра.
export function scaleElements(elements, scale, area) {
  const box = bounds(elements);
  const k = Math.min(scale, area.w / box.w, area.h / box.h);
  const cx = (box.x + box.x2) / 2, cy = (box.y + box.y2) / 2;
  const x = clamp(cx, box.w * k / 2, area.w - box.w * k / 2);
  const y = clamp(cy, box.h * k / 2, area.h - box.h * k / 2);
  return elements.map((e) => ({
    ...scaled(e, k), x: x + (e.x - cx) * k, y: y + (e.y - cy) * k,
  }));
}

export function scaled(e, k) {
  const next = { ...e, w: e.w * k, h: e.h * k };
  if (e.type === 'text') {
    next.size *= k;
    if (e.lineW) next.lineW *= k;
    if (e.tbox) next.tbox = Object.fromEntries(Object.entries(e.tbox).map(([key, val]) => [key, val * k]));
    if (e.shadow) next.shadow = { ...e.shadow, dx: e.shadow.dx * k, dy: e.shadow.dy * k };
  }
  if (e.strokeWidth) next.strokeWidth *= k;
  if (e.radius) next.radius *= k;
  if (e.border) next.border = { ...e.border, width: e.border.width * k };
  return next;
}

// Печатные форматы прайса 4.0, включая альбомную ориентацию.
export function comparisonSizes(box, area) {
  const formats = [[100, 150], [150, 210], [210, 280], [280, 380]];
  const options = formats.map(([short, long], i) => {
    const [w, h] = box.w > box.h ? [long, short] : [short, long];
    const k = Math.min(w / box.w, h / box.h);
    return { name: 'A' + (6 - i), k, w: box.w * k, h: box.h * k };
  }).filter((v) => v.w <= area.w + .001 && v.h <= area.h + .001);
  // Для узких рукавов и небольших сувениров доступен также полный размер зоны.
  const max = Math.min(area.w / box.w, area.h / box.h);
  if (!options.some((v) => Math.abs(v.k - max) < .001))
    options.push({ name: 'По зоне', k: max, w: box.w * max, h: box.h * max });
  return options;
}
