// Правая панель: настройки выбранного элемента или области печати.

import { h, uid, round } from '../core/util.js';
import { icon } from './icons.js';
import { createBinder, field, num, range, color, seg, iconBtn } from './controls.js';
import { FONTS, FONT_CATS, ensureFont, fontStack } from '../fonts/fonts.js';
import { PT_MM } from '../elements/text.js';
import { imageDpi, dpiVerdict, imageProcessors, ACCEPT, IMAGE_FILTERS } from '../elements/image.js';
import { MASKS, LIBRARY, shapePath } from '../elements/library.js';
import { TYPE_TITLES } from '../elements/index.js';

export function createProps(app, root) {
  const { store, actions } = app;
  const S = store.state;
  let binder = createBinder();
  let key = '';

  const one = () => store.selected()[0];

  let fio;
  /** Подгрузить кириллицу шрифта, когда его строка появилась в списке */
  function lazyFont(el, family) {
    fio ||= new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) {
        fio.unobserve(en.target);
        ensureFont(en.target.dataset.font, 'Привет, мир');
      }
    }, { rootMargin: '120px' });
    el.dataset.font = family;
    fio.observe(el);
  }
  const gest = () => uid('p');
  const setter = (k, map = (v) => v) => (v, g) => actions.set({ [k]: map(v) }, { merge: g });

  function section(title, ...kids) {
    return h('section', { class: 'kz-sec' }, title ? h('h4', null, title) : null, ...kids);
  }

  // ---------- нет выделения: область печати ----------
  function areaView() {
    const side = store.side();
    const a = store.area();
    if (!a) return [];
    const bgKey = side.id + ':' + a.id;
    const trim = a.bleed ? `${a.w - 2 * a.bleed} × ${a.h - 2 * a.bleed} мм (+${a.bleed} мм вылеты)` : `${a.w} × ${a.h} мм`;
    const out = [
      section(null,
        h('div', { class: 'kz-area-card' },
          h('span', { class: 'kz-area-dot' }),
          h('div', null, h('b', null, a.title), h('small', null, side.title === a.title || S.product.sides.length === 1 ? trim : `${side.title} · ${trim}`)))),
    ];
    if (side.areas.length > 1) {
      out.push(section('Область печати', h('div', { class: 'kz-chips' }, side.areas.map((x) =>
        h('button', { class: 'kz-chip' + (x.id === a.id ? ' is-on' : ''), onclick: () => store.setUI({ area: x.id, selection: [] }, 'area') }, x.title)))));
    }
    out.push(section('Фон области', color(binder, { get: () => S.doc.backgrounds[bgKey] || 'none', set: (v) => actions.setBackground(v === 'none' ? null : v), allowNone: true, gesture: gest })));
    if (S.product.colors) {
      out.push(section('Цвет изделия', h('div', { class: 'kz-swatches' }, S.product.colors.map((c) =>
        h('button', { class: 'kz-swatch' + (c.id === S.doc.color ? ' is-on' : ''), style: `--sw:${c.hex}`, title: c.name, 'aria-label': c.name, onclick: () => actions.setColor(c.id) })))));
    }
    out.push(section('С чего начать',
      h('div', { class: 'kz-start' },
        h('button', { class: 'kz-start-b', onclick: () => app.pickFile(), html: icon('image', 22) + '<span>Добавить фото</span>' }),
        h('button', { class: 'kz-start-b', onclick: () => actions.addText(), html: icon('text', 22) + '<span>Добавить текст</span>' }),
        h('button', { class: 'kz-start-b', onclick: () => app.openPanel('shapes'), html: icon('shapes', 22) + '<span>Фигуры</span>' })),
      h('p', { class: 'kz-note' }, a.bleed
        ? 'Пунктир — линия реза. Важные элементы держите внутри внутренней рамки, фон тяните до внешнего края.'
        : 'Всё, что выходит за пунктирную рамку, не будет напечатано.')));
    return out;
  }

  // ---------- общие для любого элемента ----------
  function common(sel) {
    const e = sel[0];
    const single = sel.length === 1;
    const locked = sel.some((x) => x.locked);
    const grouped = sel.length > 1 && sel.every((x) => x.group && x.group === e.group);
    const head = h('div', { class: 'kz-props-head' },
      h('b', null, single ? TYPE_TITLES[e.type] : `Выбрано: ${sel.length}`),
      h('div', { class: 'kz-row' },
        iconBtn('copy', 'Дублировать (Ctrl+D)', () => actions.duplicate()),
        iconBtn(locked ? 'lock' : 'unlock', locked ? 'Разблокировать' : 'Заблокировать', () => actions.toggle('locked'), locked ? 'is-on' : ''),
        iconBtn('trash', 'Удалить (Delete)', () => actions.remove(), 'kz-ib-danger')));
    const arrange = section('Расположение',
      h('div', { class: 'kz-row kz-row-wrap' },
        iconBtn('alignCx', 'По центру горизонтально', () => actions.align('cx')),
        iconBtn('alignCy', 'По центру вертикально', () => actions.align('cy')),
        iconBtn('top', 'На передний план', () => actions.order('top')),
        iconBtn('up', 'Выше', () => actions.order('up')),
        iconBtn('down', 'Ниже', () => actions.order('down')),
        iconBtn('bottom', 'На задний план', () => actions.order('bottom')),
        single ? iconBtn('flipH', 'Отразить по горизонтали', () => actions.set({ flipX: !e.flipX })) : null,
        single ? iconBtn('flipV', 'Отразить по вертикали', () => actions.set({ flipY: !e.flipY })) : null,
        sel.length > 1 ? iconBtn(grouped ? 'ungroup' : 'group', grouped ? 'Разгруппировать' : 'Сгруппировать (Ctrl+G)', () => (grouped ? actions.ungroup() : actions.group())) : null,
        single ? iconBtn('fit', 'Вписать в область печати', () => actions.fitToArea()) : null));
    if (!single) return [head, arrange];
    const el = () => one() || e;
    const ratio = e.type !== 'shape';
    const geo = section('Размер и положение',
      h('div', { class: 'kz-grid2' },
        field('X', num(binder, { get: () => el().x, set: (v) => actions.set({ x: v }), unit: 'мм' })),
        field('Y', num(binder, { get: () => el().y, set: (v) => actions.set({ y: v }), unit: 'мм' })),
        field('Ширина', num(binder, { get: () => el().w, min: 1, unit: 'мм', set: (v) => resizeTo(v, null, ratio) })),
        field('Высота', num(binder, { get: () => el().h, min: 1, unit: 'мм', set: (v) => resizeTo(null, v, ratio) })),
      ),
      field('Поворот', range(binder, { get: () => round(el().rotation || 0, 0), set: setter('rotation'), min: -180, max: 180, step: 1, fmt: (v) => v + '°', gesture: gest })),
      field('Прозрачность', range(binder, { get: () => round((el().opacity ?? 1) * 100, 0), set: setter('opacity', (v) => v / 100), min: 5, max: 100, step: 1, fmt: (v) => v + '%', gesture: gest })));
    return [head, geo, arrange];
  }

  function resizeTo(w, hh, keep) {
    const e = one();
    if (!e) return;
    let nw = w ?? e.w, nh = hh ?? e.h;
    if (keep) {
      const k = w != null ? w / e.w : hh / e.h;
      nw = e.w * k;
      nh = e.h * k;
      if (e.type === 'text') return actions.set({ size: e.size * k, w: nw, h: nh, strokeWidth: (e.strokeWidth || 0) * k });
    }
    actions.set({ w: nw, h: e.kind === 'line' ? e.h : nh });
  }

  // ---------- текст ----------
  function textView() {
    const e = () => one();
    const ta = h('textarea', { class: 'kz-ta', rows: 3, 'aria-label': 'Текст надписи', spellcheck: 'true' });
    let g = null;
    ta.addEventListener('focus', () => (g = gest()));
    ta.addEventListener('input', () => actions.set({ text: ta.value }, { merge: g }));
    binder.add(() => document.activeElement !== ta && (ta.value = e().text));
    app.focusText = () => {
      ta.focus();
      ta.select();
    };
    // кнопка шрифта показывает его название его же начертанием, по клику — визуальный список
    const fontBtn = h('button', { class: 'kz-fontbtn', 'aria-haspopup': 'listbox', onclick: () => toggleFonts() });
    binder.add(() => {
      fontBtn.innerHTML = `<span style="font-family:${fontStack(e().font)}">${e().font}</span>${icon('down', 16)}`;
      ensureFont(e().font, e().font);
    });
    const fontList = h('div', { class: 'kz-fontlist', hidden: true, role: 'listbox', 'aria-label': 'Шрифты' });
    let fontCat = 'all';
    function toggleFonts(open = fontList.hidden) {
      fontList.hidden = !open;
      if (open) drawFonts();
    }
    app.openFonts = () => toggleFonts(true);
    function drawFonts() {
      const q = h('input', { class: 'kz-in kz-search', type: 'search', placeholder: 'Найти шрифт', 'aria-label': 'Найти шрифт' });
      const cats = h('div', { class: 'kz-chips kz-chips-s' },
        [{ id: 'all', title: 'Все' }, ...FONT_CATS].map((c) => h('button', { class: 'kz-chip' + (c.id === fontCat ? ' is-on' : ''), onclick: () => ((fontCat = c.id), drawFonts()) }, c.title)));
      const list = h('div', { class: 'kz-fonts' });
      const fill = () => {
        const s = q.value.trim().toLowerCase();
        list.replaceChildren(...FONTS.filter((f) => (fontCat === 'all' || f.cat === fontCat) && (!s || f.family.toLowerCase().includes(s))).map((f) => {
          const b = h('button', {
            class: 'kz-font' + (f.family === e().font ? ' is-on' : ''), role: 'option', title: f.family,
            onclick: async () => {
              await ensureFont(f.family, e().text, e().weight);
              actions.set({ font: f.family });
              toggleFonts(false);
            },
          }, h('span', { style: `font-family:${fontStack(f.family)}` }, 'Привет, мир'), h('small', null, f.family));
          // загружаем только кириллицу шрифта, когда строка видна
          lazyFont(b, f.family);
          return b;
        }));
      };
      q.addEventListener('input', fill);
      fill();
      fontList.replaceChildren(q, cats, list);
      requestAnimationFrame(() => list.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }));
    }
    return [
      section('Надпись', ta),
      section('Шрифт', fontBtn, fontList,
        field('Размер', num(binder, { get: () => e().size / PT_MM, set: (v) => actions.set({ size: v * PT_MM }), min: 4, unit: 'пт', digits: 0 })),
        h('span', { class: 'kz-f-l' }, 'Цвет'),
        color(binder, { get: () => e().fill, set: (v, g2) => actions.set({ fill: v }, { merge: g2 }), gesture: gest }),
        h('div', { class: 'kz-row kz-row-wrap' },
          seg(binder, { multi: true, get: (k) => (k === 'bold' ? e().weight >= 600 : e().italic), set: (v, k) => actions.set(k === 'bold' ? { weight: v ? 700 : 400 } : { italic: v }), options: [{ value: 'bold', icon: 'bold', title: 'Жирный' }, { value: 'italic', icon: 'italic', title: 'Курсив' }] }),
          seg(binder, { get: () => e().align, set: (v) => actions.set({ align: v }), options: [{ value: 'left', icon: 'alignL', title: 'По левому краю' }, { value: 'center', icon: 'alignC', title: 'По центру' }, { value: 'right', icon: 'alignR', title: 'По правому краю' }] }))),
      section('Изгиб',
        field('Дуга', range(binder, { get: () => round(e().curve || 0, 0), set: setter('curve'), min: -100, max: 100, step: 1, fmt: (v) => (v ? (v > 0 ? 'арка ' : 'улыбка ') + Math.abs(v) : 'нет'), gesture: gest })),
        h('div', { class: 'kz-row kz-row-wrap' },
          [['Прямо', 0], ['Арка', 45], ['Улыбка', -45], ['Круг', 100]].map(([t, v]) => h('button', { class: 'kz-chip', onclick: () => actions.set({ curve: v }) }, t)))),
      section('Тень',
        h('div', { class: 'kz-row kz-row-wrap' },
          h('button', { class: 'kz-chip', onclick: () => actions.set({ shadow: null }) }, 'Нет'),
          h('button', { class: 'kz-chip', onclick: () => actions.set({ shadow: { dx: e().size * 0.06, dy: e().size * 0.06, color: '#16141b', opacity: 1 } }) }, 'Жёсткая'),
          h('button', { class: 'kz-chip', onclick: () => actions.set({ shadow: { dx: e().size * 0.08, dy: e().size * 0.08, color: '#e5007d', opacity: 1 } }) }, 'Цветная'),
          h('button', { class: 'kz-chip', onclick: () => actions.set({ shadow: { dx: e().size * 0.04, dy: e().size * 0.04, color: '#00a0dc', opacity: 0.85 } }) }, 'Ретро')),
        h('div', { class: 'kz-shadow-ctl' },
          field('Смещение', range(binder, { get: () => round(e().shadow ? Math.hypot(e().shadow.dx, e().shadow.dy) : 0, 1), set: (v, g2) => { const s = e().shadow || { color: '#16141b', opacity: 1 }; actions.set({ shadow: v ? { ...s, dx: v / Math.SQRT2, dy: v / Math.SQRT2 } : null }, { merge: g2 }); }, min: 0, max: Math.max(4, round(e().size * 0.3, 1)), step: 0.1, fmt: (v) => (v ? v + ' мм' : 'нет'), gesture: gest })),
          color(binder, { get: () => e().shadow?.color || 'none', set: (v, g2) => actions.set({ shadow: { dx: e().size * 0.06, dy: e().size * 0.06, opacity: 1, ...(e().shadow || {}), color: v } }, { merge: g2 }), gesture: gest }))),
      section('Интервалы',
        field('Между буквами', range(binder, { get: () => round((e().spacing || 0) * 100, 0), set: setter('spacing', (v) => v / 100), min: -10, max: 60, step: 1, fmt: (v) => v + '%', gesture: gest })),
        field('Между строками', range(binder, { get: () => round(e().lineHeight || 1.2, 2), set: setter('lineHeight'), min: 0.8, max: 2.4, step: 0.05, fmt: (v) => v.toFixed(2), gesture: gest }))),
      section('Обводка',
        field('Толщина', range(binder, { get: () => round(e().strokeWidth || 0, 1), set: setter('strokeWidth'), min: 0, max: Math.max(3, round(e().size * 0.25, 1)), step: 0.1, fmt: (v) => (v ? v + ' мм' : 'нет'), gesture: gest })),
        color(binder, { get: () => e().stroke, set: (v, g2) => actions.set({ stroke: v, strokeWidth: e().strokeWidth || round(e().size * 0.06, 1) }, { merge: g2 }), gesture: gest })),
    ];
  }

  // ---------- картинка ----------
  function imageView() {
    const e = () => one();
    const q = h('div', { class: 'kz-dpi' });
    binder.add(() => {
      const d = imageDpi(e(), S.doc.assets);
      const v = dpiVerdict(d);
      q.className = 'kz-dpi is-' + v.level;
      q.innerHTML = `<b>${d} dpi</b><span>${v.text}</span>`;
    });
    const cropOn = () => S.ui.crop === e().id;
    const cropBtn = h('button', { class: 'kz-btn kz-btn-ghost', onclick: () => store.setUI({ crop: cropOn() ? null : e().id }, 'crop') });
    binder.add(() => (cropBtn.innerHTML = icon(cropOn() ? 'check' : 'crop', 18) + `<span>${cropOn() ? 'Готово' : 'Обрезать'}</span>`));
    const reset = h('button', {
      class: 'kz-btn kz-btn-ghost',
      onclick: () => {
        const el = e(), a = S.doc.assets[el.asset];
        const k = el.w / el.crop.w;
        actions.set({ crop: { x: 0, y: 0, w: a.w, h: a.h }, w: a.w * k, h: a.h * k });
      },
    }, 'Сбросить обрезку');
    const file = h('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: () => file.files[0] && actions.replaceImage(e().id, file.files[0]) });
    const procs = imageProcessors.map((p) =>
      h('button', {
        class: 'kz-btn kz-btn-ghost',
        html: icon('sparkle', 18) + `<span>${p.title}</span>`,
        onclick: async () => app.runProcessor(p, e().id),
      }));
    // фильтры: миниатюры самой картинки с тем же эффектом (CSS-аналог SVG-фильтра)
    const CSSF = { none: '', bw: 'grayscale(1)', sepia: 'sepia(.85)', vivid: 'saturate(1.7)', warm: 'sepia(.25) saturate(1.3) hue-rotate(-10deg)', cold: 'saturate(1.1) hue-rotate(15deg) brightness(1.03)', fade: 'contrast(.8) brightness(1.12) saturate(.75)', contrast: 'contrast(1.45)' };
    const src = S.doc.assets[e().asset]?.src;
    const filters = h('div', { class: 'kz-filters' },
      (IMAGE_FILTERS || []).map((f) => {
        const b = h('button', { class: 'kz-filter', title: f.title, onclick: () => actions.set({ filter: f.id === 'none' ? null : f.id }) },
          h('img', { src, alt: '', style: `filter:${CSSF[f.id] || ''}` }), h('span', null, f.title));
        binder.add(() => b.classList.toggle('is-on', (e().filter || 'none') === f.id));
        return b;
      }));
    const masks = h('div', { class: 'kz-masks' },
      [{ kind: null, title: 'Без рамки' }, ...MASKS].map((m) => {
        const b = h('button', { class: 'kz-mask', title: m.title, 'aria-label': m.title, onclick: () => actions.set({ mask: m.kind }),
          html: m.kind ? `<svg viewBox="-12 -12 24 24" width="26" height="26"><path d="${shapePath(m.kind, 20, 20)}" fill="currentColor"/></svg>` : icon('close', 18) });
        binder.add(() => b.classList.toggle('is-on', (e().mask || null) === m.kind));
        return b;
      }));
    return [
      section('Качество печати', q),
      section('Форма фото', masks,
        field('Рамка', range(binder, { get: () => round(e().border?.width || 0, 1), set: (v, g2) => actions.set({ border: v ? { color: e().border?.color || '#ffffff', width: v } : null }, { merge: g2 }), min: 0, max: 15, step: 0.5, fmt: (v) => (v ? v + ' мм' : 'нет'), gesture: gest })),
        color(binder, { get: () => e().border?.color || 'none', set: (v, g2) => actions.set({ border: { width: e().border?.width || 3, color: v } }, { merge: g2 }), gesture: gest })),
      section('Фильтр', filters),
      section('Изображение',
        h('div', { class: 'kz-row kz-row-wrap' }, cropBtn, reset,
          h('button', { class: 'kz-btn kz-btn-ghost', onclick: () => file.click(), html: icon('upload', 18) + '<span>Заменить</span>' }), file, ...procs),
        h('p', { class: 'kz-note' }, 'В режиме обрезки тяните за квадратики по краям, а саму картинку — внутри рамки.')),
    ];
  }

  // ---------- фигура ----------
  function shapeView() {
    const e = () => one();
    const line = e().kind === 'line' || !!LIBRARY.find((x) => x.kind === e().kind)?.line;
    const out = [];
    if (!line) out.push(section('Заливка', color(binder, { get: () => e().fill, set: (v, g) => actions.set({ fill: v }, { merge: g }), allowNone: true, gesture: gest })));
    out.push(section(line ? 'Линия' : 'Контур',
      field('Толщина', range(binder, { get: () => round(e().strokeWidth || 0, 1), set: (v, g) => actions.set({ strokeWidth: v, ...(e().stroke === 'none' && v ? { stroke: '#16141b' } : {}) }, { merge: g }), min: line ? 0.5 : 0, max: 20, step: 0.5, fmt: (v) => (v ? v + ' мм' : 'нет'), gesture: gest })),
      color(binder, { get: () => e().stroke, set: (v, g) => actions.set({ stroke: v, ...(!line && !e().strokeWidth ? { strokeWidth: 2 } : {}) }, { merge: g }), allowNone: !line, gesture: gest })));
    if (e().kind === 'rect') out.push(section('Скругление', range(binder, { get: () => round(e().radius || 0, 0), set: setter('radius'), min: 0, max: Math.round(Math.min(e().w, e().h) / 2), step: 1, fmt: (v) => v + ' мм', gesture: gest })));
    if (e().kind === 'star') out.push(section('Лучей', range(binder, { get: () => e().points || 5, set: setter('points'), min: 3, max: 12, step: 1, gesture: gest })));
    if (e().kind === 'polygon') out.push(section('Углов', range(binder, { get: () => e().sides || 6, set: setter('sides'), min: 3, max: 12, step: 1, gesture: gest })));
    return out;
  }

  function render() {
    binder = createBinder();
    app.focusText = null;
    const sel = store.selected();
    let kids;
    if (!sel.length) kids = areaView();
    else {
      kids = common(sel);
      if (sel.length === 1) {
        const t = sel[0].type;
        kids.splice(1, 0, ...(t === 'text' ? textView() : t === 'image' ? imageView() : shapeView()));
      }
    }
    root.replaceChildren(...kids);
    binder.sync();
    root.classList.toggle('has-selection', sel.length > 0);
  }

  store.subscribe((what) => {
    if (!S.product) return;
    const sel = store.selected();
    const k = [S.ui.side, S.ui.area, S.doc.color, sel.map((e) => e.id + e.type + (e.kind || '') + !!e.locked + (e.group || '')).join()].join('|');
    if (k !== key || what === 'load') {
      key = k;
      render();
    } else binder.sync();
  });

  return { render };
}
