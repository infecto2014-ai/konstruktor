// Правая панель: настройки выбранного элемента или области печати.

import { h, uid, round } from '../core/util.js';
import { bounds, comparisonSizes, dimensions, cm } from '../editor/geometry.js';
import { icon } from './icons.js';
import { createBinder, field, num, range, color, seg, iconBtn } from './controls.js';
import { FONTS, FONT_CATS, ensureFont, fontStack } from '../fonts/fonts.js';
import { PT_MM } from '../elements/text.js';
import { imageDpi, dpiVerdict, imageProcessors, ACCEPT, IMAGE_FILTERS } from '../elements/image.js';
import { MASKS, LIBRARY, shapePath } from '../elements/library.js';
import { openPhotoTemplate } from './photo-template.js';
import { photoTemplateDpi } from '../elements/photo-template.js';
import { TYPE_TITLES } from '../elements/index.js';

export function createProps(app, root) {
  const { store, actions } = app;
  const S = store.state;
  let binder = createBinder();
  let key = '', previousElement = null;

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
    const out = [
      section('Область печати', h('strong', null, a.title + ' · ' + dimensions(a)),
        h('p', { class: 'kz-note' }, a.bleed ? `Вылет по краям · ${cm(a.bleed)} см` :
          S.product.preview?.type === 'mug' ? 'Штриховка обозначает поля у ручки. Разместите рисунок внутри рамки.' : 'Рамка на изделии показывает границу печати.'),
        S.product.measurementNote ? h('p', { class: 'kz-note' }, S.product.measurementNote) : null),
      section('Фон области', color(binder, { get: () => S.doc.backgrounds[bgKey] || 'none', set: (v) => actions.setBackground(v === 'none' ? null : v), allowNone: true, gesture: gest }))
    ];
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
    const box = () => bounds(store.selected());
    const area = store.area();
    const sizeInput = (axis) => num(binder, {
      get: () => box()[axis] / 10, min: .01, step: .1, unit: 'см', digits: 2,
      set: (v) => {
        if (locked) return;
        const k = v * 10 / box()[axis];
        if (S.ui.keepRatio || !single || e.rotation) return actions.resize(k);
        const target = Math.min(v * 10, area[axis]);
        const coord = axis === 'w' ? 'x' : 'y';
        const props = { [axis]: target, [coord]: Math.min(area[axis] - target / 2, Math.max(target / 2, e[coord])) };
        if (e.type === 'text') {
          const factor = target / e[axis];
          if (axis === 'w') props.stretchX = (e.stretchX || 1) * factor;
          else Object.assign(props, { size: e.size * factor, stretchX: (e.stretchX || 1) / factor });
        }
        actions.set(props);
      },
    });
    const ratio = h('input', { type: 'checkbox', checked: S.ui.keepRatio, onchange: () => store.setUI({ keepRatio: ratio.checked }) });
    const smaller = h('button', { class: 'kz-chip' }, 'Меньше');
    const larger = h('button', { class: 'kz-chip' }, 'Больше');
    const message = h('p', { class: 'kz-note', 'aria-live': 'polite' });
    const accept = h('button', { class: 'kz-btn kz-btn-primary', onclick: () => actions.acceptSize() }, 'Применить размер');
    const cancel = h('button', { class: 'kz-btn kz-btn-ghost', onclick: () => store.setUI({ trial: null }, 'trial') }, 'Отменить примерку');
    binder.add(() => {
      const original = box(), trial = S.ui.trial && bounds(S.ui.trial);
      const k = trial ? trial.w / original.w : 1;
      const formats = comparisonSizes(original, area);
      const prev = formats.filter((f) => f.k < k - .001).at(-1);
      const next = formats.find((f) => f.k > k + .001);
      for (const [btn, candidate, label] of [[smaller, prev, 'Меньше'], [larger, next, 'Больше']]) {
        btn.disabled = !candidate || locked;
        btn.textContent = candidate ? label + ' · ' + candidate.name + ' · ' + dimensions(candidate) : label;
        btn.onclick = candidate ? () => actions.resize(candidate.k, true) : null;
      }
      accept.hidden = cancel.hidden = !trial;
      root.classList.toggle('is-comparing', !!trial);
      message.textContent = [
        trial && `Сейчас ${dimensions(original)}. Примерка ${dimensions(trial)}.`,
        !next && `Максимум для зоны «${area.title}» · ${dimensions(area)}.`,
        !prev && 'Меньшего печатного формата для этой зоны нет.',
      ].filter(Boolean).join(' ');
    });
    const geo = section('Размер',
      h('div', { class: 'kz-grid2' }, field('Ширина', sizeInput('w')), field('Высота', sizeInput('h'))),
      single && !e.rotation ? h('label', { class: 'kz-ratio' }, ratio, ' Сохранять пропорции') : null,
      h('div', { class: 'kz-compare' }, smaller, larger, message, accept, cancel));
    const position = section('Положение',
      h('div', { class: 'kz-grid2' },
        ...[['x', 'Центр X'], ['y', 'Центр Y']].map(([axis, title]) =>
          field(title, num(binder, { get: () => (box()[axis] + box()[axis + '2']) / 20,
            set: (v) => actions.moveTo(axis, v * 10), step: .1, unit: 'см' })))),
      single ? field('Поворот', range(binder, { get: () => round(e.rotation || 0, 0), set: setter('rotation'), min: -180, max: 180, step: 1, fmt: (v) => v + '°', gesture: gest })) : null);
    if (single) arrange.append(field('Прозрачность', range(binder, { get: () => round((e.opacity ?? 1) * 100, 0), set: setter('opacity', (v) => v / 100), min: 0, max: 100, step: 1, fmt: (v) => v + '%', gesture: gest })));
    const name = h('input', { class: 'kz-in', type: 'text', maxlength: 52, value: e.placementName || '', placeholder: 'Например, знак клуба', 'aria-label': 'Имя нанесения' });
    const placement = section('Нанесение', field('Имя нанесения', name),
      h('button', { class: 'kz-btn kz-btn-ghost', disabled: locked, onclick: () => actions.separatePlacement(name.value) }, 'Отдельное нанесение'),
      h('p', { class: 'kz-note' }, 'Выделенные слои образуют отдельное нанесение в смете.'));
    return [head, geo, position, arrange, placement];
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
      fontBtn.innerHTML = `<span style="font-family:${fontStack(e().font)}">${e().font}</span>${icon('chevronDown', 16)}`;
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
    const suggested = h('button', { class: 'kz-btn kz-btn-ghost' });
    binder.add(() => {
      const d = imageDpi(e(), S.doc.assets);
      const v = dpiVerdict(d);
      const img = e(), asset = S.doc.assets[img.asset], crop = img.crop || asset;
      const k = Math.min(crop.w / img.w, crop.h / img.h) * 25.4 / 300;
      suggested.hidden = d >= 300 || img.locked;
      suggested.textContent = `Для 300 dpi · ${cm(img.w * k)} см по ширине`;
      suggested.onclick = () => actions.resize(k);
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
      section('Качество печати', q, suggested),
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
        if (t === 'photoPrint') {
          const edit = h('button', { type: 'button', class: 'kz-btn kz-btn-ghost', disabled: sel[0].locked,
            onclick: () => openPhotoTemplate(app, one().layout, one()) }, 'Редактировать фотопринт');
          kids.splice(1, 0, edit);
          const quality = h('p', { class: 'kz-note' });
          binder.add(() => {
            const dpi = photoTemplateDpi(one(), S.doc.assets);
            quality.textContent = 'Наименьшее разрешение кадра при этом размере — ' + dpi + ' dpi. ' + dpiVerdict(dpi).text;
          });
          kids.push(section('Качество печати', quality));
        } else kids.push(...(t === 'text' ? textView() : t === 'image' ? imageView() : shapeView()));
      }
    }
    if (sel.length) {
      const categories = new Map();
      for (const item of kids.filter((node) => node.tagName === 'SECTION')) {
        const title = item.querySelector('h4')?.textContent || '';
        const name = title === 'Размер' || title === 'Качество печати' ? 'Размер'
          : ['Положение', 'Расположение', 'Нанесение'].includes(title) ? 'Положение'
          : ['Заливка', 'Контур', 'Линия', 'Скругление', 'Лучей', 'Углов'].includes(title) ? 'Цвет'
          : sel[0].type === 'text' ? 'Текст' : 'Фото';
        item.dataset.task = name;
        categories.set(name, true);
      }
      const tabs = h('div', { class: 'kz-task-tabs', 'aria-label': 'Настройка объекта' });
      const choose = (name) => {
        root.dataset.task = name;
        for (const btn of tabs.children) btn.setAttribute('aria-pressed', String(btn.textContent === name));
        for (const item of kids.filter((node) => node.dataset.task)) item.classList.toggle('task-current', item.dataset.task === name);
      };
      for (const name of categories.keys()) {
        tabs.append(h('button', { class: 'kz-chip', onclick: () => choose(name) }, name));
      }
      choose(categories.has(root.dataset.task) ? root.dataset.task : sel[0].type === 'text' && sel.length === 1 ? 'Текст' : 'Размер');
      kids.splice(1, 0, tabs);
      if (app.focusText) {
        const focus = app.focusText;
        app.focusText = () => { choose('Текст'); focus(); };
      }
    }
    root.replaceChildren(...kids);
    binder.add(() => {
      const locked = sel.some((e) => e.locked);
      for (const section of root.querySelectorAll('.kz-sec')) {
        section.inert = locked || Boolean(S.ui.trial && !section.querySelector('.kz-compare'));
      }
    });
    binder.sync();
    root.classList.toggle('has-selection', sel.length > 0);
  }

  store.subscribe((what) => {
    if (!S.product) return;
    const sel = store.selected();
    const k = [S.ui.side, S.ui.area, S.doc.color, sel.map((e) => e.id + e.type + (e.kind || '') + (e.asset || '') + !!e.locked + (e.group || '')).join()].join('|');
    if (k !== key || previousElement !== sel[0] || what === 'load') {
      previousElement = sel[0];
      key = k;
      render();
    } else binder.sync();
  });

  return { render };
}
