// Мышь и касания на рабочей области: выделение, перемещение с привязкой
// к центру, масштаб за углы и стороны, поворот, обрезка картинки.

import { clamp, rot, elementAABB, unionBox, uid } from '../core/util.js';
import { applyCrop } from '../elements/image.js';

// прямые линии: высота — это только зона захвата, при масштабе не меняется
const FLAT = new Set(['line', 'dashed', 'dotted']);
const DIRS = { nw: [-1, -1], ne: [1, -1], se: [1, 1], sw: [-1, 1], n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

export function attachInteraction(store, canvas, { onRemeasure }) {
  const svg = canvas.svg;
  let g = null; // текущий жест

  /** Выделить элемент вместе с его группой */
  function withGroup(e) {
    if (!e.group) return [e.id];
    return store.state.doc.elements.filter((x) => x.group === e.group).map((x) => x.id);
  }

  // --- камера: перетаскивание пустого места, щипок двумя пальцами, колесо ---
  const pointers = new Map();
  let pinch = null, spaceDown = false;
  const stagePt = (x, y) => {
    const r = canvas.wrap.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };
  addEventListener('keydown', (e) => e.code === 'Space' && !e.target.closest?.('input, textarea, select') && (spaceDown = true));
  addEventListener('keyup', (e) => e.code === 'Space' && (spaceDown = false));

  function startPan(ev, deselect) {
    g = { type: 'pan', x: ev.clientX, y: ev.clientY, moved: 0, deselect };
    svg.setPointerCapture(ev.pointerId);
    svg.classList.add('is-panning');
  }

  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const p = stagePt(ev.clientX, ev.clientY);
    // щипок на тачпаде и колесо мыши — масштаб; плавная прокрутка двумя пальцами — сдвиг
    const zoomGesture = ev.ctrlKey || ev.deltaMode === 1 || (Math.abs(ev.deltaY) >= 50 && !ev.deltaX);
    if (zoomGesture) canvas.zoomAt(canvas.getZoom() * Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0018)), p.x, p.y);
    else canvas.panBy(-ev.deltaX, -ev.deltaY);
  }, { passive: false });

  svg.addEventListener('pointerdown', (ev) => {
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      // второй палец — щипок, начатое действие завершаем
      if (g) end();
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: canvas.getZoom(), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    if (ev.button === 1 || spaceDown) return startPan(ev, false);
    if (ev.button > 0) return;
    const { ui } = store.state;
    const t = ev.target;
    const hEl = t.closest('[data-h]');
    const cEl = t.closest('[data-crop]');
    const elNode = t.closest('.kz-el');
    const areaNode = t.closest('[data-area]');

    if (cEl && ui.crop) return start(ev, 'crop', { handle: cEl.dataset.crop });
    if (hEl) return start(ev, hEl.dataset.h === 'rot' ? 'rotate' : 'resize', { handle: hEl.dataset.h });

    if (elNode) {
      const e = store.el(elNode.dataset.id);
      if (!e) return;
      if (ui.crop && ui.crop !== e.id) store.setUI({ crop: null }, 'crop');
      if (e.area !== ui.area) store.setUI({ area: e.area }, 'area');
      let sel = ui.selection;
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
        const ids = withGroup(e);
        sel = sel.includes(e.id) ? sel.filter((id) => !ids.includes(id)) : [...sel, ...ids];
        sel = sel.filter((id) => store.el(id)?.area === e.area);
        store.select(sel);
        return;
      }
      if (!sel.includes(e.id)) store.select(withGroup(e));
      if (store.selected().some((x) => x.locked)) return;
      return start(ev, 'move', {});
    }

    if (ui.crop) store.setUI({ crop: null }, 'crop');
    if (areaNode && areaNode.dataset.area !== ui.area) store.setUI({ area: areaNode.dataset.area }, 'area');
    // пустое место: потянул — двигаем вид, просто кликнул — снимаем выделение
    startPan(ev, true);
  });

  function start(ev, type, extra) {
    const { ui } = store.state;
    const sel = store.selected();
    if (!sel.length) return;
    const areaId = sel[0].area;
    const p0 = canvas.toArea(areaId, ev.clientX, ev.clientY);
    g = { type, areaId, p0, id: uid('g'), start: sel.map((e) => structuredClone(e)), box: unionBox(sel.map(elementAABB)), ...extra };
    if (type === 'crop') g.start = [structuredClone(store.el(ui.crop))];
    svg.setPointerCapture(ev.pointerId);
    svg.classList.add('is-dragging');
    ev.preventDefault();
  }

  svg.addEventListener('pointermove', (ev) => {
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      canvas.panBy(m.x - pinch.m.x, m.y - pinch.m.y);
      pinch.m = m;
      const sp = stagePt(m.x, m.y);
      canvas.zoomAt((pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d, sp.x, sp.y);
      return;
    }
    if (!g) return;
    if (g.type === 'pan') {
      const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
      g.moved += Math.abs(dx) + Math.abs(dy);
      g.x = ev.clientX;
      g.y = ev.clientY;
      if (g.moved > 3) canvas.panBy(dx, dy);
      return;
    }
    const p = canvas.toArea(g.areaId, ev.clientX, ev.clientY);
    const a = store.area(store.state.ui.side, g.areaId);
    const s = canvas.pxPerMm();
    if (g.type === 'move') move(p, a, s, ev);
    else if (g.type === 'resize') resize(p, ev);
    else if (g.type === 'rotate') rotate(p, ev);
    else if (g.type === 'crop') crop(p);
  });

  const lift = (ev) => {
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinch = null;
    end();
  };
  function end() {
    if (!g) return;
    const was = g;
    g = null;
    svg.classList.remove('is-dragging', 'is-panning');
    if (was.type === 'pan') {
      if (was.deselect && was.moved <= 3 && store.state.ui.selection.length) store.select([]);
      return;
    }
    canvas.showSnap(was.areaId, false, false);
    store.endGesture();
    if (was.type === 'resize' && was.start.some((e) => e.type === 'text')) onRemeasure(was.start.map((e) => e.id));
  }
  svg.addEventListener('pointerup', lift);
  svg.addEventListener('pointercancel', lift);

  // --- перемещение ---
  function move(p, a, s, ev) {
    let dx = p.x - g.p0.x, dy = p.y - g.p0.y;
    const b = g.box, cx = (b.x + b.x2) / 2 + dx, cy = (b.y + b.y2) / 2 + dy;
    const tol = 6 / s;
    let sx = false, sy = false;
    if (!ev.altKey) {
      if (Math.abs(cx - a.w / 2) < tol) (dx += a.w / 2 - cx), (sx = true);
      if (Math.abs(cy - a.h / 2) < tol) (dy += a.h / 2 - cy), (sy = true);
    }
    canvas.showSnap(g.areaId, sx, sy);
    store.change(
      () => {
        for (const e0 of g.start) {
          const e = store.el(e0.id);
          // центр не уводим за пределы области печати
          e.x = clamp(e0.x + dx, 0, a.w);
          e.y = clamp(e0.y + dy, 0, a.h);
        }
      },
      { merge: g.id },
    );
  }

  // --- масштаб ---
  function resize(p, ev) {
    const [hx, hy] = DIRS[g.handle];
    if (g.start.length > 1) return resizeMany(p, hx, hy);
    const e0 = g.start[0];
    const th = e0.rotation || 0;
    const lp = rot(p.x - e0.x, p.y - e0.y, -th); // точка в осях элемента
    const ax = (-hx * e0.w) / 2, ay = (-hy * e0.h) / 2; // противоположный угол
    let w = e0.w, h = e0.h;
    const corner = hx && hy;
    const free = e0.type === 'shape' && e0.kind !== 'line' && (!corner || ev.shiftKey);
    if (corner && !free) {
      const dxv = hx * e0.w, dyv = hy * e0.h;
      const k = Math.max(((lp.x - ax) * dxv + (lp.y - ay) * dyv) / (dxv * dxv + dyv * dyv), 2 / Math.min(e0.w, e0.h));
      w = e0.w * k;
      h = FLAT.has(e0.kind) ? e0.h : e0.h * k;
    } else {
      if (hx) w = Math.max(2, (lp.x - ax) * hx);
      if (hy) h = Math.max(2, (lp.y - ay) * hy);
      if (FLAT.has(e0.kind)) h = e0.h;
    }
    const lc = { x: ax + (hx ? (hx * w) / 2 : 0), y: ay + (hy ? (hy * h) / 2 : 0) };
    if (!hx) lc.x = 0;
    if (!hy) lc.y = 0;
    const c = rot(lc.x, lc.y, th);
    store.change(
      () => {
        const e = store.el(e0.id);
        const k = w / e0.w;
        Object.assign(e, { w, h, x: e0.x + c.x, y: e0.y + c.y });
        if (e.type === 'text') {
          e.size = e0.size * k;
          if (e0.lineW) e.lineW = e0.lineW * k; // радиус дуги растёт вместе с текстом
          if (e0.shadow) e.shadow = { ...e0.shadow, dx: e0.shadow.dx * k, dy: e0.shadow.dy * k };
          e.strokeWidth = (e0.strokeWidth || 0) * k;
          if (e0.tbox) e.tbox = { x: e0.tbox.x * k, y: e0.tbox.y * k, w: e0.tbox.w * k, h: e0.tbox.h * k };
        }
        if (e.type === 'shape' && corner && !free) e.strokeWidth = (e0.strokeWidth || 0) * k;
      },
      { merge: g.id },
    );
  }

  function resizeMany(p, hx, hy) {
    const b = g.box;
    if (!hx || !hy) return;
    const ax = hx > 0 ? b.x : b.x2, ay = hy > 0 ? b.y : b.y2;
    const dxv = (b.x2 - b.x) * hx, dyv = (b.y2 - b.y) * hy;
    const k = Math.max(((p.x - ax) * dxv + (p.y - ay) * dyv) / (dxv * dxv + dyv * dyv), 0.05);
    store.change(
      () => {
        for (const e0 of g.start) {
          const e = store.el(e0.id);
          Object.assign(e, { x: ax + (e0.x - ax) * k, y: ay + (e0.y - ay) * k, w: e0.w * k, h: FLAT.has(e0.kind) ? e0.h : e0.h * k });
          if (e.type === 'text') {
            e.size = e0.size * k;
            if (e0.lineW) e.lineW = e0.lineW * k; // радиус дуги растёт вместе с текстом
            if (e0.shadow) e.shadow = { ...e0.shadow, dx: e0.shadow.dx * k, dy: e0.shadow.dy * k };
            e.strokeWidth = (e0.strokeWidth || 0) * k;
            if (e0.tbox) e.tbox = { x: e0.tbox.x * k, y: e0.tbox.y * k, w: e0.tbox.w * k, h: e0.tbox.h * k };
          }
        }
      },
      { merge: g.id },
    );
  }

  // --- поворот ---
  function rotate(p, ev) {
    const b = g.box;
    const single = g.start.length === 1;
    const c = single ? { x: g.start[0].x, y: g.start[0].y } : { x: (b.x + b.x2) / 2, y: (b.y + b.y2) / 2 };
    const ang = (q) => (Math.atan2(q.y - c.y, q.x - c.x) * 180) / Math.PI;
    let d = ang(p) - ang(g.p0);
    if (single) {
      let r = (g.start[0].rotation || 0) + d;
      const step = ev.shiftKey ? 15 : 45;
      const near = Math.round(r / step) * step;
      if (ev.shiftKey || Math.abs(r - near) < 4) r = near;
      d = r - (g.start[0].rotation || 0);
    } else if (ev.shiftKey) d = Math.round(d / 15) * 15;
    store.change(
      () => {
        for (const e0 of g.start) {
          const e = store.el(e0.id);
          const v = rot(e0.x - c.x, e0.y - c.y, d);
          e.x = c.x + v.x;
          e.y = c.y + v.y;
          e.rotation = (((e0.rotation || 0) + d + 540) % 360) - 180;
        }
      },
      { merge: g.id },
    );
  }

  // --- обрезка ---
  function crop(p) {
    const e0 = g.start[0];
    const as = store.state.doc.assets[e0.asset];
    const fx = e0.flipX ? -1 : 1, fy = e0.flipY ? -1 : 1;
    const lp = rot(p.x - g.p0.x, p.y - g.p0.y, -(e0.rotation || 0));
    const dx = lp.x * fx, dy = lp.y * fy;
    const k = e0.w / e0.crop.w;
    let c;
    if (g.handle === 'pan') {
      c = { ...e0.crop };
      c.x = clamp(e0.crop.x - dx / k, 0, as.w - c.w);
      c.y = clamp(e0.crop.y - dy / k, 0, as.h - c.h);
      store.change(() => (store.el(e0.id).crop = c), { merge: g.id, what: 'doc' });
      return;
    }
    const [hx, hy] = DIRS[g.handle];
    c = applyCrop(e0, as, { l: hx < 0 ? dx : 0, r: hx > 0 ? dx : 0, t: hy < 0 ? dy : 0, b: hy > 0 ? dy : 0 });
    // окно смещается вместе с краями — пересчитываем центр элемента
    const dcx = (c.x + c.w / 2 - (e0.crop.x + e0.crop.w / 2)) * k * fx;
    const dcy = (c.y + c.h / 2 - (e0.crop.y + e0.crop.h / 2)) * k * fy;
    const v = rot(dcx, dcy, e0.rotation || 0);
    store.change(
      () => {
        const e = store.el(e0.id);
        e.crop = { x: c.x, y: c.y, w: c.w, h: c.h };
        e.w = c.w * k;
        e.h = c.h * k;
        e.x = e0.x + v.x;
        e.y = e0.y + v.y;
      },
      { merge: g.id },
    );
  }

  return { busy: () => !!g };
}
