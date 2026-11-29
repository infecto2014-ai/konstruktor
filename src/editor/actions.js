// Команды редактора. Интерфейс вызывает только их — так проще добавлять
// новые кнопки и горячие клавиши, не трогая отрисовку.

import { uid, elementAABB, unionBox, isDarkColor } from '../core/util.js';
import { bounds, scaleElements } from './geometry.js';
import { productColor } from './canvas.js';
import { createText, measureText, textStyleProps } from '../elements/text.js';
import { createShape } from '../elements/shapes.js';
import { createImage, prepareImage } from '../elements/image.js';
import { assetHolders } from '../core/storage.js';
import { duplicateOf } from '../elements/index.js';

export function createActions(store, notify) {
  const S = store.state;
  let clipboard = null;

  const place = (e) => {
    const selection = store.selected();
    const target = selection[0];
    if (target?.placement && selection.every((item) => item.placement === target.placement)) {
      e.placement = target.placement;
      if (target.placementName) e.placementName = target.placementName;
    }
    e.side = S.ui.side;
    e.area = S.ui.area;
    return e;
  };

  function copyElements(elements) {
    const groups = new Map();
    return elements.map((element) => {
      const copy = duplicateOf(element);
      if (copy.group) {
        if (!groups.has(copy.group)) groups.set(copy.group, uid('g'));
        copy.group = groups.get(copy.group);
      }
      return copy;
    });
  }

  /** Список выделенных — в порядке слоёв */
  const selIds = () => S.ui.selection.filter((id) => store.el(id));

  const waiting = new Set();
  let measurement = Promise.resolve(), rt;
  function remeasure(ids) {
    const doc = S.doc;
    const next = async () => {
      if (doc !== S.doc) return;
      await measureCurrent(ids, doc);
    };
    measurement = measurement.then(next, next);
    return measurement;
  }
  async function measureCurrent(ids, doc) {
    for (const id of ids) {
      const e = store.el(id);
      if (!e || e.type !== 'text') continue;
      const original = structuredClone(e);
      const tb = await measureText(original);
      const cur = store.el(id);
      if (S.doc !== doc || cur !== e || ['text','font','size','weight','italic','spacing','lineHeight','align','strokeWidth','curve','shadow'].some((key) => JSON.stringify(e[key]) !== JSON.stringify(original[key]))) continue;
      // lineW — ширина прямой строки, от неё считается радиус текста по дуге
      store.change(() => Object.assign(cur, { tbox: tb, w: tb.w * (cur.stretchX || 1), h: tb.h }, tb.lineW != null ? { lineW: tb.lineW } : {}), { history: false });
    }
  }

  const A = {
    remeasure,
    flushMeasurements,

    resize(scale, trial = false) {
      const selected = store.selected();
      if (!selected.length || !Number.isFinite(scale) || scale <= 0 || selected.some((e) => e.locked)) return;
      const result = scaleElements(selected, scale, store.area());
      if (trial) return store.setUI({ trial: result }, 'trial');
      store.change(() => result.forEach((e) => Object.assign(store.el(e.id), e)));
    },
    acceptSize() {
      const result = S.ui.trial;
      if (result) store.change(() => result.forEach((e) => Object.assign(store.el(e.id), e)));
    },
    moveTo(axis, value) {
      const selected = store.selected();
      if (!selected.length || selected.some((e) => e.locked)) return;
      const b = bounds(selected);
      const area = store.area(), span = axis === 'x' ? b.w : b.h, limit = axis === 'x' ? area.w : area.h;
      value = Math.max(span / 2, Math.min(limit - span / 2, value));
      const delta = value - (axis === 'x' ? (b.x + b.x2) / 2 : (b.y + b.y2) / 2);
      store.change(() => selected.forEach((e) => { e[axis] += delta; }));
    },


    /** Новая надпись. style — готовый стиль текста (шрифт, цвет, дуга, тень…) */
    async addText(preset, style) {
      const a = store.area();
      const e = place(createText(a, preset));
      const under = S.doc.backgrounds[S.ui.side + ':' + S.ui.area] || productColor(S.product, S.doc);
      // стиль задан для своего кегля — обводку и тень подгоняем под размер области
      if (style) Object.assign(e, structuredClone(textStyleProps(style, e.size)));
      // на тёмном изделии или фоне — светлый текст, иначе его не видно
      if (isDarkColor(under) && isDarkColor(e.fill)) e.fill = '#ffffff';
      store.change((d) => d.elements.push(e));
      store.select([e.id]);
      await remeasure([e.id]);
      return e;
    },

    addShape(kind) {
      const e = place(createShape(kind, store.area()));
      const under = S.doc.backgrounds[S.ui.side + ':' + S.ui.area] || productColor(S.product, S.doc);
      if (isDarkColor(under) && e.fill !== 'none' && isDarkColor(e.fill)) e.fill = '#ffffff';
      if (isDarkColor(under) && e.stroke && e.stroke !== 'none' && isDarkColor(e.stroke)) e.stroke = '#ffffff';
      store.change((d) => d.elements.push(e));
      store.select([e.id]);
    },

    savePhotoTemplate(draft, newAssets, existingId) {
      const original = existingId && store.el(existingId);
      if (existingId && (!original || original.locked)) return;
      const e = original ? { ...original } : place(structuredClone(draft));
      if (original) {
        for (const key of ['layout', 'word', 'caption', 'date', 'ink', 'mono', 'slots', 'typeface', 'captionFont', 'codeKind', 'codeValue', 'w', 'h']) e[key] = structuredClone(draft[key]);
        if (e.w !== original.w || e.h !== original.h) {
          const area = store.area(e.side, e.area);
          let b = elementAABB(e);
          const scale = Math.min(1, area.w / (b.x2 - b.x), area.h / (b.y2 - b.y));
          e.w *= scale;
          e.h *= scale;
          b = elementAABB(e);
          e.x += Math.max(0, -b.x) - Math.max(0, b.x2 - area.w);
          e.y += Math.max(0, -b.y) - Math.max(0, b.y2 - area.h);
        }
      }
      store.change((d) => {
        Object.assign(d.assets, newAssets);
        if (original) d.elements[d.elements.indexOf(original)] = e;
        else d.elements.push(e);
      });
      store.select([e.id]);
      return e;
    },

    async addImageFile(file, at) {
      try {
        const asset = await prepareImage(file);
        const id = uid('a');
        const e = place(createImage(id, asset, store.area(), at));
        store.change((d) => {
          d.assets[id] = asset;
          d.elements.push(e);
        });
        store.select([e.id]);
        if (asset.w < 1000 && asset.h < 1000) notify('Картинка небольшого размера: для чёткой печати не растягивайте её сильно', 'warn');
        return e;
      } catch (err) {
        notify(err.message || 'Не удалось добавить картинку', 'error');
      }
    },

    async replaceImage(id, file) {
      try {
        const asset = await prepareImage(file);
        const aid = uid('a');
        store.change((d) => {
          d.assets[aid] = asset;
          const e = store.el(id);
          const k = Math.sqrt((e.w * e.h) / (asset.w * asset.h));
          Object.assign(e, { asset: aid, crop: { x: 0, y: 0, w: asset.w, h: asset.h }, w: asset.w * k, h: asset.h * k });
        });
      } catch (err) {
        notify(err.message, 'error');
      }
    },

    /** Изменить свойства выделенных (или одного id). merge — ключ жеста для ползунков. */
    set(props, { id, merge } = {}) {
      const ids = (id ? [id] : selIds()).filter((i) => !store.el(i)?.locked);
      if (!ids.length) return;
      store.change(() => ids.forEach((i) => Object.assign(store.el(i), props)), { merge });
      if (ids.some((i) => store.el(i)?.type === 'text') && ['text', 'font', 'size', 'weight', 'italic', 'spacing', 'lineHeight', 'align', 'strokeWidth', 'curve', 'shadow'].some((k) => k in props)) {
        remeasureSoon(ids);
      }
    },

    remove() {
      const ids = new Set(selIds().filter((id) => !store.el(id).locked));
      if (!ids.size) return;
      store.change((d) => (d.elements = d.elements.filter((e) => !ids.has(e.id))));
      store.select([]);
    },

    duplicate() {
      const list = S.doc.elements.filter((e) => S.ui.selection.includes(e.id));
      if (!list.length) return;
      const copies = copyElements(list);
      store.change((d) => d.elements.push(...copies));
      store.select(copies.map((e) => e.id));
    },

    copy() {
      const elements = S.doc.elements.filter((e) => S.ui.selection.includes(e.id));
      clipboard = {
        elements: structuredClone(elements),
        assets: Object.fromEntries(elements.flatMap(assetHolders).map((e) => [e.asset, structuredClone(S.doc.assets[e.asset])])),
      };
    },
    paste() {
      if (!clipboard?.elements.length) return;
      const a = store.area(), assets = {}, mapped = new Map();
      const copies = copyElements(clipboard.elements).map((e) => {
        for (const holder of assetHolders(e)) {
          if (!clipboard.assets[holder.asset]) continue;
          if (!mapped.has(holder.asset)) {
            const source = clipboard.assets[holder.asset];
            const target = S.doc.assets[holder.asset];
            const id = !target || target.src === source.src ? holder.asset : uid('a');
            assets[id] = source;
            mapped.set(holder.asset, id);
          }
          holder.asset = mapped.get(holder.asset);
        }
        if (e.side !== S.ui.side || e.area !== S.ui.area) {
          delete e.placement;
          delete e.placementName;
        }
        return { ...e, side: S.ui.side, area: S.ui.area, x: Math.min(e.x, a.w), y: Math.min(e.y, a.h) };
      });
      store.change((d) => { Object.assign(d.assets, assets); d.elements.push(...copies); });
      store.select(copies.map((e) => e.id));
    },

    /** Порядок слоёв внутри области: dir = 'up' | 'down' | 'top' | 'bottom' */
    order(dir) {
      const ids = new Set(selIds());
      if (!ids.size) return;
      store.change((d) => {
        const first = store.el([...ids][0]);
        const same = (e) => e.side === first.side && e.area === first.area;
        const layer = d.elements.filter(same);
        const others = d.elements.filter((e) => !same(e));
        const moved = layer.filter((e) => ids.has(e.id));
        const rest = layer.filter((e) => !ids.has(e.id));
        let res;
        if (dir === 'top') res = [...rest, ...moved];
        else if (dir === 'bottom') res = [...moved, ...rest];
        else {
          res = layer.slice();
          const step = dir === 'up' ? 1 : -1;
          const idx = res.map((e, i) => (ids.has(e.id) ? i : -1)).filter((i) => i >= 0);
          if (step > 0) idx.reverse();
          for (const i of idx) {
            const j = i + step;
            if (j < 0 || j >= res.length || ids.has(res[j].id)) continue;
            [res[i], res[j]] = [res[j], res[i]];
          }
        }
        d.elements = [...others, ...res];
      });
    },

    /** Поставить слой сразу над другим (перетаскивание в списке слоёв) */
    moveLayer(id, aboveId) {
      store.change((d) => {
        const e = d.elements.find((x) => x.id === id);
        d.elements = d.elements.filter((x) => x.id !== id);
        d.elements.splice(d.elements.findIndex((x) => x.id === aboveId) + 1, 0, e);
      });
    },

    toggle(prop, id) {
      const ids = id ? [id] : selIds();
      const v = !ids.every((i) => store.el(i)?.[prop]);
      store.change(() => ids.forEach((i) => (store.el(i)[prop] = v)));
      if (prop === 'hidden' && v) store.select(S.ui.selection.filter((i) => !ids.includes(i)));
    },

    separatePlacement(name) {
      const selected = store.selected();
      if (!selected.length || selected.some((e) => e.locked)) return;
      const id = uid('placement');
      store.change(() => selected.forEach((e) => Object.assign(e, { placement: id, placementName: name.trim() })));
    },
    group() {
      const ids = selIds();
      if (ids.length < 2) return;
      const g = uid('g');
      store.change(() => ids.forEach((i) => (store.el(i).group = g)));
      notify('Элементы сгруппированы', 'ok');
    },
    ungroup() {
      store.change(() => selIds().forEach((i) => delete store.el(i).group));
    },

    /** Выровнять по области печати: 'cx' | 'cy' | 'left' | 'right' | 'top' | 'bottom' */
    align(how) {
      const sel = store.selected();
      if (!sel.length) return;
      if (sel.some((e) => e.locked)) return;
      const a = store.area(S.ui.side, sel[0].area);
      const b = unionBox(sel.map(elementAABB));
      let dx = 0, dy = 0;
      if (how === 'cx') dx = a.w / 2 - (b.x + b.x2) / 2;
      if (how === 'cy') dy = a.h / 2 - (b.y + b.y2) / 2;
      if (how === 'left') dx = -b.x;
      if (how === 'right') dx = a.w - b.x2;
      if (how === 'top') dy = -b.y;
      if (how === 'bottom') dy = a.h - b.y2;
      store.change(() => sel.forEach((e) => ((e.x += dx), (e.y += dy))));
    },

    /** Вписать выделенное в область печати целиком */
    fitToArea() {
      const sel = store.selected();
      if (sel.length !== 1) return;
      const e = sel[0], a = store.area(S.ui.side, e.area);
      const b = elementAABB(e);
      const k = Math.min(a.w / (b.x2 - b.x), a.h / (b.y2 - b.y));
      if (e.locked) return;
      store.change(() => Object.assign(e, scaleElements(sel, k, a)[0], { x: a.w / 2, y: a.h / 2 }));
    },

    nudge(dx, dy) {
      const sel = store.selected().filter((e) => !e.locked);
      if (!sel.length) return;
      store.change(() => sel.forEach((e) => ((e.x += dx), (e.y += dy))), { merge: 'nudge' });
    },

    selectAll() {
      store.select(store.areaElements(S.ui.side, S.ui.area).filter((e) => !e.hidden).map((e) => e.id));
    },

    setBackground(color) {
      const k = S.ui.side + ':' + S.ui.area;
      store.change((d) => {
        if (color) d.backgrounds[k] = color;
        else delete d.backgrounds[k];
      });
    },

    setColor(id) {
      store.change((d) => (d.color = id), { what: 'color' });
    },
  };

  function flushMeasurements() {
    clearTimeout(rt);
    if (!waiting.size) return measurement;
    const ids = [...waiting];
    waiting.clear();
    return remeasure(ids);
  }
  function remeasureSoon(ids) {
    ids.forEach((id) => waiting.add(id));
    clearTimeout(rt);
    rt = setTimeout(flushMeasurements, 60);
  }

  return A;
}
