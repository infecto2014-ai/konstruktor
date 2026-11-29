// Фотопринт хранит кадрирование каждого снимка. Один и тот же SVG используется
// в мастере, на изделии и в производственном файле.
import { uid, esc, clamp } from '../core/util.js';

import { PHOTO_TYPEFACES, letterScene } from './photo-lettering.js';
import { printCodeMarkup } from './print-codes.js';

export const PHOTO_MAX_ZOOM = 8;
export const PHOTO_LAYOUTS = {
  letters: { title: 'Фото внутри букв', word: 'ПАПА' },
  archive: { title: 'Отчество и детское фото', word: 'АЛЕКСАНДРОВИЧ' },
  strip: { title: 'Семейная фотополоса', word: 'PAPA' },
  poster: { title: 'Коллаж с заголовком', word: 'BEST DAD' },
};
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ0123456789';
// Ширины оттисков Dela Gothic One при кегле 100 единиц. Фиксированные метрики
// дают одинаковую раскладку до загрузки шрифта и в автономном печатном SVG.
const widths = [95,83,88,83,80,80,86,86,60,82,85,74,103,86,91,83,91,82,86,88,86,91,103,88,95,80,
  95,80,83,73,94,80,80,104,82,86,86,85,84,103,86,91,83,83,88,88,81,91,88,87,82,93,97,89,108,80,88,107,82,
  85,55,77,82,86,82,79,74,81,79];
const capFont = 'Dela Gothic One';
const posterFont = 'Oswald';
const serifFont = 'Playfair Display';
export const CAPTION_FONTS = ['Montserrat', ...PHOTO_TYPEFACES];
export function headingFont(e) {
  return e.typeface || (e.layout === 'letters' ? capFont : e.layout === 'poster' ? posterFont : serifFont);
}
export function availableTypefaces(e) {
  if (e.layout === 'letters') return e.typeface && e.typeface !== capFont ? PHOTO_TYPEFACES : [capFont, ...PHOTO_TYPEFACES];
  return [...new Set([e.layout === 'poster' ? posterFont : serifFont, ...PHOTO_TYPEFACES])];
}
export function photoFonts(e) {
  const fonts = e.layout === 'letters' && e.typeface && e.typeface !== capFont ? [] : [headingFont(e)];
  if (e.caption || e.date) fonts.push(e.captionFont || CAPTION_FONTS[0]);
  return [...new Set(fonts)];
}
function lettersOf(word) {
  return Array.from(String(word).toUpperCase()).filter(ch => alphabet.includes(ch));
}
export function photoSlots(layout, word) {
  if (layout === 'letters') return lettersOf(word).map((ch,i) => `Буква ${ch} · ${i + 1}`);
  if (layout === 'archive') return ['Детский портрет'];
  return Array.from({length:4}, (_,i) => layout === 'poster' && !i ? 'Главное фото' : 'Фото ' + (i+1));
}

function composition(e) {
  if (e.layout === 'letters') {
    if (e.typeface && e.typeface !== capFont) return letterScene(e.word, e.typeface);
    // Для проектов первой версии сохраняем прежние метрики до смены шрифта.
    const chars = Array.from(e.word.toUpperCase());
    const baseline = chars.includes('Й') || chars.includes('Ё') ? 94 : chars.includes('Ф') || chars.includes('Ы') ? 79 : 76;
    const bottom = chars.some(ch => 'ЦЩQД'.includes(ch)) ? 21 : chars.includes('У') ? 10 : 3;
    let x = 0;
    const boxes = [], hyphens = [];
    for (const ch of chars) {
      const i = alphabet.indexOf(ch);
      if (i < 0) {
        if (ch === '-') hyphens.push({ x: x + 2, y: baseline - 39 });
        x += 35;
        continue;
      }
      const w = widths[i] + 2;
      boxes.push({ x, y:0, w, h:baseline + bottom, ch, baseline });
      x += w + 4;
    }
    return { w: Math.max(1,x-4), h: baseline+bottom, boxes, hyphens };
  }
  if (e.layout === 'archive') return { w: 360, h: 400, boxes: [{x:36,y:70,w:288,h:330}] };
  if (e.layout === 'strip') return { w: 360, h: 226, boxes: Array.from({length:4}, (_,i)=>({x:i*91,y:84,w:87,h:142})) };
  return { w: 360, h: 410, boxes: [{x:111,y:123,w:249,h:287}, ...[0,1,2].map(i=>({x:0,y:123+i*97,w:107,h:93}))] };
}
function footerHeight(e, w) {
  if (e.layout === 'poster' && e.codeKind && e.codeKind !== 'none') return w * (e.codeKind === 'qr' ? .26 : .18);
  return e.caption || e.date ? w * .078 : 0;
}
export function fitPhotoTemplate(e, area, width=e.w) {
  const box = composition(e);
  const aspect = (box.h+footerHeight(e,box.w))/box.w;
  e.w = Math.min(width, area.w, area.h / aspect);
  e.h = e.w * aspect;
  return e;
}
export function createPhotoTemplate(layout, area, word = PHOTO_LAYOUTS[layout].word) {
  const e = { id:uid(), type:'photoPrint', layout, word, caption:'', date:'', mono:layout !== 'letters', ink:'#171717',
    slots:photoSlots(layout,word).map(()=>({asset:null,zoom:1,x:.5,y:.5})),
    x:area.w/2,y:area.h/2,rotation:0,opacity:1 };
  if (layout === 'letters') e.typeface = PHOTO_TYPEFACES[0];
  if (layout === 'poster' && ['GIRLFRIEND', 'BOYFRIEND'].includes(word)) {
    e.caption = 'ONLY YOU';
    e.codeKind = 'barcode';
    e.codeValue = word;
  }
  return fitPhotoTemplate(e,area,Math.min(280,area.w*.88));
}
const family = ['family-1','family-2','family-3','family-4'];
function demoPhoto(e,i) {
  let name;
  if (e.layout === 'archive') name = 'archive';
  else if (/ONLY YOU|GIRLFRIEND|BOYFRIEND/i.test(e.word)) name = ['couple','couple-2','couple-3','couple-4'][i%4];
  else if (/МАМА|MAMA/.test(e.word)) name = ['mother','family-3','mother','family-4'][i%4];
  else if (/БАБУШКА/.test(e.word)) name = ['grandma','family-3','grandma','family-4'][i%4];
  else name = family[i%family.length];
  return { src:new URL('../../assets/photo-templates/'+name+'.webp',import.meta.url).href, w:508, h:508 };
}
function fittedPhoto(box, asset, slot) {
  const zoom = clamp(slot?.zoom || 1, 1, PHOTO_MAX_ZOOM);
  const scale = Math.max(box.w/asset.w,box.h/asset.h)*zoom;
  const w = box.w/scale, h = box.h/scale;
  return { x:(asset.w-w)*clamp(slot?.x ?? .5,0,1),y:(asset.h-h)*clamp(slot?.y ?? .5,0,1),w,h };
}

export function photoCropViewBox(box, asset, slot) {
  const c = fittedPhoto(box, asset, slot);
  return `${c.x} ${c.y} ${c.w} ${c.h}`;
}

export function photoTemplateDpi(e, assets) {
  const scene = composition(e);
  const scaleX = e.w/scene.w, scaleY = e.h/(scene.h+footerHeight(e,scene.w));
  let dpi = Infinity;
  scene.boxes.forEach((box,i) => {
    const slot=e.slots[i], asset=assets[slot?.asset];
    if (!asset) return;
    const crop=fittedPhoto(box,asset,slot);
    dpi=Math.min(dpi,25.4*crop.w/(box.w*scaleX),25.4*crop.h/(box.h*scaleY));
  });
  return Number.isFinite(dpi) ? Math.round(dpi) : 0;
}

function heading(text,font,x,y,width,size,ink,outlined=false) {
  if (!text) return '';
  return `<text x="${x}" y="${y}" font-family="${font}" font-weight="700" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="${outlined?'none':ink}"${outlined?' stroke="'+ink+'" stroke-width=".8"':''}>${esc(text)}</text>`;
}
let serial=0;
export function photoTemplateMarkup(e,assets,{demo=false, editable=false}={}) {
  const scene = composition(e), footer = footerHeight(e,scene.w), height=scene.h+footer;
  const key = 'photo-print-'+(++serial), ink=esc(e.ink);
  let markup = '';
  if (e.layout === 'archive') markup+=heading(e.word,headingFont(e),0,54,360,61,ink);
  if (e.layout === 'strip') markup+=heading(e.word,headingFont(e),0,72,360,94,ink);
  if (e.layout === 'poster') {
    for (let i=0;i<3;i++) markup+=heading(e.word,headingFont(e),0,38+i*38,360,49,ink,i>0);
  }
  if (e.mono) markup+=`<defs><filter id="${key}-bw" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/></filter></defs>`;
  for (const mark of scene.hyphens || []) {
    markup += '<rect x="' + mark.x + '" y="' + mark.y + '" width="' + (mark.w ?? 28) + '" height="' + (mark.h ?? 10) + '" fill="' + ink + '"/>';
  }
  const sources = new Map();
  scene.boxes.forEach((b,i) => {
    const slot=e.slots[i], asset=assets[slot?.asset] || (demo ? demoPhoto(e,i) : null);
    if (!asset) return;
    // Один снимок может заполнять много букв. В SVG встраиваем оригинал один раз.
    const source = slot?.asset || asset.src;
    if (!sources.has(source)) {
      const id = key + '-img-' + sources.size;
      sources.set(source, id);
      markup += `<defs><image id="${id}" width="${asset.w}" height="${asset.h}" href="${esc(asset.src)}"/></defs>`;
    }
    const filter = e.mono ? ` filter="url(#${key}-bw)"` : '';
    const marker = editable ? ` data-photo-slot="${i}"` : '';
    let image = `<svg${marker} x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" viewBox="${photoCropViewBox(b,asset,slot)}" preserveAspectRatio="none" overflow="hidden"><use href="#${sources.get(source)}"${filter}/></svg>`;
    if (b.path || b.ch) {
      const clip = key + '-' + i;
      const mask = b.path
        ? `<path d="${b.path}" transform="${b.transform || ''}"/>`
        : `<text x="${b.x+b.w/2}" y="${b.baseline}" text-anchor="middle" font-family="${capFont}" font-size="100">${b.ch}</text>`;
      markup += `<defs><clipPath id="${clip}">${mask}</clipPath></defs>`;
      image=`<g clip-path="url(#${clip})">${image}</g>`;
    }
    markup+=image;
  });
  if (footer) {
    const size=scene.w*.040, y=height-size*.23;
    const note=(value,x,baseline,width,anchor) => {
      if(!value) return '';
      const fit = Math.min(width,Array.from(value).length*size*.66);
      return `<text x="${x}" y="${baseline}" text-anchor="${anchor}" font-size="${size}" font-family="${e.captionFont || CAPTION_FONTS[0]}" font-weight="700" textLength="${fit}" lengthAdjust="spacingAndGlyphs" fill="${ink}">${esc(value)}</text>`;
    };
    if (e.layout === 'poster' && e.codeKind && e.codeKind !== 'none') {
      const pad = 6;
      const codeH = footer - 2*pad;
      const codeW = e.codeKind === 'qr' ? codeH : scene.w*.58;
      // При раздельной настройке ширины и высоты постера модули QR остаются квадратными на бумаге.
      const sx = e.w / scene.w, sy = e.h / height;
      const code = printCodeMarkup(e.codeKind, e.codeValue, 0, 0, codeW*sx, codeH*sy);
      markup += `<g transform="translate(0 ${scene.h+pad}) scale(${1/sx} ${1/sy})">${code}</g>`;
      const noteW = scene.w-codeW-2*pad;
      const center = scene.h+footer/2+size*.3;
      markup += note(e.caption, scene.w, center-(e.date ? size*.65 : 0), noteW, 'end');
      markup += note(e.date, scene.w, center+(e.caption ? size*.65 : 0), noteW, 'end');
    } else {
      markup += note(e.caption,0,y,scene.w*(e.date ? .63 : 1),'start');
      markup += note(e.date,scene.w,y,scene.w*(e.caption ? .32 : 1),'end');
    }
  }
  return `<svg x="${-e.w/2}" y="${-e.h/2}" width="${e.w}" height="${e.h}" viewBox="0 0 ${scene.w} ${height}" preserveAspectRatio="none" overflow="hidden">${markup}</svg>`;
}
