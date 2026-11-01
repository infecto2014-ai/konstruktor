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
    const C = Math.PI * pv.diameter;
    // центр видимой стороны: ручка смотрит вбок → центр в четверти окружности от неё
    const center = pv.handleAt + (mirror ? C / 4 : -C / 4);
    const areaTop = pv.areaTop ?? (pv.height - area.h) / 2; // мм от верхнего края кружки
    const dy = fy + (areaTop / pv.height) * fh, dh = (area.h / pv.height) * fh;
    for (let px = 0; px < fw; px++) {
      const xr = ((px + 0.5) / fw) * 2 - 1; // -1..1 по ширине кружки
      const s = center + Math.asin(xr) * R; // мм по окружности
      let u = (((s - pv.areaOffset) % C) + C) % C;
      if (u > area.w) continue;
      // к краям одна полоска экрана покрывает больше мм развёртки — берём шире
      const span = Math.max(1, (R / Math.sqrt(Math.max(0.02, 1 - xr * xr))) * (2 / fw) * PX_PER_MM);
      g.drawImage(src, Math.min(src.width - 1, u * PX_PER_MM), 0, Math.min(span, src.width - u * PX_PER_MM), src.height, fx + px, dy, 1.3, dh);
    }
    // лёгкое затенение боков цилиндра
    const sh = g.createLinearGradient(fx, 0, fx + fw, 0);
    sh.addColorStop(0, 'rgba(0,0,0,.22)');
    sh.addColorStop(0.18, 'rgba(0,0,0,0)');
    sh.addColorStop(0.82, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = sh;
    g.globalCompositeOperation = 'source-atop';
    g.fillRect(fx, dy, fw, dh);
    g.globalCompositeOperation = 'source-over';
  }

  await layer(body.over);
  return canvas;
}
