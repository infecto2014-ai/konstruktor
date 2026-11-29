// Состояние конструктора: документ (то, что сохраняется и уходит в заказ)
// и состояние интерфейса. История Undo/Redo хранит только лёгкую часть
// документа — картинки лежат в doc.assets и в снимки не попадают.

import { clone } from './util.js';

const HISTORY_LIMIT = 100;

export function createDoc(product) {
  return {
    version: 1,
    id: null,
    name: product.title,
    productId: product.id,
    color: product.defaultColor || null,
    elements: [],
    backgrounds: {}, // 'side:area' → '#hex'
    assets: {}, // id → { src, w, h, name }
    order: { size: product.sizes ? 'M' : null, quantity: 1 },
    updated: Date.now(),
  };
}

/**
 * Зона могла переехать на другой вид изделия (печать на рукаве раньше была на виде спереди).
 * Элементы и фоны такой зоны переносим туда, где она есть теперь.
 */
function migrateAreas(product, doc) {
  const home = {};
  for (const s of product.sides) for (const a of s.areas) home[a.id] ??= s.id;
  const ok = (side, area) => product.sides.some((s) => s.id === side && s.areas.some((a) => a.id === area));
  for (const e of doc.elements) if (!ok(e.side, e.area) && home[e.area]) e.side = home[e.area];
  for (const key of Object.keys(doc.backgrounds)) {
    const [side, area] = key.split(':');
    if (!ok(side, area) && home[area]) {
      doc.backgrounds[home[area] + ':' + area] = doc.backgrounds[key];
      delete doc.backgrounds[key];
    }
  }
}

const snap = (doc) => JSON.stringify({ elements: doc.elements, backgrounds: doc.backgrounds, color: doc.color, order: doc.order });

export function createStore() {
  const listeners = new Set();
  const state = {
    product: null,
    doc: null,
    ui: { side: null, area: null, selection: [], view: 'edit', crop: null, panel: 'catalog', mugAngle: 0, mugHot: true },
  };
  let past = [], future = [], pending = null;

  const emit = (what) => listeners.forEach((fn) => fn(what, state));

  const api = {
    state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit,

    /** Загрузить изделие и документ (новый или открытый проект) */
    load(product, doc) {
      state.product = product;
      state.doc = doc;
      doc.backgrounds ??= {};
      doc.assets ??= {};
      doc.order ??= { size: product.sizes ? 'M' : null, quantity: 1 };
      migrateAreas(product, doc);
      const side = product.sides[0];
      Object.assign(state.ui, { side: side.id, area: side.areas[0]?.id, selection: [], crop: null, view: 'edit', trial: null, keepRatio: true });
      past = [];
      future = [];
      emit('load');
    },

    /**
     * Изменить документ. mutate(doc) правит его на месте.
     * opts.merge — склеить с предыдущим шагом истории (перетаскивание, ползунки).
     */
    change(mutate, opts = {}) {
      const before = snap(state.doc);
      state.ui.trial = null;
      mutate(state.doc);
      state.doc.updated = Date.now();
      if (opts.history !== false) {
        if (opts.merge && pending === opts.merge) {
          /* тот же жест — не плодим шаги */
        } else {
          past.push(before);
          if (past.length > HISTORY_LIMIT) past.shift();
          future = [];
        }
        pending = opts.merge || null;
      }
      emit(opts.what || 'doc');
    },

    endGesture() {
      pending = null;
    },

    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,

    undo() {
      if (!past.length) return;
      future.push(snap(state.doc));
      restore(past.pop());
    },
    redo() {
      if (!future.length) return;
      past.push(snap(state.doc));
      restore(future.pop());
    },

    setUI(patch, what = 'ui') {
      if (what !== 'trial') state.ui.trial = null;
      Object.assign(state.ui, patch);
      emit(what);
    },

    select(ids) {
      state.ui.trial = null;
      state.ui.selection = [...new Set(ids)].filter((id) => {
        const e = api.el(id);
        return e && e.side === state.ui.side && e.area === state.ui.area;
      });
      if (state.ui.crop && !ids.includes(state.ui.crop)) state.ui.crop = null;
      emit('selection');
    },

    // --- выборки ---
    side: () => state.product.sides.find((s) => s.id === state.ui.side),
    area: (sideId = state.ui.side, areaId = state.ui.area) =>
      state.product.sides.find((s) => s.id === sideId)?.areas.find((a) => a.id === areaId),
    el: (id) => state.doc.elements.find((e) => e.id === id),
    selected: () => state.ui.selection.map((id) => api.el(id)).filter(Boolean),
    areaElements: (sideId, areaId) => state.doc.elements.filter((e) => e.side === sideId && e.area === areaId),
    exportDoc: () => clone(state.doc),
  };

  function restore(s) {
    const d = JSON.parse(s);
    state.ui.trial = null;
    Object.assign(state.doc, d);
    state.ui.selection = state.ui.selection.filter((id) => api.el(id));
    state.ui.crop = null;
    pending = null;
    emit('doc');
  }

  return api;
}
