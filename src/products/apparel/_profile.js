// Виды сбоку для печати на рукавах: рукав повёрнут к зрителю, зона печати — посередине рукава,
// как её и кладут на изделие. Левый рукав смотрим слева (перед изделия — слева),
// правый — зеркально. 1 единица = 1 мм.
import { area, chain, path } from '../_lib.js';
import { DASH, RIB, fmt, mm, so, lineGroup, blobs, defs, inner } from './_garment.js';

/**
 * p: {
 *   id, H, top, hood, hemRib, cuff, sleeveArea: { w, h, dy },
 *   W, D,                       // ширина вида и половина глубины корпуса на уровне груди
 *   len,                        // низ изделия (от top)
 *   neck: { front: [x, dy], back: [x, dy], rib },
 *   arm: { y, top, end, bicep, wrist, bend }   // подмышка, верх плеча, низ рукава; полуширины; наклон предплечья
 * }
 */
export function sleeveSides(p) {
  const { top, D, len, hood, arm } = p;
  const rib = p.hemRib || 0;
  const cx = p.W / 2;
  const P = (x, dy) => [cx + x, top + dy];

  // --- корпус в профиль ---
  const nF = P(...p.neck.front), nB = P(...p.neck.back), HPS = P(0, 0);
  const backPts = [nB, P(D * 0.5, p.neck.back[1] + 12), P(D * 0.83, 72), P(D * 0.97, 170), P(D, 330), P(D * 0.98, len - rib)];
  const frontPts = [P(-D * 0.98, len - rib), P(-D * 0.97, len - 230), P(-D * 1.04, 290), P(-D * 0.9, 170), P(-D * 0.62, 104), nF];
  const hemSegs = rib
    ? [['Q', ...P(D * 0.98, len - rib + 5), ...P(D * 0.92, len - rib + 8)], ['L', ...P(D * 0.92, len)],
       ['Q', ...P(0, len + 4), ...P(-D * 0.93, len)], ['L', ...P(-D * 0.93, len - rib + 8)], ['Q', ...P(-D * 0.98, len - rib + 5), ...P(-D * 0.98, len - rib)]]
    : [['Q', ...P(0, len + 6), ...P(-D * 0.98, len - rib)]];
  const neckSegs = [
    ['C', ...P(p.neck.front[0] * 0.75, p.neck.front[1] * 0.4), ...P(-16, 2), ...HPS],
    ['C', ...P(14, -1), ...P(p.neck.back[0] * 0.7, p.neck.back[1] * 0.2), ...nB],
  ];
  const torso = path(nB, [...chain(backPts, P(0, -2)), ...hemSegs, ...chain(frontPts, undefined, P(-D * 0.2, 40)), ...neckSegs]) + 'Z';

  // --- рукав ---
  const { bicep: bh, wrist: wh, bend = 0 } = arm;
  const F = P(-D * 0.66, arm.y), B = P(D * 0.7, arm.y + 4), T = P(4, arm.top);
  const cap = chain([F, P(-D * 0.5, arm.top + 34), T, P(D * 0.52, arm.top + 36), B]);
  let backEdge, frontEdge, bottom, cuffTop = 0;
  if (p.cuff) {
    cuffTop = arm.end - 62;
    const mid = (arm.y + cuffTop) / 2 + 30;
    backEdge = [...chain([B, P(bh, arm.y + 70), P(bh * 0.8 + bend * 0.3, mid), P(wh + 9 + bend, cuffTop - 8)], P(D * 0.6, arm.y - 60)),
      ['Q', ...P(wh + 9 + bend, cuffTop - 2), ...P(wh + bend, cuffTop)], ['L', ...P(wh + bend, arm.end)]];
    bottom = ['Q', ...P(bend, arm.end + 5), ...P(-wh + bend, arm.end)];
    frontEdge = [['L', ...P(-wh + bend, cuffTop)], ['Q', ...P(-wh - 9 + bend, cuffTop - 2), ...P(-wh - 9 + bend, cuffTop - 8)],
      ...chain([P(-wh - 9 + bend, cuffTop - 8), P(-bh * 0.82 + bend * 0.3, mid), P(-bh, arm.y + 70), F], undefined, P(-D * 0.6, arm.y - 60))];
  } else {
    backEdge = chain([B, P(bh + 6, (arm.y + arm.end) / 2), P(bh + 16, arm.end + 6)], P(D * 0.6, arm.y - 60));
    bottom = ['Q', ...P(2, arm.end + 12), ...P(-bh - 10, arm.end)];
    frontEdge = chain([P(-bh - 10, arm.end), P(-bh - 2, (arm.y + arm.end) / 2), F], undefined, P(-D * 0.6, arm.y - 60));
  }
  const sleeve = path(F, [...cap, ...backEdge, bottom, ...frontEdge]) + 'Z';
  const capLine = path(F, cap);

  // --- капюшон в профиль ---
  let hoodPath = '', hoodLine = '', hoodSliver = '';
  if (hood) {
    const h = hood.h;
    const Hs = P(-D * 0.4, 70);
    const edgePts = [Hs, P(-D * 0.6, -30), P(-D * 0.6, -h * 0.6), P(-D * 0.32, -h * 0.94)];
    const crown = [P(-D * 0.32, -h * 0.94), P(D * 0.24, -h), P(D * 0.8, -h * 0.8), P(D * 1.04, -h * 0.44), P(D * 1.0, -h * 0.1), P(D * 0.82, 52)];
    hoodPath = path(Hs, [...chain(edgePts), ...chain(crown, edgePts[2]), ['C', ...P(D * 0.4, 26), ...P(-D * 0.1, 40), ...Hs]]) + 'Z';
    hoodSliver = path(Hs, [...chain(edgePts), ...chain([P(-D * 0.32, -h * 0.94), P(-D * 0.42, -h * 0.6), P(-D * 0.44, -30), P(-D * 0.3, 62)])]) + 'Z';
    hoodLine = path(P(-D * 0.28, 66), chain([P(-D * 0.28, 66), P(-D * 0.47, -30), P(-D * 0.47, -h * 0.6), P(-D * 0.22, -h * 0.9), P(D * 0.24, -h + 12)]));
  }

  // зона печати — по оси рукава
  const sa = p.sleeveArea;
  const axis = (F[0] + B[0]) / 2;

  const make = (sideId, title, short, areaId, flip) => {
    const wrap = (s) => (flip ? `<g transform="matrix(-1 0 0 1 ${p.W} 0)">${s}</g>` : s);
    const ax = flip ? p.W - axis : axis;
    return {
      id: sideId, title, short, width: p.W, height: p.H,
      mockup({ color, isDark }) {
        const pre = `${p.id}-${sideId}-${isDark ? 'd' : 'l'}`;
        const ed = (a) => `stroke="${isDark ? '#fff' : '#000'}" stroke-opacity="${fmt(a)}"`;
        let under = defs(pre, isDark) + `<path d="${torso}" fill="${color}" ${ed(isDark ? 0.2 : 0.24)}/>`;
        // изнанка ворота в вырезе
        if (!hood) {
          under += `<path d="${path(nF, [...neckSegs, ['C', ...P(p.neck.back[0] * 0.5, p.neck.back[1] + 7), ...P(p.neck.front[0] * 0.62, p.neck.front[1] * 0.62), ...nF]])}" fill="${inner(isDark)}"/>`;
        }
        if (hood) under += `<path d="${hoodPath}" fill="${color}" ${ed(isDark ? 0.2 : 0.24)}/><path d="${hoodSliver}" fill="${inner(isDark)}"/>`;
        under += `<path d="${sleeve}" fill="${color}"/>`;

        let lines = `<path d="${capLine}" ${so(0.24, 0.8)}/>` +
          `<path d="${path(B, [...backEdge])}" ${so(0.3, 0.8)}/>` +
          `<path d="${path(p.cuff ? P(-wh + bend, arm.end) : P(-bh - 10, arm.end), frontEdge)}" ${so(0.3, 0.8)}/>`;
        // боковой шов корпуса под рукавом
        const seamFrom = p.cuff ? arm.end + 8 : arm.end + 14;
        if (seamFrom < len - rib - 10) lines += `<path d="${path(P(6, seamFrom), [['Q', ...P(9, (seamFrom + len) / 2), ...P(8, len - rib)]])}" ${so(0.22, 0.8)}/>`;
        if (p.cuff) {
          lines += `<path d="${path(P(-wh + bend, cuffTop), [['L', ...P(wh + bend, cuffTop)]])}" ${so(0.3, 0.8)}/>`;
          lines += `<path d="${path(P(-wh + bend + 3, (cuffTop + arm.end) / 2 + 2), [['L', ...P(wh + bend - 3, (cuffTop + arm.end) / 2 + 2)]])}" stroke-opacity="${fmt(0.1)}"${RIB(arm.end - cuffTop - 8)}/>`;
        } else {
          for (const o of [14, 18]) lines += `<path d="${path(P(-bh - 8, arm.end - o), [['Q', ...P(2, arm.end + 12 - o), ...P(bh + 14, arm.end + 6 - o)]])}" ${so(0.3, 0.7, DASH)}/>`;
        }
        if (rib) {
          const y = len - rib + 8;
          lines += `<path d="${path(P(-D * 0.93, y), [['L', ...P(D * 0.92, y)]])}" ${so(0.3, 0.8)}/>`;
          lines += `<path d="${path(P(-D * 0.9, y + rib / 2 - 2), [['L', ...P(D * 0.89, y + rib / 2 - 2)]])}" stroke-opacity="${fmt(0.1)}"${RIB(rib - 16)}/>`;
        } else {
          for (const o of [15, 19]) lines += `<path d="${path(P(-D * 0.96, len - o), [['Q', ...P(0, len + 6 - o), ...P(D * 0.96, len - o)]])}" ${so(0.3, 0.7, DASH)}/>`;
        }
        // ворот: строчка резинки
        if (!hood) {
          const rb = p.neck.rib;
          lines += `<path d="${path(P(p.neck.back[0] + 3, p.neck.back[1] + rb * 0.75), [['C', ...P(14, rb * 0.7), ...P(p.neck.front[0] * 0.4, p.neck.front[1] * 0.4 + rb), ...P(p.neck.front[0] + 8, p.neck.front[1] + rb * 0.7)]])}" ${so(0.28, 0.7, DASH)}/>`;
        } else {
          lines += `<path d="${hoodLine}" ${so(0.26, 0.6, DASH)}/>`;
          lines += `<path d="${path(P(-D * 0.44, 62), [['C', ...P(-D * 0.4, 120), ...P(-D * 0.52, 170), ...P(-D * 0.48, 236)]])}" stroke="${isDark ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.3)'}" stroke-width="4.5"/>`;
          lines += `<path d="${path(P(-D * 0.48, 230), [['L', ...P(-D * 0.48, 242)]])}" stroke="${isDark ? 'rgba(255,255,255,.65)' : 'rgba(0,0,0,.5)'}" stroke-width="5.5"/>`;
        }

        const k = isDark ? 2.2 : 1;
        const end = arm.end;
        const sh = [
          ...(p.cuff
            ? [-1, 1].flatMap((m) => [                                                            // тень рукава на корпусе
              { x: P(m * (bh + 6), 0)[0], y: top + arm.y + 130, rx: 8, ry: 120, a: 0.11 },
              { x: P(m * (wh + 18) + bend * 0.6, 0)[0], y: top + cuffTop - 110, rx: 8, ry: 130, rot: m * 4, a: 0.11 },
            ])
            : [-1, 1].map((m) => ({ x: P(m * (bh + 10), 0)[0], y: top + (arm.y + end) / 2 + 10, rx: 9, ry: (end - arm.y) / 2 + 20, a: 0.12 }))),
          { x: cx, y: top + end + 14, rx: bh + 10, ry: 10, a: p.cuff ? 0.06 : 0.12 },
          { x: cx, y: top + len - rib - 10, rx: D, ry: 9, a: 0.06 },
          { x: P(-D * 0.85, 0)[0], y: top + 330, rx: 10, ry: 140, a: 0.05 },
        ];
        if (p.cuff) {
          for (const [y, a] of [[(arm.y + cuffTop) / 2 + 20, 0.07], [cuffTop - 20, 0.08]]) sh.push({ x: cx + bend * 0.5, y: top + y, rx: bh * 0.7, ry: 5, rot: -6, a });
        }
        if (hood) sh.push({ x: P(D * 0.4, 0)[0], y: top + 48, rx: D * 0.42, ry: 13, a: 0.1 }, { x: P(-D * 0.1, 0)[0], y: top - hood.h * 0.45, rx: 22, ry: hood.h * 0.35, a: 0.05 });
        const his = [
          { x: cx, y: top + arm.top + 50, rx: 50, ry: 24, a: 0.8 },
          { x: cx - 10, y: top + (arm.y + end) / 2, rx: 16, ry: (end - arm.y) * 0.32, a: 0.7 },
          { x: P(-D * 0.7, 0)[0], y: top + 300, rx: 26, ry: 120, a: 0.5 },
        ];
        const edgeFill = `fill="url(#${pre}-edge)"`;
        const over = `<g style="mix-blend-mode:multiply"><path d="${torso}" ${edgeFill}/>${hood ? `<path d="${hoodPath}" ${edgeFill}/>` : ''}<path d="${sleeve}" ${edgeFill}/>` +
          blobs(0, `${pre}-soft`, sh, k, false) + '</g>' + blobs(0, `${pre}-hi`, his, isDark ? 0.09 : 0.05, false) + lineGroup(lines, isDark);
        return { under: mm(wrap(under)), over: mm(wrap(over)) };
      },
      areas: [area(areaId, title, ax - sa.w / 2, top + sa.dy, sa.w, sa.h)],
    };
  };
  return [make('left', 'Левый рукав', 'Л. рукав', 'sleeve-left', false), make('right', 'Правый рукав', 'П. рукав', 'sleeve-right', true)];
}

