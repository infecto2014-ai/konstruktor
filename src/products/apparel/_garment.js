// Построитель одежды в стиле «ghost mannequin»: перед, спинка и два вида сбоку для печати на рукавах.
// Пропорции — тело на манекене (а не выкройка в разложенном виде), размер M, 1 единица = 1 мм.
// Перед и спинка рисуются по правой половине (x — от оси симметрии), левая — зеркально.
import { r, rel, pair, symOutline, st, area, chain } from '../_lib.js';
import { sleeveSides } from './_profile.js';

export const APPAREL_COLORS = {
  white: { id: 'white', name: 'белый', hex: '#ffffff' },
  black: { id: 'black', name: 'чёрный', hex: '#1d1d1f' },
  melange: { id: 'melange', name: 'серый меланж', hex: '#b9bbbd' },
  navy: { id: 'navy', name: 'тёмно-синий', hex: '#1f2a44' },
  red: { id: 'red', name: 'красный', hex: '#c8102e' },
  bottle: { id: 'bottle', name: 'бутылочный', hex: '#1f4d3a' },
  beige: { id: 'beige', name: 'бежевый', hex: '#e8dcc4' },
  sky: { id: 'sky', name: 'голубой', hex: '#9cc3e6' },
};
export const pickColors = (...ids) => ids.map((id) => APPAREL_COLORS[id]);
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

export const DASH = ' stroke-dasharray="2.6 2"';
export const RIB = (w) => ` stroke-linecap="butt" stroke-width="${r(w)}" stroke-dasharray="1.1 3.2"`;

/** Прозрачность без лишних знаков: 0.176 → «.176». */
export const fmt = (a) => {
  const s = String(Math.round(a * 1000) / 1000);
  return s.startsWith('0.') ? s.slice(1) : s;
};

/** Геометрия путей одежды с точностью 1 мм (меньше разметки, на виде незаметно). */
export const mm = (s) => s.replace(/ d="([^"]+)"/g, (_, d) => ` d="${d.replace(/-?\d+\.\d+/g, (n) => Math.round(+n))}"`);

/** Обводка с цветом от группы (белый/чёрный задаёт lineGroup), задаётся только прозрачность. */
export const so = (a, w, extra = '') => `stroke-opacity="${fmt(a)}" stroke-width="${w}"${extra}`;
export const lineGroup = (s, dark) =>
  `<g fill="none" stroke="${dark ? '#fff' : '#000'}" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;

/**
 * Мягкие пятна: эллипсы с заливкой радиальным градиентом url.
 * mirror — отражать пятна с x ≠ 0 на другую сторону от cx (для переда и спинки).
 */
export function blobs(cx, url, list, k, mirror = true) {
  let s = '';
  for (const b of list) {
    for (const m of mirror && b.x ? [1, -1] : [1]) {
      const x = r(cx + m * b.x), y = r(b.y), rot = r((b.rot || 0) * m);
      s += `<ellipse cx="${x}" cy="${y}" rx="${r(b.rx)}" ry="${r(b.ry)}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''} opacity="${fmt(b.a * k)}"/>`;
    }
  }
  return `<g fill="url(#${url})">${s}</g>`;
}

/** Градиенты вида: затенение краёв (по рамке фигуры), мягкая тень, мягкий блик. */
export function defs(pre, dark) {
  const e = dark ? 0.36 : 0.16;
  const stop = (o, a, c = '#000') => `<stop offset="${o}" stop-color="${c}" stop-opacity="${fmt(a)}"/>`;
  return `<defs><linearGradient id="${pre}-edge">` +
    stop(0, e) + stop(0.12, e * 0.4) + stop(0.3, 0) + stop(0.7, 0) + stop(0.88, e * 0.4) + stop(1, e) +
    `</linearGradient><radialGradient id="${pre}-soft">${stop(0, 1)}${stop(0.55, 0.45)}${stop(1, 0)}</radialGradient>` +
    `<radialGradient id="${pre}-hi">${stop(0, 1, '#fff')}${stop(1, 0, '#fff')}</radialGradient></defs>`;
}

export const inner = (dark) => (dark ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.13)');

/** Значение по таблице [[t, …]] с линейной интерполяцией (столбец i). */
const lerpRows = (rows, t, i) => {
  for (let k = 1; k < rows.length; k++) {
    if (t <= rows[k][0]) {
      const [a, b] = [rows[k - 1], rows[k]];
      return a[i] + ((b[i] - a[i]) * (t - a[0])) / (b[0] - a[0] || 1);
    }
  }
  return rows[rows.length - 1][i];
};
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
const norm = (v) => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

/**
 * spec: {
 *   id, W, H, top,                           // top — уровень плеча у горловины (HPS)
 *   neck: { half, front, back, rib },        // круглая горловина
 *   hood: { h, w },                          // капюшон (тогда горловина — точка пришива)
 *   S: [x, dy], A: [x, dy],                  // плечевая точка и подмышка (dy — от top)
 *   side: [[x, dy], …],                      // бок от подмышки вниз; последняя точка — угол низа
 *   hem: { rib, in },                        // резинка низа: высота и насколько уже корпуса
 *   sleeve: { angle, len, rows: [[t, lo, hi]…], cuff: { t, w } }
 *       // ось рукава отклонена от вертикали на angle°; len — длина по внутреннему шву;
 *       // rows — края рукава: t — доля длины, lo/hi — отступ внутреннего и внешнего края
 *   pocket: { top, half, sideX },
 *   areas: { chest, back, neck, sleeve: { w, h, dy } },
 *   profile: { … }                           // вид сбоку — см. _profile.js
 * }
 */
export function garment(spec) {
  const { top, neck, hood, sleeve: sl } = spec;
  const cx = spec.W / 2;
  const nh = neck.half;
  const S = [spec.S[0], top + spec.S[1]], A = [spec.A[0], top + spec.A[1]];
  const sidePts = [A, ...spec.side.map(([x, dy]) => [x, top + dy])];
  const corner = sidePts[sidePts.length - 1];
  const hemRib = spec.hem?.rib || 0;
  const hemY = corner[1] + hemRib;
  const hemX = corner[0] - (spec.hem?.in || 0);

  // --- рукав ---
  const ang = (sl.angle * Math.PI) / 180;
  const d = [Math.sin(ang), Math.cos(ang)], n = [Math.cos(ang), -Math.sin(ang)];
  const at = (t, o) => add(add(A, d, t * sl.len), n, o);
  const rows = sl.rows;
  const last = rows[rows.length - 1];
  const out = rows.map(([t, , hi]) => at(t, hi));
  const inn = rows.map(([t, lo]) => at(t, lo));

  // где внутренний край рукава выходит из-за корпуса (у опущенных рук рукав частично лежит на нём)
  const sideX = (y) => {
    for (let k = 1; k < sidePts.length; k++) {
      if (y <= sidePts[k][1]) {
        const [a, b] = [sidePts[k - 1], sidePts[k]];
        return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1);
      }
    }
    return corner[0];
  };
  let tX = 0;
  for (let t = 0; t <= last[0]; t += 0.005) {
    const p = at(t, lerpRows(rows, t, 1));
    if (p[0] >= sideX(p[1]) - 0.5) {
      tX = t;
      break;
    }
  }
  const X = at(tX, lerpRows(rows, tX, 1));

  const shoulder = ['C', nh + (S[0] - nh) * 0.42, top + (S[1] - top) * 0.22, S[0] - 24, S[1] - 7, ...S];
  const outDir = norm([out[2][0] - out[1][0], out[2][1] - out[1][1]]);
  const capLen = Math.hypot(out[1][0] - S[0], out[1][1] - S[1]);
  const cap = ['C', S[0] + capLen * 0.42, S[1] + capLen * 0.12, ...add(out[1], outDir, -capLen * 0.42), ...out[1]];

  /** Внешний край рукава, низ (манжет или подгибка) и внутренний край обратно до точки u */
  const sleeveRun = (innerTo) => {
    const segs = [cap, ...chain(out.slice(1), add(out[1], outDir, -capLen * 0.5))];
    let back;
    if (sl.cuff) {
      const c = (last[1] + last[2]) / 2, w = sl.cuff.w / 2, tc = sl.cuff.t;
      segs.push(
        ['Q', ...at(last[0] + (tc - last[0]) * 0.8, last[2]), ...at(tc, c + w)],
        ['L', ...at(1, c + w)],
        ['Q', ...at(1.012, c), ...at(1, c - w)],
        ['L', ...at(tc, c - w)],
        ['Q', ...at(last[0] + (tc - last[0]) * 0.8, last[1]), ...inn[inn.length - 1]],
      );
    } else {
      segs.push(['Q', ...at(last[0] + 0.07, (last[1] + last[2]) / 2), ...inn[inn.length - 1]]);
    }
    const up = inn.filter((p, i) => rows[i][0] > innerTo).reverse();
    back = chain([...up, innerTo ? X : A], inn[inn.length - 1]);
    return [...segs, ...back];
  };

  const sideRun = (from) => {
    const below = sidePts.filter((p) => p[1] > from[1] + 1);
    const segs = chain([from, ...below], [from[0] - (below[0][0] - from[0]), from[1] - 40]);
    if (hemRib) segs.push(['Q', corner[0] + 1, corner[1] + 4, hemX + 1, corner[1] + 7], ['L', hemX, hemY - 2]);
    return segs;
  };
  const hemSeg = ['Q', hemX * 0.55, hemY + 5, 0, hemY + 4];
  const armhole = ['C', S[0] + 3, S[1] + (A[1] - S[1]) * 0.45, A[0] + 14, A[1] - 42, ...A];
  const armholeRev = ['C', A[0] + 14, A[1] - 42, S[0] + 3, S[1] + (A[1] - S[1]) * 0.45, ...S];

  const tail = [shoulder, ...sleeveRun(tX), ...sideRun(X), hemSeg];
  const torsoTail = [shoulder, armhole, ...(tX ? [['L', ...X]] : []), ...sideRun(X), hemSeg];
  const sleevePath = (m) => rel(cx, [['M', ...S], ...sleeveRun(0), armholeRev], m) + 'Z';

  // --- верх: горловина или капюшон ---
  const backNeck = ['C', nh * 0.55, top + neck.back, nh * 0.92, top + neck.back * 0.45, nh, top];
  const backNeckRev = ['C', nh * 0.92, top + neck.back * 0.45, nh * 0.55, top + neck.back, 0, top + neck.back];
  const frontNeck = ['C', nh * 0.97, top + neck.front * 0.62, nh * 0.6, top + neck.front, 0, top + neck.front];
  let upperF, upperB, startF, startB, J;
  if (hood) {
    const { h, w } = hood;
    J = [nh + 20, top + 8];
    upperF = upperB = chain([[0, top - h], [w * 0.6, top - h * 0.96], [w * 0.94, top - h * 0.72], [w, top - h * 0.42], [w * 0.9, top - h * 0.14], J], [-w * 0.6, top - h * 0.96]);
    startF = startB = [0, top - h];
  } else {
    upperF = [backNeck];
    startF = [0, top + neck.back];
    // Сзади над воротом видна изнанка переднего ворота — тонкий серп.
    upperB = [['C', nh * 0.55, top + 5, nh * 0.9, top + 2, nh, top]];
    startB = [0, top + 5];
  }
  const outlineF = symOutline(cx, startF, [...upperF, ...tail]);
  const outlineB = symOutline(cx, startB, [...upperB, ...tail]);
  const torsoF = symOutline(cx, startF, [...upperF, ...torsoTail]);
  const torsoB = symOutline(cx, startB, [...upperB, ...torsoTail]);

  /** Объём: затенение краёв корпуса и рукавов, мягкие тени, блики. */
  const volume = (pre, dark, torso, isFront) => {
    const sh = [
      { x: A[0] - 10, y: A[1] + 26, rx: 13, ry: 44, rot: -8, a: 0.14 },                // подмышка
      { x: A[0] - 46, y: A[1] + 40, rx: 6, ry: 60, rot: -38, a: 0.06 },                // заломы от подмышки
      { x: A[0] - 40, y: A[1] + 88, rx: 5, ry: 46, rot: -48, a: 0.05 },
      { x: 0, y: hemY - hemRib - 10, rx: hemX, ry: 9, a: 0.06 },                         // у низа
      { x: corner[0] - 30, y: (A[1] + corner[1]) / 2 + 60, rx: 8, ry: 120, rot: 4, a: 0.05 },
    ];
    // складки рукава: у локтя и над манжетом
    if (sl.len > 200) {
      for (const [t, a] of [[0.46, 0.07], [0.54, 0.05], [Math.min(0.8, (sl.cuff?.t || 1) - 0.08), 0.07]]) {
        const p = at(t, (lerpRows(rows, t, 1) + lerpRows(rows, t, 2)) / 2);
        sh.push({ x: p[0] + 6, y: p[1], rx: 26, ry: 5, rot: -sl.angle - 10, a });
      }
    } else {
      const p = at(0.55, (last[1] + last[2]) / 2 - 22);
      sh.push({ x: p[0], y: p[1], rx: 8, ry: 34, rot: -sl.angle, a: 0.07 });
    }
    // рукав, лежащий на корпусе, отбрасывает тень на бок
    if (tX) sh.push({ x: (A[0] + X[0]) / 2 - 6, y: (A[1] + X[1]) / 2 + 10, rx: 7, ry: (X[1] - A[1]) / 2 + 20, rot: -sl.angle, a: 0.12 });
    if (isFront && !hood) sh.push({ x: 0, y: top + neck.front + neck.rib + 9, rx: nh * 0.95, ry: 9, a: 0.1 });
    if (isFront && hood) sh.push({ x: 0, y: top + 96, rx: 64, ry: 12, a: 0.12 });
    const mid = at(0.35, (lerpRows(rows, 0.35, 1) + lerpRows(rows, 0.35, 2)) / 2 + 10);
    const his = [
      { x: 0, y: A[1] + 120, rx: 140, ry: 230, a: 0.6 },
      { x: S[0] - 70, y: S[1] - 4, rx: 64, ry: 16, rot: 18, a: 0.8 },
      { x: mid[0], y: mid[1], rx: 12, ry: Math.min(140, sl.len * 0.3), rot: -sl.angle, a: 0.7 },
    ];
    const edge = `fill="url(#${pre}-edge)"`;
    return `<g style="mix-blend-mode:multiply"><path d="${torso}" ${edge}/>` +
      `<path d="${sleevePath(1)}" ${edge}/><path d="${sleevePath(-1)}" ${edge}/>` +
      blobs(cx, `${pre}-soft`, sh, dark ? 2.2 : 1) + '</g>' +
      blobs(cx, `${pre}-hi`, his, dark ? 0.09 : 0.05);
  };

  /** Строчки и швы, общие для переда и спинки. */
  const seams = () => {
    let s = `<path d="${pair(cx, [['M', ...S], armhole])}" ${so(0.22, 0.8)}/>`;
    if (tX) s += `<path d="${pair(cx, [['M', ...A], ['L', ...X]])}" ${so(0.24, 0.8)}/>`;
    // Плечевой шов — пунктир чуть ниже линии плеча.
    const anchor = hood ? J : [nh + 6, top + 6];
    s += `<path d="${pair(cx, [['M', ...anchor], ['C', shoulder[1], shoulder[2] + 5, shoulder[3] - 2, shoulder[4] + 5, S[0] - 3, S[1] + 4]])}" ${so(0.28, 0.7, DASH)}/>`;
    if (sl.cuff) {
      const c = (last[1] + last[2]) / 2, w = sl.cuff.w / 2, tc = sl.cuff.t;
      s += `<path d="${pair(cx, [['M', ...at(tc, c - w)], ['L', ...at(tc, c + w)]])}" ${so(0.3, 0.8)}/>`;
      s += `<path d="${pair(cx, [['M', ...at(tc + 0.012, c - w + 2)], ['L', ...at(tc + 0.012, c + w - 2)]])}" ${so(0.24, 0.6, DASH)}/>`;
      const tm = (tc + 1) / 2 + 0.006;
      s += `<path d="${pair(cx, [['M', ...at(tm, c - w + 3)], ['L', ...at(tm, c + w - 3)]])}" stroke-opacity="${fmt(0.1)}"${RIB((1 - tc) * sl.len - 7)}/>`;
    } else {
      // подгибка короткого рукава — двойная строчка вдоль края
      for (const o of [14, 18]) {
        const k = o / sl.len;
        s += `<path d="${pair(cx, [['M', ...at(last[0] - k, last[2] - 2)], ['Q', ...at(last[0] + 0.07 - k, (last[1] + last[2]) / 2), ...at(last[0] - k, last[1] + 2)]])}" ${so(0.3, 0.7, DASH)}/>`;
      }
    }
    if (hemRib) {
      const y = hemY - hemRib, m = y + hemRib / 2, xr = hemX;
      s += `<path d="${rel(cx, [['M', -xr - 1, y + 6], ['Q', 0, y + 10, xr + 1, y + 6]])}" ${so(0.3, 0.8)}/>`;
      s += `<path d="${rel(cx, [['M', -xr, y + 10], ['Q', 0, y + 14, xr, y + 10]])}" ${so(0.24, 0.6, DASH)}/>`;
      s += `<path d="${rel(cx, [['M', -xr + 3, m + 5], ['Q', 0, m + 9, xr - 3, m + 5]])}" stroke-opacity="${fmt(0.1)}"${RIB(hemRib - 14)}/>`;
    } else {
      for (const o of [15, 19]) s += `<path d="${rel(cx, [['M', -hemX + 2, hemY - o], ['Q', 0, hemY - o + 8, hemX - 2, hemY - o]])}" ${so(0.3, 0.7, DASH)}/>`;
    }
    return s;
  };

  /** Резинка ворота: кромка, шов, двойная строчка, рубчик. */
  const slopeY = (S[1] - top) / (S[0] - nh);
  const ribBand = (depth, edge) => {
    const rb = neck.rib;
    const curve = (o) => [
      ['M', nh + o, top + o * slopeY],
      ['C', (nh + o) * 0.97, top + o * slopeY + (depth + o) * 0.6, (nh + o) * 0.6, top + depth + o, 0, top + depth + o],
    ];
    return `<path d="${pair(cx, curve(rb / 2))}" stroke-opacity="${fmt(0.1)}"${RIB(rb - 4)}/>` +
      `<path d="${edge}" ${so(0.34, 0.9)}/>` +
      `<path d="${pair(cx, curve(rb))}" ${so(0.3, 0.8)}/>` +
      `<path d="${pair(cx, curve(rb + 3.5))}" ${so(0.26, 0.6, DASH)}/>`;
  };

  const makeSide = (sideId, title, isFront) => ({
    id: sideId, title, width: spec.W, height: spec.H,
    mockup({ color, isDark }) {
      const pre = `${spec.id}-${sideId}-${isDark ? 'd' : 'l'}`;
      const outline = isFront ? outlineF : outlineB;
      // Контур не пересекает зоны печати, поэтому его обводка — прямо в under.
      const edge = (a) => `stroke="${isDark ? '#fff' : '#000'}" stroke-opacity="${fmt(a)}"`;
      let under = defs(pre, isDark) + `<path d="${outline}" fill="${color}" ${edge(isDark ? 0.2 : 0.24)}/>`;
      let lines = seams();
      let extra = '';
      if (sl.cuff == null) {
        // изнанка в проёме короткого рукава
        const tl = last[0];
        under += `<path d="${pair(cx, [['M', ...at(tl, last[2])], ['Q', ...at(tl + 0.07, (last[1] + last[2]) / 2), ...at(tl, last[1])], ['Q', ...at(tl - 0.1, (last[1] + last[2]) / 2), ...at(tl, last[2])]])}" fill="${inner(isDark)}"/>`;
      }
      if (hood) {
        const { h, w } = hood;
        if (isFront) {
          const lining = symOutline(cx, [0, top - h + 26], chain([[0, top - h + 26], [w * 0.52, top - h + 36], [w * 0.75, top - h * 0.64], [w * 0.74, top - h * 0.3], [w * 0.5, top + 6], [w * 0.14, top + 58], [0, top + 66]], [-w * 0.52, top - h + 36], [-w * 0.14, top + 74]));
          under += `<path d="${lining}" fill="${inner(isDark)}" ${edge(0.34)} stroke-width="0.9"/>`;
          under += blobs(cx, `${pre}-soft`, [{ x: 0, y: top - h * 0.45, rx: w * 0.6, ry: h * 0.5, a: isDark ? 0.5 : 0.14 }], 1);
          lines += `<path d="${pair(cx, [['M', 0, top - h + 13], ...chain([[0, top - h + 13], [w * 0.57, top - h + 23], [w * 0.85, top - h * 0.65], [w * 0.84, top - h * 0.29], [w * 0.58, top + 12], [w * 0.2, top + 64]], [-w * 0.57, top - h + 23])])}" ${so(0.28, 0.6, DASH)}/>`;
          // запах капюшона: одна сторона ложится на другую
          lines += `<path d="${rel(cx, [['M', -w * 0.2, top + 58], ['Q', -4, top + 70, 10, top + 86]])}" ${so(0.3, 0.8)}/>`;
          // шнурки с люверсами и наконечниками
          const ey = top + 30, ex = w * 0.36;
          lines += `<path d="${pair(cx, [['M', ex, ey], ['C', ex + 4, ey + 60, ex - 6, ey + 120, ex - 2, ey + 186]])}" ${st(isDark ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.3)', 4.5)}/>`;
          lines += `<path d="${pair(cx, [['M', ex - 2, ey + 180], ['L', ex - 1.6, ey + 192]])}" ${st(isDark ? 'rgba(255,255,255,.65)' : 'rgba(0,0,0,.5)', 5.5)}/>`;
          lines += `<path d="M${r(cx - ex - 4)} ${ey}a4 4 0 1 0 8 0a4 4 0 1 0-8 0M${r(cx + ex - 4)} ${ey}a4 4 0 1 0 8 0a4 4 0 1 0-8 0" ${so(0.5, 1.3)}/>`;
        } else {
          lines += `<path d="${rel(cx, [['M', 0, top - h + 2], ['C', 3, top - h * 0.6, 2, top - h * 0.2, 0, top + 30]])}" ${so(0.28, 0.8)}/>`;
          lines += `<path d="${rel(cx, [['M', -2.5, top - h + 4], ['C', 0.5, top - h * 0.6, -0.5, top - h * 0.2, -2.5, top + 30]])}" ${so(0.24, 0.6, DASH)}/>`;
          lines += `<path d="${pair(cx, [['M', ...J], ['C', nh * 0.9, top + 26, nh * 0.5, top + 34, 0, top + 34]])}" ${so(0.3, 0.9)}/>`;
          extra += blobs(cx, `${pre}-soft`, [{ x: 0, y: top + 40, rx: 110, ry: 14, a: 0.1 }, { x: w * 0.55, y: top - h * 0.4, rx: 22, ry: 90, rot: 6, a: 0.06 }], isDark ? 2 : 1);
        }
      } else if (isFront) {
        under += `<path d="${symOutline(cx, [0, top + neck.back], [backNeck, frontNeck])}" fill="${inner(isDark)}"/>`;
        // Изнанка спинки: шов внутренней резинки ворота.
        lines += `<path d="${pair(cx, [['M', nh * 0.9, top + 10], ['C', nh * 0.6, top + neck.back + 13, nh * 0.3, top + neck.back + 14, 0, top + neck.back + 14]])}" ${so(0.2, 0.7)}/>`;
        lines += ribBand(neck.front, pair(cx, [['M', nh, top], frontNeck]));
      } else {
        under += `<path d="${symOutline(cx, startB, [upperB[0], backNeckRev])}" fill="${inner(isDark)}"/>`;
        lines += ribBand(neck.back, pair(cx, [['M', 0, top + neck.back], ['C', ...backNeck.slice(1)]]));
      }
      if (isFront && spec.pocket) {
        const p = spec.pocket, y1 = hemY - hemRib + 6, pt = top + p.top;
        const pk = (o) => rel(cx, [
          ['M', -p.sideX + o, y1], ['L', -p.sideX + o, pt + 130],
          ['C', -p.sideX + 12 + o, pt + 66, -p.half - 14 + o, pt + 18 + o, -p.half + o, pt + o],
          ['L', p.half - o, pt + o],
          ['C', p.half + 14 - o, pt + 18 + o, p.sideX - 12 - o, pt + 66, p.sideX - o, pt + 130], ['L', p.sideX - o, y1],
        ]);
        lines += `<path d="${pk(0)}" ${so(0.32, 0.9)}/><path d="${pk(6)}" ${so(0.26, 0.6, DASH)}/>`;
        // Тень в прорезях кармана.
        extra += blobs(cx, `${pre}-soft`, [{ x: p.sideX - 11, y: pt + 88, rx: 8, ry: 56, rot: -32, a: 0.12 }, { x: 0, y: pt + 6, rx: p.half, ry: 6, a: 0.08 }], isDark ? 2 : 1);
      }
      const over =
        volume(pre, isDark, isFront ? torsoF : torsoB, isFront) +
        (extra ? `<g style="mix-blend-mode:multiply">${extra}</g>` : '') + lineGroup(lines, isDark);
      return { under: mm(under), over: mm(over) };
    },
    areas: [],
  });

  const front = makeSide('front', 'Спереди', true);
  const back = makeSide('back', 'Сзади', false);
  const a = spec.areas;
  front.areas = [area('chest', 'Грудь', cx - a.chest.w / 2, top + a.chest.y, a.chest.w, a.chest.h)];
  back.areas = [area('back', 'Спина', cx - a.back.w / 2, top + a.back.y, a.back.w, a.back.h)];
  if (a.neck) back.areas.push(area('neck', 'Под воротом', cx - a.neck.w / 2, top + a.neck.y, a.neck.w, a.neck.h));
  return [front, back, ...sleeveSides({ ...spec.profile, id: spec.id, H: spec.H, top, hood, hemRib, sleeveArea: a.sleeve, cuff: sl.cuff ? true : false })];
}

