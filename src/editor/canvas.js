// Рабочая область: SVG изделия текущей стороны, области печати с дизайном,
// направляющие и рамка выделения. Узлы элементов переиспользуются —
// при перетаскивании меняется только transform, картинки не перерисовываются.

import { SVGNS, isDarkColor, uid, round, elementAABB, unionBox } from '../core/util.js';
import { bounds, cm, dimensions } from './geometry.js';
import { innerMarkup, transformOf, contentSig, areaShapeMarkup, areaTransform } from '../elements/index.js';
import { imageMarkup } from '../elements/image.js';

const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

export function productColor(product, doc) {
  return product.colors?.find((c) => c.id === doc.color)?.hex || product.colors?.[0]?.hex || '#ffffff';
}

export function createCanvas(store, host) {
  const key = uid('k');
  const wrap = document.createElement('div');
  wrap.className = 'kz-stage';
  const svg = svgEl('svg', { class: 'kz-svg', role: 'img', 'aria-label': 'Макет изделия' });
  wrap.append(svg);
  host.append(wrap);

  const L = {};
  for (const n of ['under', 'areas', 'over', 'guides', 'overlay']) {
    L[n] = svgEl('g', { class: 'kz-' + n });
    svg.append(L[n]);
  }
  L.over.setAttribute('pointer-events', 'none');

  let sideKey = null, drawnColor, focus = false;
  // Камера: SVG занимает всю сцену, видимая часть задаётся viewBox.
  // z — увеличение относительно «вписать», pan — сдвиг в пикселях экрана.
  const cam = { z: 1, px: 0, py: 0, k: 1 };
  let insets = { top: 0, right: 0, bottom: 0, left: 0 }; // плавающие панели поверх сцены
  const listeners = new Set();
  const areaNodes = new Map(); // areaId → { g, els, bg, guide }
  const nodes = new Map(); // elementId → { g, sig }

  // --- размер и масштаб ---
  /** Что вписываем: всё изделие или крупно активную область печати */
  function baseRect() {
    const side = store.side();
    const a = focus && store.area();
    if (!a) return { x: 0, y: 0, w: side.width, h: side.height };
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    const t = ((a.rotate || 0) * Math.PI) / 180;
    const hw = (Math.abs(Math.cos(t)) * a.w + Math.abs(Math.sin(t)) * a.h) / 2;
    const hh = (Math.abs(Math.sin(t)) * a.w + Math.abs(Math.cos(t)) * a.h) / 2;
    const pad = Math.max(hw, hh) * 0.16;
    const ar = { x: cx - hw - pad, y: cy - hh - pad, w: 2 * (hw + pad), h: 2 * (hh + pad) };
    // область крупно, но вокруг неё видна часть изделия — иначе высокое худи не узнать на экране
    const k = 0.45;
    return { x: ar.x * (1 - k), y: ar.y * (1 - k), w: ar.w + (side.width - ar.w) * k, h: ar.h + (side.height - ar.h) * k };
  }

  /** Свободная от панелей часть сцены, px */
  function freeRect() {
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const w = Math.max(80, W - insets.left - insets.right), h = Math.max(80, H - insets.top - insets.bottom);
    return { W, H, w, h, cx: insets.left + w / 2, cy: insets.top + h / 2 };
  }

  function apply() {
    if (!store.state.product || !store.side()) return; // изделие ещё грузится
    const b = baseRect(), f = freeRect();
    if (!f.W || !f.H) return;
    const k0 = Math.max(0.02, Math.min((f.w - 32) / b.w, (f.h - 32) / b.h));
    cam.k = k0 * cam.z;
    const bx = b.x + b.w / 2, by = b.y + b.h / 2;
    const vx = bx - (f.cx + cam.px) / cam.k, vy = by - (f.cy + cam.py) / cam.k;
    svg.setAttribute('viewBox', [vx, vy, f.W / cam.k, f.H / cam.k].map((n) => round(n, 3)).join(' '));
    drawOverlay();
    listeners.forEach((fn) => fn('camera'));
  }

  /** Вписать заново (смена стороны, области, режима) */
  function fit() {
    cam.z = 1;
    cam.px = cam.py = 0;
    apply();
  }
  new ResizeObserver(apply).observe(wrap);

  /** Масштаб с сохранением точки под курсором (sx, sy — координаты в сцене, px) */
  function zoomAt(z, sx, sy) {
    const f = freeRect();
    if (sx == null) (sx = f.cx), (sy = f.cy);
    const nz = Math.max(0.4, Math.min(8, z));
    const r = nz / cam.z;
    cam.px = sx - f.cx - (sx - f.cx - cam.px) * r;
    cam.py = sy - f.cy - (sy - f.cy - cam.py) * r;
    cam.z = nz;
    apply();
    return cam.z;
  }

  /** пикселей экрана на 1 мм */
  const pxPerMm = () => {
    const m = svg.getScreenCTM();
    return m ? Math.hypot(m.a, m.b) : 1;
  };

  // --- сторона изделия ---
  function buildSide() {
    const { product } = store.state;
    const side = store.side();
    sideKey = product.id + ':' + side.id;
    L.areas.replaceChildren();
    L.guides.replaceChildren();
    areaNodes.clear();
    nodes.clear();
    for (const a of side.areas) {
      const g = svgEl('g', { class: 'kz-area', 'data-area': a.id, transform: areaTransform(a) });
      const clipId = `${key}-${side.id}-${a.id}`;
      g.innerHTML = `<clipPath id="${clipId}">${areaShapeMarkup(a)}</clipPath>`;
      const clipped = svgEl('g', { 'clip-path': `url(#${clipId})` });
      const bg = svgEl('rect', { width: a.w, height: a.h, fill: 'transparent', class: 'kz-area-bg', 'data-area-bg': a.id });
      const els = svgEl('g');
      clipped.append(bg, els);
      g.append(clipped);
      L.areas.append(g);

      const guide = svgEl('g', { class: 'kz-guide', 'data-guide': a.id, transform: areaTransform(a) });
      let gm = areaShapeMarkup(a, 'class="kz-guide-line" vector-effect="non-scaling-stroke"');
      if (a.bleed) {
        // линия реза и безопасная зона для полиграфии
        const b = a.bleed, s = b + (a.safe || 0);
        gm += `<rect x="${b}" y="${b}" width="${a.w - 2 * b}" height="${a.h - 2 * b}" rx="${a.shape === 'ellipse' ? (a.w - 2 * b) / 2 : 0}" class="kz-trim" vector-effect="non-scaling-stroke"/>`;
        if (a.safe) gm += `<rect x="${s}" y="${s}" width="${a.w - 2 * s}" height="${a.h - 2 * s}" rx="${a.shape === 'ellipse' ? (a.w - 2 * s) / 2 : 0}" class="kz-safe" vector-effect="non-scaling-stroke"/>`;
      }
      guide.innerHTML = gm;
      L.guides.append(guide);
      areaNodes.set(a.id, { g, els, bg, guide, area: a });
    }
    drawMockup();
    drawElements();
    fit();
  }

  function drawMockup() {
    const { product, doc } = store.state;
    const side = store.side();
    const color = productColor(product, doc);
    drawnColor = doc.color;
    const m = side.mockup({ color, isDark: isDarkColor(color) });
    L.under.innerHTML = m.under || '';
    L.over.innerHTML = m.over || '';
  }

  // --- элементы ---
  function drawElements() {
    const { doc, ui } = store.state;
    const side = store.side();
    const alive = new Set();
    for (const a of side.areas) {
      const an = areaNodes.get(a.id);
      const bgc = doc.backgrounds[side.id + ':' + a.id] || 'transparent';
      if (an.bg.getAttribute('fill') !== bgc) an.bg.setAttribute('fill', bgc);
      const list = store.areaElements(side.id, a.id);
      let overflow = false;
      list.forEach((e, i) => {
        e = ui.trial?.find((item) => item.id === e.id) || e;
        alive.add(e.id);
        let n = nodes.get(e.id);
        if (!n) {
          n = { g: svgEl('g', { 'data-id': e.id, class: 'kz-el' }), sig: '' };
          nodes.set(e.id, n);
        }
        const sig = contentSig(e);
        if (sig !== n.sig) {
          n.g.innerHTML = innerMarkup(e, doc.assets);
          if (e.type === 'photoPrint') {
            n.g.prepend(svgEl('rect', { x: -e.w/2, y: -e.h/2, width: e.w, height: e.h, fill: 'none', 'pointer-events': 'all' }));
          }
          n.sig = sig;
        }
        const transform = transformOf(e);
        if (n.g.getAttribute('transform') !== transform) n.g.setAttribute('transform', transform);
        const opacity = e.opacity < 1 ? String(e.opacity) : null;
        if (n.g.getAttribute('opacity') !== opacity) {
          if (opacity === null) n.g.removeAttribute('opacity');
          else n.g.setAttribute('opacity', opacity);
        }
        n.g.style.display = e.hidden ? 'none' : '';
        n.g.classList.toggle('is-locked', !!e.locked);
        if (an.els.children[i] !== n.g) an.els.insertBefore(n.g, an.els.children[i] || null);
        if (!e.hidden) {
          const b = elementAABB(e);
          if (b.x < -0.5 || b.y < -0.5 || b.x2 > a.w + 0.5 || b.y2 > a.h + 0.5) overflow = true;
        }
      });
      an.guide.classList.toggle('is-active', a.id === ui.area);
      an.guide.classList.toggle('is-overflow', overflow);
      an.g.classList.toggle('is-active', a.id === ui.area);
    }
    for (const [id, n] of nodes) {
      if (!alive.has(id)) {
        n.g.remove();
        nodes.delete(id);
      }
    }
    drawOverlay();
  }

  // --- рамка выделения ---
  function handle(x, y, name, r) {
    return `<circle cx="${round(x, 3)}" cy="${round(y, 3)}" r="${round(r, 3)}" class="kz-h kz-h-${name}" data-h="${name}"/>`;
  }

  function frameMarkup(w, h, s, { sides, locked }) {
    const r = 5.5 / s, rot = 26 / s;
    let m = `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" class="kz-frame${locked ? ' is-locked' : ''}" vector-effect="non-scaling-stroke"/>`;
    if (locked) return m;
    m += `<path d="M0,${-h / 2}V${-h / 2 - rot}" class="kz-frame" vector-effect="non-scaling-stroke"/>`;
    m += `<circle cx="0" cy="${-h / 2 - rot}" r="${7 / s}" class="kz-h kz-h-rot" data-h="rot"/>`;
    for (const [n, x, y] of [['nw', -1, -1], ['ne', 1, -1], ['se', 1, 1], ['sw', -1, 1]]) m += handle((x * w) / 2, (y * h) / 2, n, r);
    if (sides) for (const [n, x, y] of [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]]) m += handle((x * w) / 2, (y * h) / 2, n, r * 0.8);
    return m;
  }

  function drawOverlay() {
    drawOverlayRaw();
    listeners.forEach((fn) => fn('overlay'));
  }

  function drawOverlayRaw() {
    const { ui, doc } = store.state;
    const sel = ui.trial || store.selected().filter((e) => e.side === ui.side);
    if (!sel.length || !store.side()) {
      L.overlay.innerHTML = '';
      return;
    }
    const a = store.area(ui.side, sel[0].area);
    if (!a) return;
    const s = pxPerMm();
    let m = '';
    if (ui.crop && sel.length === 1 && sel[0].id === ui.crop) {
      const e = sel[0], as = doc.assets[e.asset], k = e.w / e.crop.w;
      const fw = as.w * k, fh = as.h * e.h / e.crop.h;
      const fx = -e.w / 2 - e.crop.x * k, fy = -e.h / 2 - e.crop.y * e.h / e.crop.h;
      const ghost = { ...e, w: fw, h: fh };
      m += `<g transform="translate(${fx + fw / 2} ${fy + fh / 2})" opacity=".35" class="kz-ghost" data-crop="pan">${imageMarkup(ghost, doc.assets, { ghost: true })}</g>`;
      m += `<rect x="${-e.w / 2}" y="${-e.h / 2}" width="${e.w}" height="${e.h}" class="kz-crop-win" data-crop="pan" vector-effect="non-scaling-stroke"/>`;
      const r = 6 / s;
      for (const [n, x, y] of [['nw', -1, -1], ['ne', 1, -1], ['se', 1, 1], ['sw', -1, 1], ['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]]) {
        m += `<rect x="${(x * e.w) / 2 - r}" y="${(y * e.h) / 2 - r}" width="${2 * r}" height="${2 * r}" class="kz-h kz-h-crop" data-crop="${n}"/>`;
      }
      const flip = e.flipX || e.flipY ? ` scale(${e.flipX ? -1 : 1} ${e.flipY ? -1 : 1})` : '';
      L.overlay.innerHTML = `<g transform="${areaTransform(a)}"><g transform="translate(${e.x} ${e.y}) rotate(${e.rotation || 0})${flip}">${m}</g></g>`;
      return;
    }
    if (sel.length === 1) {
      const e = sel[0];
      m = `<g transform="translate(${round(e.x, 3)} ${round(e.y, 3)}) rotate(${round(e.rotation || 0, 3)})">${frameMarkup(e.w, e.h, s, { sides: e.type === 'shape', locked: e.locked })}</g>`;
    } else {
      const b = unionBox(sel.map(elementAABB));
      const w = b.x2 - b.x, h = b.y2 - b.y;
      for (const e of sel) {
        m += `<g transform="translate(${e.x} ${e.y}) rotate(${e.rotation || 0})"><rect x="${-e.w / 2}" y="${-e.h / 2}" width="${e.w}" height="${e.h}" class="kz-frame-sub" vector-effect="non-scaling-stroke"/></g>`;
      }
      m += `<g transform="translate(${b.x + w / 2} ${b.y + h / 2})">${frameMarkup(w, h, s, { locked: sel.some((e) => e.locked) })}</g>`;
    }
    const box = bounds(sel);
    const label = dimensions(box);
    const font = 12 / s;
    m += `<g class="kz-measure" transform="translate(${(box.x + box.x2) / 2} ${box.y2 + 16 / s})"><rect x="${-label.length * font * .31 - 5 / s}" y="${-font}" width="${label.length * font * .62 + 10 / s}" height="${font * 1.48}" rx="${4 / s}"/><text text-anchor="middle" font-size="${font}">${label}</text></g>`;
    L.overlay.innerHTML = `<g transform="${areaTransform(a)}">${m}</g>`;
  }

  /** Направляющие привязки к центру области */
  function showSnap(areaId, vx, hy, distance) {
    const a = store.area(store.state.ui.side, areaId);
    let m = '';
    if (vx) m += `<path d="M${a.w / 2},0V${a.h}" class="kz-snap" vector-effect="non-scaling-stroke"/>`;
    if (hy) m += `<path d="M0,${a.h / 2}H${a.w}" class="kz-snap" vector-effect="non-scaling-stroke"/>`;
    if (distance != null) m += `<text class="kz-reference" x="${a.w / 2}" y="${Math.max(11 / pxPerMm(), distance / 2)}" font-size="${12 / pxPerMm()}">От края зоны · ${cm(distance)} см</text>`;
    let g = L.guides.querySelector('.kz-snaps');
    if (!g) {
      g = svgEl('g', { class: 'kz-snaps' });
      L.guides.append(g);
    }
    g.setAttribute('transform', areaTransform(a));
    g.innerHTML = m;
  }

  store.subscribe((what) => {
    const { product, ui } = store.state;
    if (!product) return;
    if (what === 'load' || product.id + ':' + ui.side !== sideKey) return buildSide();
    if (what === 'color') return drawMockup();
    if (what === 'area' && focus) fit();
    if (what === 'doc' || what === 'area' || what === 'trial' || what === 'selection') {
      if (store.state.doc.color !== drawnColor) drawMockup(); // цвет мог вернуться через Undo
      return drawElements();
    }
    if (what === 'selection' || what === 'crop') return drawOverlay();
  });

  /** Экранный прямоугольник выделения (для плавающей панели над объектом) */
  function selectionRect() {
    const n = L.overlay.querySelector('.kz-frame, .kz-crop-win');
    return n ? n.getBoundingClientRect() : null;
  }

  return {
    svg,
    wrap,
    pxPerMm,
    fit,
    showSnap,
    redraw: drawElements,
    drawOverlay,
    selectionRect,
    onChange: (fn) => listeners.add(fn),
    areaNode: (id) => areaNodes.get(id)?.g,
    zoomAt,
    setZoom: (z) => zoomAt(z),
    getZoom: () => cam.z,
    panBy(dx, dy) {
      cam.px += dx;
      cam.py += dy;
      apply();
    },
    setInsets(v) {
      const same = ['top', 'right', 'bottom', 'left'].every((k) => insets[k] === v[k]);
      insets = v;
      if (!same) apply();
    },
    setFocus(v) {
      focus = v;
      fit();
    },
    getFocus: () => focus,
    camera: () => ({ z: cam.z, px: cam.px, py: cam.py, focus }),
    restoreCamera(v) { focus = v.focus; Object.assign(cam, { z: v.z, px: v.px, py: v.py }); apply(); },
    /** клиентские координаты → координаты области (мм) */
    toArea(areaId, cx, cy) {
      const g = areaNodes.get(areaId)?.g;
      const m = g?.getScreenCTM();
      if (!m) return { x: 0, y: 0 };
      const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
      return { x: p.x, y: p.y };
    },
  };
}
