// Левые панели: изделие, шаблоны, фото, текст, элементы, слои, проекты.

import { h, isDarkColor } from '../core/util.js';
import { icon } from './icons.js';
import { categories, products, loadProduct } from '../products/index.js';
import { TEXT_PRESETS, TEXT_STYLES } from '../elements/text.js';
import { shapeIcon } from '../elements/shapes.js';
import { SHAPE_GROUPS, LIBRARY, MASKS, shapePath } from '../elements/library.js';
import { ACCEPT } from '../elements/image.js';
import { createPhotoTemplate, photoTemplateMarkup, photoFonts } from '../elements/photo-template.js';
import { contentSig, elementLabel } from '../elements/index.js';
import { listProjects, deleteProject } from '../core/storage.js';
import { ensureFont, fontStack } from '../fonts/fonts.js';
import { bounds, dimensions } from '../editor/geometry.js';
import { PALETTE } from './controls.js';

export const PANELS = [
  { id: 'catalog', title: 'Изделие', icon: 'product' },
  { id: 'templates', title: 'Шаблоны', icon: 'templates' },
  { id: 'upload', title: 'Фото', icon: 'image' },
  { id: 'text', title: 'Текст', icon: 'text' },
  { id: 'elements', title: 'Элементы', icon: 'shapes' },
  { id: 'layers', title: 'Слои', icon: 'layers' },
  { id: 'projects', title: 'Проекты', icon: 'folder' },
];

function thumbSVG(p, side) {
  const color = p.colors?.find((c) => c.id === p.defaultColor)?.hex || p.colors?.[0]?.hex || '#ffffff';
  const m = p.preview?.type === 'mug' ? p.preview.body({ hot: !p.chameleon }) : side.mockup({ color, isDark: isDarkColor(color) });
  // Та же заготовка, фильтры и геометрия, но в разрешении карточки.
  const artwork = (m.under + m.over).replaceAll('/assets/products/', '/assets/products/catalog/');
  return `<svg viewBox="0 0 ${m.width || side.width} ${m.height || side.height}" aria-hidden="true">${artwork}</svg>`;
}

export function createPanels(app) {
  const { store, actions } = app;
  const S = store.state;

  let io;
  /** Выполнить fn, когда элемент появится в панели (миниатюры, шрифты) */
  function lazy(el, fn) {
    io ||= new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting) {
        io.unobserve(e.target);
        e.target._lazy?.();
      }
    }, { rootMargin: '160px' });
    el._lazy = fn;
    io.observe(el);
  }

  // ---------- Изделие ----------
  function catalog(body) {
    const cur = S.product;
    const list = h('div', { class: 'kz-catalog' });
    for (const cat of categories) {
      const grid = h('div', { class: 'kz-cards' });
      list.append(h('h4', null, cat.title), grid);
      for (const p of products.filter((x) => x.category === cat.id)) {
        const card = h('button', { class: 'kz-card' + (cur?.id === p.id ? ' is-on' : ''), onclick: () => app.switchProduct(p.id) },
          h('span', { class: 'kz-card-img' }), h('span', { class: 'kz-card-t' }, p.title), p.subtitle ? h('span', { class: 'kz-card-s' }, p.subtitle) : null);
        grid.append(card);
        lazy(card, async () => {
          if (!card.isConnected || S.ui.panel !== 'catalog') return;
          const prod = await loadProduct(p.id);
          if (!card.isConnected || S.ui.panel !== 'catalog') return;
          card.firstChild.innerHTML = thumbSVG(prod, prod.sides[0]);
        });
      }
    }
    // фон области печати (подушка, магнит, брелок — печать «в край»)
    const bgKey = () => S.ui.side + ':' + S.ui.area;
    const bg = h('div', { class: 'kz-colors' },
      h('button', { class: 'kz-sw kz-sw-none' + (!S.doc.backgrounds[bgKey()] ? ' is-on' : ''), title: 'Без фона', onclick: () => { actions.setBackground(null); catalog(body); } }),
      PALETTE.map((c) => h('button', { class: 'kz-sw' + (S.doc.backgrounds[bgKey()] === c ? ' is-on' : ''), style: `--sw:${c}`, title: c, onclick: () => { actions.setBackground(c); catalog(body); } })));
    const colors = cur.colors ? [h('h4', null, 'Цвет изделия'), h('div', { class: 'kz-swatches' }, cur.colors.filter((c) => !c.legacy || c.id === S.doc.color).map((c) =>
      h('button', { class: 'kz-swatch' + (c.id === S.doc.color ? ' is-on' : ''), style: `--sw:${c.hex}`, title: c.name, 'aria-label': c.name, onclick: () => actions.setColor(c.id) })))] : [];
    body.replaceChildren(...colors, ...(cur.measurementNote ? [h('p', { class: 'kz-note' }, cur.measurementNote)] : []), list, h('h4', null, 'Фон области печати'), bg, h('p', { class: 'kz-note' }, 'Заливает выбранную область целиком — удобно для подушек, магнитов и брелоков.'));
  }

  function photoThumb(e, assets, demo = false) {
    const box = [-e.w*.55, -e.h*.55, e.w*1.1, e.h*1.1].join(' ');
    return '<svg viewBox="' + box + '" aria-hidden="true">' + photoTemplateMarkup(e, assets, { demo }) + '</svg>';
  }

  // ---------- Шаблоны ----------
  function templates(body) {
    const photos = h('div', { class: 'kz-tpls' });
    const samples = [
      ['letters', 'ПАПА', 'Для папы'], ['letters', 'МАМА', 'Для мамы'],
      ['letters', 'БАБУШКА', 'Для бабушки'], ['letters', 'ДЕДУШКА', 'Для дедушки'],
      ['poster', 'GIRLFRIEND', 'GIRLFRIEND'], ['poster', 'BOYFRIEND', 'BOYFRIEND'],
      ['archive', 'АЛЕКСАНДРОВИЧ', 'Отчество и портрет'], ['strip', 'PAPA', 'Семейная фотополоса'],
      ['poster', 'BEST DAD', 'Коллаж BEST DAD'], ['strip', 'ONLY YOU', 'ONLY YOU'],
      ['letters', 'СЕСТРА', 'Для сестры'], ['letters', 'БРАТ', 'Для брата'],
      ['letters', 'ДЕД', 'ДЕД в фотографиях'],
    ];
    for (const [layout, word, title] of samples) {
      const warm = layout === 'archive' || layout === 'strip';
      const thumb = h('span', { class: 'kz-tpl-img kz-photo-card-art' + (warm ? ' warm' : '') });
      const card = h('button', { type: 'button', class: 'kz-tpl', 'data-photo-layout': layout, 'data-photo-word': word,
        onclick: () => app.editPhotoPrint({ layout, word }) }, thumb, h('span', { class: 'kz-tpl-t' }, title));
      photos.append(card);
      lazy(card, async () => {
        const area = { w: 280, h: 350 };
        const e = createPhotoTemplate(layout, area, word);
        e.ink = warm ? '#25201e' : '#faf4e9';
        await Promise.all(photoFonts(e).map(f => ensureFont(f, word, f === 'Dela Gothic One' ? 400 : 700)));
        thumb.innerHTML = photoThumb(e, {}, true);
      });
    }
    body.replaceChildren(h('h4', null, 'С вашими фотографиями'), photos);
  }

  // ---------- Фото ----------
  function upload(body) {
    const drop = h('button', { class: 'kz-drop', onclick: () => app.pickFile() },
      h('span', { html: icon('upload', 28) }),
      h('b', null, 'Загрузить фото'),
      h('span', null, 'JPG, PNG или WEBP до 25 МБ'),
      h('span', { class: 'kz-note' }, 'или перетащите файл прямо на изделие'));
    const pick = h('input', { type: 'file', accept: ACCEPT, hidden: true });
    let maskKind = null;
    pick.onchange = async () => {
      const f = pick.files[0];
      pick.value = '';
      if (!f) return;
      const e = await actions.addImageFile(f);
      if (e && maskKind) actions.set({ mask: maskKind }, { id: e.id });
    };
    const frames = h('div', { class: 'kz-shapes kz-frames' },
      MASKS.map((m) =>
        h('button', {
          class: 'kz-shape', title: m.title,
          onclick: () => {
            const sel = store.selected();
            // выбрана картинка — сразу кладём её в рамку, иначе сначала выбираем фото
            if (sel.length === 1 && sel[0].type === 'image') return actions.set({ mask: m.kind });
            maskKind = m.kind;
            pick.click();
          },
        }, h('span', { html: `<svg viewBox="-12 -12 24 24" width="30" height="30" aria-hidden="true"><path d="${shapePath(m.kind, 20, 20)}" fill="currentColor" opacity=".85"/></svg>` }), h('span', null, m.title))));
    body.replaceChildren(
      drop, pick,
      h('h4', null, 'Фото в рамке'),
      h('p', { class: 'kz-note' }, 'Выберите форму — фото обрежется по ней. Если фото уже выделено, рамка применится к нему.'),
      frames,
      h('section', { class: 'kz-sec kz-tips' },
        h('h4', null, 'Чтобы печать получилась чёткой'),
        h('ul', null,
          h('li', null, 'Берите исходник, а не картинку из мессенджера или скриншот'),
          h('li', null, 'PNG с прозрачным фоном — чтобы на ткани не было «квадрата»'),
          h('li', null, 'Конструктор покажет качество печати для каждой картинки'))),
    );
  }

  // ---------- Текст ----------
  function text(body) {
    const styles = h('div', { class: 'kz-tstyles' });
    for (const st of TEXT_STYLES || []) {
      const p = st.props || {};
      const b = h('button', { class: 'kz-tstyle', title: st.title, onclick: () => actions.addText({ text: st.text || st.title, size: 24, weight: p.weight || 700 }, p) },
        h('span', { class: 'kz-tstyle-s' }, st.text || st.title));
      const s = b.firstChild.style;
      s.fontFamily = fontStack(p.font || 'Rubik');
      s.fontWeight = p.weight || 700;
      s.fontStyle = p.italic ? 'italic' : '';
      s.color = p.fill && p.fill !== '#ffffff' ? p.fill : '#16141b';
      if (p.strokeWidth) s.webkitTextStroke = `1px ${p.stroke}`;
      if (p.shadow) s.textShadow = `2px 2px 0 ${p.shadow.color}`;
      if (p.spacing) s.letterSpacing = p.spacing + 'em';
      if (p.fill === '#ffffff') b.classList.add('is-dark');
      lazy(b, () => ensureFont(p.font, st.text || st.title, p.weight));
      styles.append(b);
    }
    body.replaceChildren(
      ...TEXT_PRESETS.map((p) =>
        h('button', { class: 'kz-tpreset', style: `--fs:${Math.max(14, p.size * 0.9)}px;--fw:${p.weight}`, onclick: () => actions.addText(p) }, p.title)),
      h('h4', null, 'Стили текста'),
      styles,
    );
  }

  // ---------- Элементы ----------
  function elements(body) {
    const q = h('input', { class: 'kz-in kz-search', type: 'search', placeholder: 'Поиск: звезда, сердце, стрелка…', 'aria-label': 'Поиск элементов' });
    const out = h('div');
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const kids = [];
      for (const g of SHAPE_GROUPS) {
        const list = LIBRARY.filter((x) => x.group === g.id && (!s || x.title.toLowerCase().includes(s)));
        if (!list.length) continue;
        kids.push(h('h4', null, g.title),
          h('div', { class: 'kz-shapes' + (g.id === 'icons' ? ' kz-icons' : '') },
            list.map((x) => h('button', { class: 'kz-shape', title: x.title, onclick: () => actions.addShape(x.kind) }, h('span', { html: shapeIcon(x.kind) }), g.id === 'icons' ? null : h('span', null, x.title)))));
      }
      out.replaceChildren(...(kids.length ? kids : [h('p', { class: 'kz-note' }, 'Ничего не нашлось')]));
    };
    q.addEventListener('input', draw);
    draw();
    body.replaceChildren(q, out);
  }

  // ---------- Слои ----------
  const placementViews = new WeakMap();
  function placements(body) {
    let view = placementViews.get(body);
    if (!view) {
      const list = h('div', { class: 'kz-placement-list' });
      const empty = h('p', { class: 'kz-note' }, 'Здесь появятся ваши принты.');
      view = { list, empty, rows: new Map() };
      placementViews.set(body, view);
      body.replaceChildren(h('h3', null, 'Нанесения'), list, empty);
    }
    const focusedRow = body.contains(document.activeElement) ? document.activeElement : null;
    const alive = new Set();
    let index = 0;
    for (const side of S.product.sides) for (const area of side.areas) {
      const groups = new Map();
      const bg = S.doc.backgrounds[side.id + ':' + area.id];
      if (bg) groups.set('', []);
      for (const el of store.areaElements(side.id, area.id)) {
        if (el.hidden) continue;
        const group = el.placement || '';
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(el);
      }
      for (const [key, elements] of groups) {
        const id = side.id + ':' + area.id + ':' + key;
        alive.add(id);
        let row = view.rows.get(id);
        if (!row) {
          const mini = h('span', { class: 'kz-placement-img' }), name = h('b'), detail = h('small');
          const button = h('button', { class: 'kz-placement', 'data-placement': id,
            onclick: () => app.openPlacement(side.id, area.id, row.elements.map((e) => e.id)) },
            mini, h('span', null, name, detail), h('span', { html: icon('chevronRight', 14) }));
          row = { button, mini, name, detail };
          view.rows.set(id, row);
        }
        const background = (!key && bg) || '';
        const first = elements[0];
        const title = first?.placementName || elements.map((e) => e.type === 'image' ? S.doc.assets[e.asset]?.name || 'Изображение' : elementLabel(e)).join(' + ') || 'Фон';
        if (title !== row.name.textContent) row.name.textContent = title;
        const box = background ? area : bounds(elements);
        if (row.width !== box.w || row.height !== box.h || row.areaTitle !== area.title) {
          const size = area.title + ' · ' + dimensions(box);
          if (size !== row.detail.textContent) row.detail.textContent = size;
          row.width = box.w;
          row.height = box.h;
          row.areaTitle = area.title;
        }
        if (row.background !== background) row.mini.style.backgroundColor = row.background = background;
        const image = elements.find((e) => e.type === 'image');
        const thumb = image ? S.doc.assets[image.asset] : first?.type === 'photoPrint' ? contentSig(first)
          : first?.type === 'text' ? first.text.slice(0, 2) : first?.kind;
        const kind = image ? 'image' : first?.type;
        if (row.thumb !== thumb || row.kind !== kind || (kind === 'photoPrint' && row.assets !== S.doc.assets)) {
          if (image && thumb) row.mini.replaceChildren(h('img', { src: thumb.src, alt: '' }));
          else if (kind === 'photoPrint') row.mini.innerHTML = photoThumb(first, S.doc.assets);
          else if (kind === 'shape') row.mini.innerHTML = shapeIcon(first.kind);
          else row.mini.textContent = kind === 'text' ? thumb : '';
          Object.assign(row, { thumb, kind, assets: kind === 'photoPrint' ? S.doc.assets : null });
        }
        row.elements = elements;
        const active = S.ui.side === side.id && S.ui.area === area.id && elements.some((e) => S.ui.selection.includes(e.id));
        row.button.classList.toggle('is-on', active);
        if (view.list.children[index] !== row.button) view.list.insertBefore(row.button, view.list.children[index] || null);
        index++;
      }
    }
    for (const [id, row] of view.rows) if (!alive.has(id)) {
      row.button.remove();
      view.rows.delete(id);
    }
    if (view.list.hidden !== !index) view.list.hidden = !index;
    if (view.empty.hidden !== !!index) view.empty.hidden = !!index;
    if (focusedRow?.isConnected && focusedRow !== document.activeElement) focusedRow.focus({ preventScroll: true });
  }

  const layerViews = new WeakMap();
  function layers(body) {
    const side = store.side();
    let zones = body.querySelector('.kz-layers-zones');
    const signature = JSON.stringify([S.product.id, side.id, S.ui.selection, S.doc.elements.filter((e) => e.side === side.id)
      .map((e) => [e.id, e.area, e.type, e.asset, e.group, e.hidden, e.locked, elementLabel(e)])]);
    const previous = zones && layerViews.get(zones);
    if (previous?.doc === S.doc && previous.signature === signature) {
      placements(zones);
      return;
    }
    const out = [];
    for (const a of side.areas) {
      const els = store.areaElements(side.id, a.id).slice().reverse();
      out.push(h('h4', { class: 'kz-layers-h' }, a.title, h('span', null, els.length ? String(els.length) : '')));
      if (!els.length) {
        out.push(h('p', { class: 'kz-note' }, 'Пока пусто'));
        continue;
      }
      const ul = h('ul', { class: 'kz-layers' });
      for (const e of els) {
        const on = S.ui.selection.includes(e.id);
        const li = h('li', {
          class: 'kz-layer' + (on ? ' is-on' : '') + (e.hidden ? ' is-hidden' : ''),
          draggable: 'true',
          onclick: (ev) => {
            if (ev.target.closest('button')) return;
            store.setUI({ area: e.area }, 'area');
            const multi = ev.ctrlKey || ev.metaKey || ev.shiftKey;
            store.select(multi ? (on ? S.ui.selection.filter((i) => i !== e.id) : [...S.ui.selection, e.id]) : [e.id]);
          },
          ondragstart: (ev) => ev.dataTransfer.setData('text/kz-layer', e.id),
          ondragover: (ev) => ev.preventDefault(),
          ondrop: (ev) => {
            ev.preventDefault();
            const id = ev.dataTransfer.getData('text/kz-layer');
            const src = store.el(id);
            if (!id || id === e.id || src?.area !== e.area) return;
            actions.moveLayer(id, e.id); // перенесённый слой встаёт над целевым
          },
        },
        h('span', { class: 'kz-layer-grip', html: icon('dots', 16) }),
        h('span', { class: 'kz-layer-ico', html: e.type === 'text' ? icon('text', 16) : e.type === 'image' ? `<img src="${S.doc.assets[e.asset]?.src}" alt="">` : icon(e.type === 'photoPrint' ? 'image' : 'shapes', 16) }),
        h('button', { class: 'kz-layer-t', 'aria-pressed': String(on),
          onclick: (ev) => {
            const same = S.ui.area === e.area;
            store.setUI({ area: e.area }, 'area');
            store.select(same && (ev.shiftKey || ev.ctrlKey || ev.metaKey) ? (on ? S.ui.selection.filter((id) => id !== e.id) : [...S.ui.selection, e.id]) : [e.id]);
          } }, e.group ? h('span', { class: 'kz-layer-group', title: 'В группе', html: icon('group', 14) }) : null, elementLabel(e)),
        h('input', { type: 'checkbox', checked: on, 'aria-label': 'Включить в выделение · ' + elementLabel(e), onclick: (ev) => {
          ev.stopPropagation();
          const ids = S.ui.area === e.area ? S.ui.selection : [];
          store.setUI({ area: e.area }, 'area');
          store.select(on ? ids.filter((id) => id !== e.id) : [...ids, e.id]);
        } }),
        h('button', { class: 'kz-ib', title: e.hidden ? 'Показать' : 'Скрыть', html: icon(e.hidden ? 'eyeOff' : 'eye', 16), onclick: () => actions.toggle('hidden', e.id) }),
        h('button', { class: 'kz-ib' + (e.locked ? ' is-on' : ''), title: e.locked ? 'Разблокировать' : 'Заблокировать', html: icon(e.locked ? 'lock' : 'unlock', 16), onclick: () => actions.toggle('locked', e.id) }));
        ul.append(li);
      }
      out.push(ul);
    }
    out.push(h('p', { class: 'kz-note' }, 'Перетаскивайте строки, чтобы менять порядок. Ctrl/Shift — выбрать несколько.'));
    zones ||= h('div', { class: 'kz-layers-zones' });
    layerViews.set(zones, { doc: S.doc, signature });
    placements(zones);
    const chosen = store.selected();
    if (chosen.length > 1) {
      const grouped = chosen.every((e) => e.group && e.group === chosen[0].group);
      out.push(h('button', { class: 'kz-btn kz-btn-ghost', onclick: grouped ? actions.ungroup : actions.group }, grouped ? 'Разгруппировать' : 'Сгруппировать'));
    }
    body.replaceChildren(zones, ...out);
  }

  // ---------- Проекты ----------
  async function projects(body) {
    const open = h('div', { class: 'kz-row' },
      h('button', { class: 'kz-btn kz-btn-ghost', onclick: () => app.pickProjectFile(), html: icon('fileIn', 18) + '<span>Открыть файл проекта</span>' }));
    body.replaceChildren(open, h('p', { class: 'kz-note' }, 'Загрузка…'));
    let list = [];
    try {
      list = await listProjects();
    } catch {
      body.replaceChildren(open, h('p', { class: 'kz-note' }, 'Браузер не разрешает сохранять проекты (приватный режим?). Скачайте файл проекта через кнопку в правом верхнем углу.'));
      return;
    }
    const items = list.map((p) =>
      h('li', { class: 'kz-proj' + (p.id === S.doc.id ? ' is-on' : '') },
        h('button', { class: 'kz-proj-open', onclick: () => app.openProject(p.id) },
          p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('span', { class: 'kz-proj-ph' }),
          h('span', null, h('b', null, p.name || 'Проект'), h('small', null, new Date(p.updated).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })))),
        h('button', {
          class: 'kz-ib', title: 'Удалить проект', html: icon('trash', 16),
          onclick: async () => {
            if (!confirm(`Удалить проект «${p.name}»?`)) return;
            await deleteProject(p.id);
            if (p.id === S.doc.id) S.doc.id = null;
            projects(body);
          },
        })));
    body.replaceChildren(
      open,
      h('p', { class: 'kz-note' }, 'Проекты сохраняются в этом браузере автоматически.'),
      items.length ? h('ul', { class: 'kz-projs' }, items) : h('p', { class: 'kz-note' }, 'Сохранённых проектов пока нет.'),
    );
  }

  const RENDER = { catalog, templates, upload, text, elements, layers, projects };
  return {
    placements,
    render(id, body) {
      io?.disconnect();
      RENDER[id]?.(body);
    },
  };
}
