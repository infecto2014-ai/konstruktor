import { photoGlyphs } from '../fonts/photo-glyphs.js';

export const PHOTO_TYPEFACES = Object.freeze(Object.keys(photoGlyphs));

/**
 * Одна фотография на букву. Координаты рамки принадлежат сцене, SVG-путь
 * принадлежит рамке. Для clipPath и контура используется одинаковый transform.
 */
export function letterScene(word, font = PHOTO_TYPEFACES[0]) {
  const glyphs = Object.hasOwn(photoGlyphs, font) ? photoGlyphs[font] : photoGlyphs[PHOTO_TYPEFACES[0]];
  const boxes = [], hyphens = [];
  let cursor = 0, top = -100, bottom = 0;
  for (const ch of String(word ?? '').normalize('NFC').toUpperCase()) {
    const glyph = glyphs[ch];
    if (glyph) {
      const [w, h, y, path] = glyph;
      boxes.push({ ch, char: ch, x: cursor, y, w, h, path });
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + h);
      cursor += w + 4;
    } else if (ch === '-') {
      hyphens.push({ x: cursor, y: -48, w: 23, h: 11 });
      cursor += 27;
    } else if (ch === ' ') {
      cursor += 24;
    }
  }
  for (const box of boxes) {
    box.y -= top;
    box.transform = 'translate(' + box.x + ' ' + box.y + ')';
  }
  for (const mark of hyphens) mark.y -= top;
  return { w: Math.max(1, cursor - 4), h: bottom - top, boxes, hyphens };
}
