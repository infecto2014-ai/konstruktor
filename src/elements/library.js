// Библиотека графических элементов: фигуры, линии, значки, бейджи.
// Каждая фигура — SVG-путь, вписанный в рамку w×h с центром в (0,0).
// Статичные фигуры заданы в своём боксе и масштабируются по числам (не transform),
// чтобы обводка не искажалась при неравном масштабе. Только команды M L C Q Z.

export const SHAPE_GROUPS = [
  { id: 'basic', title: 'Фигуры' },
  { id: 'lines', title: 'Линии и стрелки' },
  { id: 'icons', title: 'Значки' },
  { id: 'badges', title: 'Бейджи и ленты' },
];

const B = (kind, title, w, h) => ({ kind, group: 'basic', title, w, h });
const L = (kind, title, w, h) => ({ kind, group: 'lines', title, w, h, line: true });
const I = (kind, title, w = 50, h = 50) => ({ kind, group: 'icons', title, w, h });
const G = (kind, title, w, h) => ({ kind, group: 'badges', title, w, h });

export const LIBRARY = [
  B('rect', 'Прямоугольник', 80, 60), B('rounded', 'Скруглённый', 80, 60), B('ellipse', 'Круг', 70, 70),
  B('triangle', 'Треугольник', 70, 62), B('rtriangle', 'Прямой треугольник', 64, 64), B('diamond', 'Ромб', 60, 76),
  B('pentagon', 'Пятиугольник', 70, 67), B('polygon', 'Многоугольник', 62, 72), B('star', 'Звезда', 70, 67),
  B('burst', 'Вспышка', 70, 70), B('heart', 'Сердце', 70, 64), B('cross', 'Крест', 60, 60),
  B('ring', 'Кольцо', 70, 70), B('moon', 'Месяц', 54, 70), B('drop', 'Капля', 52, 70),
  B('shield', 'Щит', 60, 70), B('cloud', 'Облако', 90, 58), B('bubble', 'Реплика', 80, 72),
  B('arch', 'Арка', 60, 80), B('blob', 'Клякса', 72, 64),
  L('line', 'Линия', 100, 4), L('dashed', 'Пунктир', 100, 4), L('dotted', 'Точки', 100, 4),
  L('arrow', 'Стрелка', 90, 14), L('arrow2', 'Двойная стрелка', 100, 14), L('chevron', 'Шеврон', 24, 40),
  L('wave', 'Волна', 100, 12), L('curve', 'Дуга', 90, 30),
  I('sparkle', 'Блеск'), I('crown', 'Корона'), I('lightning', 'Молния'), I('sun', 'Солнце'),
  I('flower', 'Цветок'), I('leaf', 'Лист'), I('paw', 'Лапка'), I('music', 'Ноты'), I('check', 'Галочка'),
  I('smile', 'Смайлик'), I('fire', 'Огонь'), I('coffee', 'Кофе'), I('pin', 'Метка'), I('snowflake', 'Снежинка'),
  I('gem', 'Кристалл'), I('rocket', 'Ракета'), I('anchor', 'Якорь'), I('cat', 'Кошка'), I('butterfly', 'Бабочка'),
  I('star-outline', 'Звезда-контур'), I('gift', 'Подарок'), I('balloon', 'Шарик'),
  G('ribbon', 'Лента', 100, 46), G('seal', 'Печать', 70, 70), G('label', 'Бирка', 80, 48),
  G('banner', 'Баннер', 110, 34), G('circle-badge', 'Значок', 70, 70),
];

/** Фигуры с «дырками», рисуются с fill-rule="evenodd" */
export const EVENODD = new Set(['ring', 'circle-badge']);

/** Формы-рамки для обрезки фото */
export const MASKS = ['ellipse', 'rounded', 'heart', 'star', 'polygon', 'arch', 'blob', 'diamond', 'drop', 'shield']
  .map((kind) => ({ kind, title: LIBRARY.find((s) => s.kind === kind).title }));

// ——— геометрия: подпуть — массив команд ['M',x,y] ['L',x,y] ['C',6 чисел] ['Q',4 числа] ['Z'] ———

const { PI, cos, sin, tan, min, max, abs, atan2, hypot } = Math;
const RAD = PI / 180;
const fmt = (v) => { const r = Math.round(v * 100) / 100; return r === 0 ? '0' : String(r); };
const clampI = (v, a, b, d) => { const n = Math.round(+v); return Number.isFinite(n) ? min(b, max(a, n)) : d; };

/** Точка эллипса (угол в градусах, y вниз — по часовой) с поворотом */
function ept(cx, cy, rx, ry, a, rot = 0) {
  const x = cos(a * RAD) * rx, y = sin(a * RAD) * ry, c = cos(rot * RAD), s = sin(rot * RAD);
  return [cx + x * c - y * s, cy + x * s + y * c];
}

/** Дуга эллипса кубическими сегментами (≤90°) от a0 к a1, без начального M */
function arc(cx, cy, rx, ry, a0, a1, rot = 0) {
  const n = max(1, Math.ceil(abs(a1 - a0) / 90 - 1e-6)), da = (a1 - a0) / n, k = (4 / 3) * tan((da * RAD) / 4);
  const c = cos(rot * RAD), s = sin(rot * RAD);
  const at = (x, y) => [cx + x * rx * c - y * ry * s, cy + x * rx * s + y * ry * c];
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = (a0 + i * da) * RAD, t1 = (a0 + (i + 1) * da) * RAD;
    const x0 = cos(t0), y0 = sin(t0), x1 = cos(t1), y1 = sin(t1);
    out.push(['C', ...at(x0 - k * y0, y0 + k * x0), ...at(x1 + k * y1, y1 - k * x1), ...at(x1, y1)]);
  }
  return out;
}

const ell = (cx, cy, rx, ry, rot = 0) => [[['M', ...ept(cx, cy, rx, ry, 0, rot)], ...arc(cx, cy, rx, ry, 0, 360, rot), ['Z']]];
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const polyP = (pts) => [[['M', ...pts[0]], ...pts.slice(1).map((p) => ['L', ...p]), ['Z']]];
const poly = (...v) => polyP(v.reduce((a, x, i) => (i % 2 ? a[a.length - 1].push(x) : a.push([x]), a), []));

/** Отрезок с круглыми концами */
function capsule(x1, y1, x2, y2, r) {
  const a = atan2(y2 - y1, x2 - x1) / RAD;
  return [[['M', ...ept(x1, y1, r, r, a - 90)], ['L', ...ept(x2, y2, r, r, a - 90)], ...arc(x2, y2, r, r, a - 90, a + 90),
    ['L', ...ept(x1, y1, r, r, a + 90)], ...arc(x1, y1, r, r, a + 90, a + 270), ['Z']]];
}

/** Контур «толстой» ломаной (плавной кривой) шириной wd с круглыми концами */
function stroke(pts, wd) {
  const r = wd / 2, n = pts.length, Ls = [], Rs = [];
  for (let i = 0; i < n; i++) {
    const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / l) * r, ny = ((b[0] - a[0]) / l) * r;
    Ls.push([pts[i][0] + nx, pts[i][1] + ny]); Rs.push([pts[i][0] - nx, pts[i][1] - ny]);
  }
  const dir = (p, q) => atan2(q[1] - p[1], q[0] - p[0]) / RAD;
  const aE = dir(pts[n - 2], pts[n - 1]), aS = dir(pts[0], pts[1]);
  return [[['M', ...Ls[0]], ...Ls.slice(1).map((p) => ['L', ...p]), ...arc(...pts[n - 1], r, r, aE + 90, aE - 90),
    ...Rs.slice(0, -1).reverse().map((p) => ['L', ...p]), ...arc(...pts[0], r, r, aS - 90, aS - 270), ['Z']]];
}

/** Точки кубической кривой */
const bez = (p0, p1, p2, p3, n = 18) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
});
const arcPts = (cx, cy, r, a0, a1, n = 20) => Array.from({ length: n + 1 }, (_, i) => ept(cx, cy, r, r, a0 + ((a1 - a0) * i) / n));
const starPts = (n, inner, cx = 0, cy = 0, R = 1) =>
  Array.from({ length: n * 2 }, (_, i) => ept(cx, cy, i % 2 ? R * inner : R, i % 2 ? R * inner : R, -90 + (180 * i) / n));
const area = (pts) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Сдвиг выпуклого многоугольника внутрь на g */
function inset(pts, g) {
  const n = pts.length, sg = area(pts) > 0 ? 1 : -1;
  const ln = pts.map((p, i) => {
    const q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = hypot(dx, dy);
    return [p[0] + (sg * -dy / l) * g, p[1] + (sg * dx / l) * g, dx, dy];
  });
  return ln.map((b, i) => {
    const a = ln[(i + n - 1) % n], cr = a[2] * b[3] - a[3] * b[2];
    const t = ((b[0] - a[0]) * b[3] - (b[1] - a[1]) * b[2]) / cr;
    return [a[0] + a[2] * t, a[1] + a[3] * t];
  });
}

/** Замкнутая гладкая кривая через точки (Катмулл-Ром → Безье) */
function smooth(pts) {
  const n = pts.length, P = (i) => pts[(i + n) % n], out = [['M', ...pts[0]]];
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    out.push(['C', p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, ...p2]);
  }
  return [[...out, ['Z']]];
}

/** Разбор пути из абсолютных команд M L H V C Q Z в подпути */
function parse(d) {
  const tk = d.match(/[MLHVCQZ]|-?(?:\d+\.?\d*|\.\d+)/g), subs = [];
  let i = 0, cmd = '', x = 0, y = 0, cur = null;
  const n = () => +tk[i++];
  while (i < tk.length) {
    if (/[A-Z]/.test(tk[i])) cmd = tk[i++];
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'Z') break;
    if (cmd === 'Z') { cur.push(['Z']); continue; }
    if (cmd === 'M') { x = n(); y = n(); subs.push((cur = [['M', x, y]])); continue; }
    if (cmd === 'H') x = n();
    else if (cmd === 'V') y = n();
    if (cmd === 'H' || cmd === 'V') { cur.push(['L', x, y]); continue; }
    const k = cmd === 'C' ? 6 : cmd === 'Q' ? 4 : 2, c = [cmd];
    for (let j = 0; j < k; j++) c.push(n());
    x = c[k - 1]; y = c[k];
    cur.push(c);
  }
  return subs;
}

/** Обратить направление подпути */
function reverse(sub) {
  const closed = sub[sub.length - 1][0] === 'Z', cm = closed ? sub.slice(0, -1) : sub.slice();
  const end = (c) => c.slice(-2), s = cm[0].slice(1), e = end(cm[cm.length - 1]);
  if (closed && (abs(e[0] - s[0]) > 1e-9 || abs(e[1] - s[1]) > 1e-9)) cm.push(['L', ...s]);
  const out = [['M', ...end(cm[cm.length - 1])]];
  for (let i = cm.length - 1; i > 0; i--) {
    const c = cm[i], p = end(cm[i - 1]);
    out.push(c[0] === 'C' ? ['C', c[3], c[4], c[1], c[2], ...p] : c[0] === 'Q' ? ['Q', c[1], c[2], ...p] : ['L', ...p]);
  }
  if (closed) out.push(['Z']);
  return out;
}

const subPts = (sub) => sub.flatMap((c) => { const r = []; for (let j = 1; j < c.length; j += 2) r.push([c[j], c[j + 1]]); return r; });
/** Направление: cw — по часовой (на экране). Заливки — по часовой, дырки — против */
const orient = (sub, cw) => ((area(subPts(sub)) > 0) === cw ? sub : reverse(sub));
const subsOf = (x) => (typeof x[0]?.[0] === 'string' ? [x] : x.flatMap(subsOf)); // любые вложенные списки → подпути
const fill = (...ls) => subsOf(ls).map((s) => orient(s, true));
const cut = (...ls) => subsOf(ls).map((s) => orient(s, false));
const mirror = (subs, c = 50) => subsOf(subs).map((s) => s.map((cm) => cm.map((v, j) => (j % 2 && typeof v === 'number' ? 2 * c - v : v))));
const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Габариты подпутей (кривые сэмплируются) */
function bbox(subs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, px = 0, py = 0;
  const add = (x, y) => { x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x); y1 = max(y1, y); };
  for (const s of subs) for (const c of s) {
    if (c[0] === 'C' || c[0] === 'Q') {
      for (let t = 0.05; t < 1; t += 0.05) {
        const u = 1 - t;
        if (c[0] === 'C') add(u ** 3 * px + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t ** 3 * c[5], u ** 3 * py + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t ** 3 * c[6]);
        else add(u * u * px + 2 * u * t * c[1] + t * t * c[3], u * u * py + 2 * u * t * c[2] + t * t * c[4]);
      }
    }
    if (c.length > 1) { px = c[c.length - 2]; py = c[c.length - 1]; add(px, py); }
  }
  return [x0, y0, x1, y1];
}
/** Бокс-квадрат по центру габаритов (для значков) */
const square = (subs, pad = 0) => {
  const [x0, y0, x1, y1] = bbox(subs), s = max(x1 - x0, y1 - y0) / 2 + pad, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return [cx - s, cy - s, cx + s, cy + s];
};

/** Вывести подпути строкой; f — преобразование точки */
function str(subs, f = (x, y) => [x, y]) {
  let s = '';
  for (const sub of subs) for (const c of sub) {
    s += c[0];
    for (let j = 1; j < c.length; j += 2) { const [x, y] = f(c[j], c[j + 1]); s += (j > 1 ? ' ' : '') + fmt(x) + ',' + fmt(y); }
  }
  return s;
}

// ——— статичные фигуры: kind → { subs, box } ———

const D = {};
const def = (kind, subs, box = 'fit') => (D[kind] = { subs, box: box === 'fit' ? bbox(subs) : box === 'sq' ? square(subs) : box });
const icon = (kind, solid, holes = []) => def(kind, [...fill(solid), ...cut(holes)], 'sq');

// базовые
def('triangle', poly(50, 0, 100, 100, 0, 100), [0, 0, 100, 100]);
def('rtriangle', poly(0, 0, 100, 100, 0, 100), [0, 0, 100, 100]);
def('diamond', poly(50, 0, 100, 50, 50, 100, 0, 50), [0, 0, 100, 100]);
def('cross', poly(34, 0, 66, 0, 66, 34, 100, 34, 100, 66, 66, 66, 66, 100, 34, 100, 34, 66, 0, 66, 0, 34, 34, 34), [0, 0, 100, 100]);
def('heart', parse('M50,100 C45,95 3,66 1,34 C0,14 13,0 28,0 C38,0 46,6 50,15 C54,6 62,0 72,0 C87,0 100,14 99,34 C97,66 55,95 50,100Z'));
def('drop', parse('M50,0 C58,16 86,40 86,64 C86,84 70,100 50,100 C30,100 14,84 14,64 C14,40 42,16 50,0Z'));
def('shield', parse('M50,0 C64,8 82,11 100,11 V44 C100,70 80,90 50,100 C20,90 0,70 0,44 V11 C18,11 36,8 50,0Z'));
def('cloud', parse('M25,64 C11,64 0,54 0,42 C0,30 9,21 21,20 C24,8 36,0 50,0 C63,0 73,8 77,19 C90,19 100,29 100,42 C100,54 90,64 77,64 Z'));
def('bubble', parse('M14,0 H86 C94,0 100,6 100,14 V58 C100,66 94,72 86,72 H46 L24,94 L28,72 H14 C6,72 0,66 0,58 V14 C0,6 6,0 14,0Z'));
def('burst', polyP(starPts(20, 0.8, 50, 50, 50)));
def('blob', smooth([[-90, 0.92], [-38, 1], [8, 0.72], [52, 0.98], [100, 0.86], [150, 1], [196, 0.7], [236, 0.95]]
  .map(([a, r]) => ept(50, 50, 50 * r, 50 * r, a))));
{
  // месяц: большой круг минус смещённый
  const A = [50, 50, 50], Bc = [72, 36, 42], dx = Bc[0] - A[0], dy = Bc[1] - A[1], d = hypot(dx, dy);
  const a = (A[2] ** 2 - Bc[2] ** 2 + d * d) / (2 * d), hh = Math.sqrt(A[2] ** 2 - a * a);
  const mx = A[0] + (a * dx) / d, my = A[1] + (a * dy) / d;
  const P1 = [mx + (hh * dy) / d, my - (hh * dx) / d], P2 = [mx - (hh * dy) / d, my + (hh * dx) / d];
  const ang = (p, c) => atan2(p[1] - c[1], p[0] - c[0]) / RAD;
  let a1 = ang(P1, A), a2 = ang(P2, A); if (a2 > a1) a2 -= 360;
  let b2 = ang(P2, Bc), b1 = ang(P1, Bc); if (b1 < b2) b1 += 360;
  def('moon', [[['M', ...P1], ...arc(A[0], A[1], A[2], A[2], a1, a2), ...arc(Bc[0], Bc[1], Bc[2], Bc[2], b2, b1), ['Z']]]);
}

// линии (нормализованные)
def('chevron', [[['M', 0, 0], ['L', 100, 50], ['L', 0, 100]]], [0, 0, 100, 100]);
def('curve', [[['M', 0, 100], ['C', 18, -33, 82, -33, 100, 100]]], [0, 0, 100, 100]);

// значки
icon('sparkle', [parse('M42,16 C45,46 54,55 84,58 C54,61 45,70 42,100 C39,70 30,61 0,58 C30,55 39,46 42,16Z'),
  parse('M82,0 C83.5,12 87,15.5 99,17 C87,18.5 83.5,22 82,34 C80.5,22 77,18.5 65,17 C77,15.5 80.5,12 82,0Z')]);
icon('crown', [poly(10, 30, 30, 54, 50, 22, 70, 54, 90, 30, 84, 76, 16, 76), circ(10, 26, 7), circ(50, 16, 7.5), circ(90, 26, 7),
  capsule(18, 87, 82, 87, 5)]);
icon('lightning', poly(62, 0, 16, 58, 46, 58, 38, 100, 84, 40, 54, 40));
icon('sun', [circ(50, 50, 22), ...range(8).map((i) => capsule(...ept(50, 50, 32, 32, i * 45), ...ept(50, 50, 46, 46, i * 45), 4.5))]);
{
  // цветок: пять лепестков одним контуром, сердцевина — кольцо и точка
  const fl = [['M', ...ept(50, 50, 20, 20, -90 - 36)]];
  for (let i = 0; i < 5; i++) {
    const a = -90 + i * 72;
    fl.push(['C', ...ept(50, 50, 74, 74, a - 34), ...ept(50, 50, 74, 74, a + 34), ...ept(50, 50, 20, 20, a + 36)]);
  }
  fl.push(['Z']);
  icon('flower', [[fl], circ(50, 50, 9)], circ(50, 50, 15));
}
icon('leaf', [parse('M16,84 C10,40 40,8 94,6 C96,58 64,90 16,84Z'), capsule(4, 96, 22, 78, 3.5)],
  parse('M26,76 C42,56 58,40 80,20 C62,44 46,62 28,79Z'));
icon('paw', [parse('M50,50 C64,50 84,68 84,82 C84,94 72,98 62,95 C56,93 44,93 38,95 C28,98 16,94 16,82 C16,68 36,50 50,50Z'),
  ell(14, 42, 9, 12.5, -20), ell(35, 18, 10, 13.5, -8), ell(65, 18, 10, 13.5, 8), ell(86, 42, 9, 12.5, 20)]);
icon('music', [ell(22, 80, 14, 10, -20), ell(74, 70, 14, 10, -20), poly(29, 26, 36, 26, 36, 80, 29, 80),
  poly(81, 14, 88, 14, 88, 70, 81, 70), poly(29, 20, 88, 6, 88, 22, 29, 36)]);
icon('check', [capsule(14, 52, 38, 76, 9), capsule(38, 76, 86, 26, 9)]);
icon('smile', circ(50, 50, 48), [ell(34, 38, 6, 8.5), ell(66, 38, 6, 8.5), stroke(arcPts(50, 50, 27, 28, 152), 8)]);
icon('fire', parse('M50,0 C56,20 82,34 84,62 C86,84 70,100 50,100 C30,100 14,86 14,64 C14,48 24,38 32,28 C34,40 38,48 46,50 C42,30 44,14 50,0Z'),
  parse('M50,94 C40,94 34,87 34,79 C34,69 42,63 47,53 C52,63 66,69 66,80 C66,88 59,94 50,94Z'));
icon('coffee', [parse('M14,32 H74 V58 C74,77 62,90 44,90 C26,90 14,77 14,58 Z'), circ(74, 51, 15), capsule(6, 96, 82, 96, 3.5),
  ...[28, 44, 60].map((x) => stroke(bez([x, 24], [x - 8, 17], [x + 8, 11], [x, 4]), 4.5))], circ(74, 51, 7.5));
icon('pin', parse('M50,100 C40,88 14,62 14,38 C14,17 30,2 50,2 C70,2 86,17 86,38 C86,62 60,88 50,100Z'), circ(50, 38, 14));
{
  const sf = [circ(50, 50, 7)];
  for (let i = 0; i < 6; i++) {
    const a = -90 + i * 60, b = ept(50, 50, 27, 27, a);
    sf.push(capsule(50, 50, ...ept(50, 50, 46, 46, a), 4));
    for (const s of [-1, 1]) sf.push(capsule(...b, ...ept(b[0], b[1], 15, 15, a + s * 45), 3.5));
  }
  icon('snowflake', sf);
}
{
  // кристалл: грани с зазорами
  const A = [28, 12], Bp = [72, 12], R = [94, 38], Dp = [50, 92], Lp = [6, 38], M1 = [36, 38], M2 = [64, 38];
  icon('gem', [[Lp, A, M1], [A, Bp, M2, M1], [Bp, R, M2], [Lp, M1, Dp], [M1, M2, Dp], [M2, R, Dp]].map((f) => polyP(inset(f, 1.6))));
}
icon('rocket', [parse('M50,2 C66,14 72,34 72,56 V74 H28 V56 C28,34 34,14 50,2Z'), poly(28, 50, 12, 68, 12, 86, 28, 76),
  poly(72, 50, 88, 68, 88, 86, 72, 76), parse('M38,80 H62 C62,90 56,96 50,100 C44,96 38,90 38,80Z')], circ(50, 38, 9));
{
  const barb = (a, s) => { // наконечник на конце дуги якоря
    const e = ept(50, 56, 36, 36, a), t = [s * sin(a * RAD), -s * cos(a * RAD)], nr = [cos(a * RAD), sin(a * RAD)];
    return poly(e[0] + t[0] * 13, e[1] + t[1] * 13, e[0] + nr[0] * 10 - t[0] * 3, e[1] + nr[1] * 10 - t[1] * 3, e[0] - nr[0] * 10 - t[0] * 3, e[1] - nr[1] * 10 - t[1] * 3);
  };
  icon('anchor', [circ(50, 14, 11), capsule(50, 28, 50, 90, 4.5), capsule(30, 38, 70, 38, 4.5), stroke(arcPts(50, 56, 36, 28, 152), 9),
    barb(28, 1), barb(152, -1)], circ(50, 14, 5.5));
}
icon('cat', [ell(50, 60, 42, 35), poly(12, 46, 16, 4, 46, 30), poly(54, 30, 84, 4, 88, 46)],
  [ell(35, 58, 5.5, 8), ell(65, 58, 5.5, 8), poly(44, 70, 56, 70, 50, 77)]);
{
  const wl = [parse('M44,42 C38,20 22,4 9,7 C-1,9 1,30 7,40 C13,50 30,54 44,50Z'), parse('M44,56 C32,57 18,63 16,77 C14,89 27,95 35,89 C41,83 44,71 44,60Z')];
  const ant = stroke(bez([48, 30], [46, 20], [42, 12], [34, 6]), 3);
  icon('butterfly', [...wl, ...mirror(wl), capsule(50, 30, 50, 84, 3.6), ant, mirror(ant), circ(34, 6, 3), circ(66, 6, 3)]);
}
icon('star-outline', polyP(starPts(5, 0.42, 50, 55, 50)), polyP(starPts(5, 0.42, 50, 55, 28)));
icon('gift', [poly(8, 32, 45, 32, 45, 48, 8, 48), poly(55, 32, 92, 32, 92, 48, 55, 48), poly(14, 52, 45, 52, 45, 96, 14, 96),
  poly(55, 52, 86, 52, 86, 96, 55, 96), parse('M48,29 C38,28 20,24 22,12 C24,2 42,6 48,29Z'), mirror(parse('M48,29 C38,28 20,24 22,12 C24,2 42,6 48,29Z'))]);
icon('balloon', [ell(50, 38, 31, 37), poly(43, 81, 57, 81, 50, 72), stroke(bez([50, 81], [42, 88], [58, 93], [49, 100]), 2.6)],
  ell(37, 24, 4, 9, 30));

// бейджи
{
  const tail = poly(0, 20, 15, 16, 15, 38, 18, 38.5, 18, 46, 0, 48, 7, 33);
  def('ribbon', [...fill(parse('M18,8 Q50,-4 82,8 V36 Q50,24 18,36 Z'), tail, mirror(tail))]);
  const end = poly(0, 9, 15, 9, 15, 31, 18, 31, 18, 39, 0, 39, 8, 24);
  def('banner', [...fill(poly(18, 0, 102, 0, 102, 29, 18, 29), end, mirror(end, 60))]);
  const sc = [['M', ...ept(50, 50, 45, 45, -90)]];
  for (let i = 0; i < 20; i++) sc.push(['Q', ...ept(50, 50, 55, 55, -90 + i * 18 + 9), ...ept(50, 50, 45, 45, -90 + (i + 1) * 18)]);
  sc.push(['Z']);
  def('seal', [...fill([sc], circ(50, 50, 36)), ...cut(circ(50, 50, 39))]);
  def('label', [...fill(parse('M30,0 H92 Q100,0 100,8 V52 Q100,60 92,60 H30 Q26,60 23,57 L3,35 Q0,30 3,25 L23,3 Q26,0 30,0Z')), ...cut(circ(20, 30, 5))]);
}

// ——— параметрические фигуры (сразу в мм) ———

const fitPts = (pts, w, h) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = min(...xs), y0 = min(...ys);
  const sx = w / (max(...xs) - x0 || 1), sy = h / (max(...ys) - y0 || 1);
  return pts.map((p) => [(p[0] - x0) * sx - w / 2, (p[1] - y0) * sy - h / 2]);
};

function rectSubs(w, h, r) {
  r = min(max(0, +r || 0), w / 2, h / 2);
  const x = w / 2, y = h / 2;
  if (r <= 0) return poly(-x, -y, x, -y, x, y, -x, y);
  return [[['M', -x + r, -y], ['L', x - r, -y], ...arc(x - r, -y + r, r, r, -90, 0), ['L', x, y - r], ...arc(x - r, y - r, r, r, 0, 90),
    ['L', -x + r, y], ...arc(-x + r, y - r, r, r, 90, 180), ['L', -x, -y + r], ...arc(-x + r, -y + r, r, r, 180, 270), ['Z']]];
}

function waveSubs(w, h) {
  const n = clampI(w / (h * 2.2), 1, 24, 1), hw = w / n / 2, A = h / 2, s = [['M', -w / 2, 0]];
  for (let k = 0; k < n * 2; k++) {
    const x0 = -w / 2 + k * hw, y = (k % 2 ? 1 : -1) * A * (4 / 3);
    s.push(['C', x0 + hw * 0.36, y, x0 + hw * 0.64, y, x0 + hw, 0]);
  }
  return [s];
}

function arrowSubs(w, h, both) {
  const x = w / 2, y = h / 2, hl = min(w * (both ? 0.3 : 0.4), h);
  const subs = [[['M', -x, 0], ['L', x, 0]], [['M', x - hl, -y], ['L', x, 0], ['L', x - hl, y]]];
  if (both) subs.push([['M', -x + hl, -y], ['L', -x, 0], ['L', -x + hl, y]]);
  return subs;
}

/** Путь фигуры, вписанный в w×h с центром в (0,0). opts: { radius, points, sides } */
export function shapePath(kind, w, h, opts = {}) {
  w = +w > 0 ? +w : 1; h = +h > 0 ? +h : 1;
  const m = min(w, h) / 2;
  switch (kind) {
    case 'rect': return str(rectSubs(w, h, opts.radius));
    case 'rounded': return str(rectSubs(w, h, opts.radius > 0 ? opts.radius : min(w, h) * 0.2));
    case 'ellipse': return str(ell(0, 0, w / 2, h / 2));
    case 'ring': return str([...ell(0, 0, w / 2, h / 2), ...cut(ell(0, 0, w / 2 - m * 0.32, h / 2 - m * 0.32))]);
    case 'circle-badge':
      return str([...ell(0, 0, w / 2, h / 2), ...cut(ell(0, 0, w / 2 - m * 0.12, h / 2 - m * 0.12)), ...ell(0, 0, w / 2 - m * 0.17, h / 2 - m * 0.17)]);
    case 'arch': {
      const r = min(w / 2, h);
      return str([[['M', -w / 2, h / 2], ['L', -w / 2, -h / 2 + r], ...arc(0, -h / 2 + r, w / 2, r, 180, 360), ['L', w / 2, h / 2], ['Z']]]);
    }
    case 'polygon': case 'pentagon': {
      const n = kind === 'pentagon' ? 5 : clampI(opts.sides ?? 6, 3, 12, 6);
      return str(polyP(fitPts(range(n).map((i) => ept(0, 0, 1, 1, -90 + (360 * i) / n)), w, h)));
    }
    case 'star': {
      const n = clampI(opts.points ?? 5, 3, 12, 5);
      return str(polyP(fitPts(starPts(n, 0.35 + 0.02 * n), w, h)));
    }
    case 'line': case 'dashed': case 'dotted': return `M${fmt(-w / 2)},0L${fmt(w / 2)},0`;
    case 'arrow': return str(arrowSubs(w, h, false));
    case 'arrow2': return str(arrowSubs(w, h, true));
    case 'wave': return str(waveSubs(w, h));
  }
  const d = D[kind];
  if (!d) return str(rectSubs(w, h, 0));
  const [x0, y0, x1, y1] = d.box, sx = w / (x1 - x0), sy = h / (y1 - y0);
  return str(d.subs, (x, y) => [(x - x0) * sx - w / 2, (y - y0) * sy - h / 2]);
}
