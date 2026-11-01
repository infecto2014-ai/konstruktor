// Команды редактора. Интерфейс вызывает только их — так проще добавлять
// новые кнопки и горячие клавиши, не трогая отрисовку.

import { uid, elementAABB, unionBox, isDarkColor } from '../core/util.js';
import { productColor } from './canvas.js';
import { createText, measureText, textStyleProps } from '../elements/text.js';
import { createShape } from '../elements/shapes.js';
import { createImage, prepareImage } from '../elements/image.js';
import { duplicateOf } from '../elements/index.js';

export function createActions(store, notify) {
  const S = store.state;
  let clipboard = null;

  const place = (e) => {
    e.side = S.ui.side;
    e.area = S.ui.area;
    return e;
  };

  /** Список выделенных — в порядке слоёв */
  const selIds = () => S.ui.selection.filter((id) => store.el(id));

  async function remeasure(ids) {
    for (const id of ids) {
      const e = store.el(id);
      if (!e || e.type !== 'text') continue;
      const tb = await measureText(e);
      const cur = store.el(id);
      if (!cur) continue;
      // lineW — ширина прямой строки, от неё считается радиус текста по дуге
      store.change(() => Object.assign(cur, { tbox: tb, w: tb.w, h: tb.h }, tb.lineW != null ? { lineW: tb.lineW } : {}), { history: false });
    }
  }

  const A = {
    remeasure,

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

    /** Шаблон: набор элементов, вписанный в активную область, одной группой */
    async addTemplate(t) {
      const a = store.area();
      const g = uid('g');
      const els = t.build(a).map((e) => ({ ...e, id: uid(), side: S.ui.side, area: S.ui.area, group: g }));
      const under = S.doc.backgrounds[S.ui.side + ':' + S.ui.area] || productColor(S.product, S.doc);
      if (isDarkColor(under)) {
        for (const e of els) {
          if (e.fill && e.fill !== 'none' && isDarkColor(e.fill)) e.fill = '#ffffff';
          if (e.type === 'shape' && e.stroke && e.stroke !== 'none' && isDarkColor(e.stroke)) e.stroke = '#ffffff';
        }
      }
      store.change((d) => d.elements.push(...els));
      store.select(els.map((e) => e.id));
      await remeasure(els.map((e) => e.id));
      notify('Шаблон добавлен. Дважды щёлкните по надписи, чтобы изменить текст', 'ok');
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
      const ids = id ? [id] : selIds();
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
      // копия группы — новая группа, одиночная копия — без группы
      const g = list.length > 1 && list.every((e) => e.group && e.group === list[0].group) ? uid('g') : null;
      const copies = list.map((e) => ({ ...duplicateOf(e), group: g }));
      store.change((d) => d.elements.push(...copies));
      store.select(copies.map((e) => e.id));
    },

    copy() {
      clipboard = S.doc.elements.filter((e) => S.ui.selection.includes(e.id)).map((e) => structuredClone(e));
    },
    paste() {
      if (!clipboard?.length) return;
      const a = store.area();
      const copies = clipboard.map((e) => {
        const c = duplicateOf(e, 8);
        c.side = S.ui.side;
        c.area = S.ui.area;
        c.x = Math.min(c.x, a.w);
        c.y = Math.min(c.y, a.h);
        return c;
      });
      store.change((d) => d.elements.push(...copies));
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
      A.set({ w: e.w * k, h: e.h * k, x: a.w / 2, y: a.h / 2, ...(e.type === 'text' ? { size: e.size * k } : {}) });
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

  let rt;
  function remeasureSoon(ids) {
    clearTimeout(rt);
    rt = setTimeout(() => remeasure(ids), 60);
  }

  return A;
}
