// Просмотр дизайна «на кружке»: развёртка проецируется на цилиндр
// (вертикальными полосками по закону арксинуса). Без 3D-библиотек.

import { isDarkColor } from '../core/util.js';
import { areaSVG, rasterize } from '../export/export.js';
import { productColor } from './canvas.js';

const PX_PER_MM = 8;

/**
 * Нарисовать кружку на холсте.
 * view: 'right' — ручка справа, 'left' — ручка слева.
 */
export async function renderMug(doc, product, { view = 'right', hot = true, scale = 4 } = {}) {
  const pv = product.preview;
  const side = product.sides.find((s) => s.areas.some((a) => a.id === pv.areaId));
  const area = side.areas.find((a) => a.id === pv.areaId);
  const color = productColor(product, doc);
  const body = pv.body({ color, isDark: isDarkColor(color), hot });
  const W = Math.round(body.width * scale), H = Math.round(body.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const mirror = view === 'left';

  const layer = async (markup) => {
    if (!markup) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${body.width} ${body.height}">${markup}</svg>`;
    const img = await rasterize(svg, W, H);
    g.save();
    if (mirror) {
      g.translate(W, 0);
      g.scale(-1, 1);
    }
    g.drawImage(img, 0, 0);
    g.restore();
  };

  await layer(body.under);

  const showDesign = !product.chameleon || hot;
  if (showDesign) {
    const src = await rasterize(await areaSVG(doc, product, side.id, area.id), area.w * PX_PER_MM, area.h * PX_PER_MM);
    const f = body.face;
    const fx = (mirror ? body.width - f.x - f.w : f.x) * scale;
    const fw = f.w * scale, fy = f.y * scale, fh = f.h * scale;
    const R = pv.diameter / 2;
    const C = pv.circumference;
    // центр видимой стороны: ручка смотрит вбок → центр в четверти окружности от неё
    const center = pv.handleAt + (mirror ? C / 4 : -C / 4);
    const areaTop = pv.areaTop ?? (pv.height - area.h) / 2; // мм от верхнего края кружки
    const dy = fy + (areaTop / pv.height) * fh, dh = (area.h / pv.height) * fh;
    // Полосы печати идут слева направо в обоих ракурсах. Только заготовка отражается.
    g.globalCompositeOperation = 'multiply';
    for (let px = 0; px < Math.ceil(fw); px++) {
      const edge = Math.min(fw, px + 1);
      const angle = Math.asin((px + edge) / fw - 1);
      const u = ((center + angle * R - pv.areaOffset) % C + C) % C;
      if (u >= area.w) continue;
      const span = R * (Math.asin(Math.min(1, 2 * edge / fw - 1)) - Math.asin(2 * px / fw - 1));
      const sw = Math.min(Math.max(1, span * PX_PER_MM), (area.w - u) * PX_PER_MM);
      g.drawImage(src, u * PX_PER_MM, 0, sw, src.height, fx + px, dy, edge - px, dh);
    }
    g.globalCompositeOperation = 'source-over';
  }

  await layer(body.over);
  return canvas;
}
