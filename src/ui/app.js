// Каркас интерфейса «студия»: изделие на весь экран, вокруг плавают острова —
// инструменты слева, настройки справа, области печати и масштаб снизу.
// На телефоне инструменты уезжают вниз, панели — в шторки.

import { h, uid, debounce, isDarkColor } from '../core/util.js';
import { icon } from './icons.js';
import { createStore, createDoc } from '../core/store.js';
import { saveProject, loadProject, rememberLast, lastProjectId, projectFromFile, pruneAssets } from '../core/storage.js';
import { createCanvas, productColor } from '../editor/canvas.js';
import { attachInteraction } from '../editor/interaction.js';
import { createActions } from '../editor/actions.js';
import { createPanels, PANELS } from './panels.js';
import { createProps } from './props.js';
import { loadProduct, products } from '../products/index.js';
import { ACCEPT } from '../elements/image.js';
import { ensureFont } from '../fonts/fonts.js';

export async function createApp(root, options = {}) {
  root.classList.add('kz');
  const store = createStore();
  const S = store.state;

  // ---------- каркас: сцена на весь экран, панели плавают поверх ----------
  const toast = h('div', { class: 'kz-toast', role: 'status', 'aria-live': 'polite' });
  let toastT;
  const notify = (text, kind = 'info') => {
    toast.textContent = text;
    toast.className = `kz-toast is-on is-${kind}`;
    clearTimeout(toastT);
    toastT = setTimeout(() => toast.classList.remove('is-on'), kind === 'error' ? 6000 : 3500);
  };

  const file = h('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true });
  const projFile = h('input', { type: 'file', accept: '.json,application/json', hidden: true });

  const sideTabs = h('div', { class: 'kz-sides', role: 'tablist', 'aria-label': 'Сторона изделия' });
  const productChip = h('button', { class: 'kz-prodchip', title: 'Сменить изделие', onclick: () => openPanel('catalog') });
  const undoB = h('button', { class: 'kz-ib', title: 'Отменить (Ctrl+Z)', 'aria-label': 'Отменить', html: icon('undo'), onclick: () => store.undo() });
  const redoB = h('button', { class: 'kz-ib', title: 'Повторить (Ctrl+Shift+Z)', 'aria-label': 'Повторить', html: icon('redo'), onclick: () => store.redo() });
  const previewB = h('button', { class: 'kz-ib', title: 'Просмотр без рамок', 'aria-label': 'Просмотр без рамок', 'aria-pressed': 'false', html: icon('eye'), onclick: () => setPreview(!root.classList.contains('is-preview')) });
  const saved = h('span', { class: 'kz-saved' });
  const doneB = h('button', { class: 'kz-btn kz-btn-primary kz-done', html: icon('check', 18) + '<span>Готово</span>', onclick: () => openFinish() });

  const top = h('header', { class: 'kz-top' },
    h('div', { class: 'kz-isle kz-isle-l' },
      h('span', { class: 'kz-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      productChip),
    h('div', { class: 'kz-isle kz-isle-c' }, sideTabs),
    h('div', { class: 'kz-isle kz-isle-r' }, saved, undoB, redoB, previewB, doneB));

  const toolBtns = PANELS.map((p) =>
    h('button', { class: 'kz-tool', 'data-panel': p.id, 'aria-label': p.title, title: p.title, onclick: () => togglePanel(p.id) }, h('span', { html: icon(p.icon, 22) }), h('span', null, p.title)));
  const tools = h('nav', { class: 'kz-tools', 'aria-label': 'Инструменты' }, toolBtns);

  const panelTitle = h('h3');
  const panelBody = h('div', { class: 'kz-panel-body' });
  const panel = h('aside', { class: 'kz-panel', 'aria-label': 'Панель инструмента' },
    h('header', null, panelTitle, h('button', { class: 'kz-ib', 'aria-label': 'Закрыть панель', html: icon('close', 18), onclick: () => togglePanel(null) })),
    panelBody);

  // нижний остров: области печати, вид кружки, масштаб
  const areaChips = h('div', { class: 'kz-chips' });
  const viewSeg = h('div', { class: 'kz-seg kz-viewseg' });
  const zoomOut = h('button', { class: 'kz-ib', title: 'Уменьшить', 'aria-label': 'Уменьшить', html: icon('minus', 18) });
  const zoomIn = h('button', { class: 'kz-ib', title: 'Увеличить', 'aria-label': 'Увеличить', html: icon('plus', 18) });
  const zoomV = h('button', { class: 'kz-zoomv', title: 'Вписать в экран' }, '100%');
  const focusB = h('button', { class: 'kz-chip kz-focus', title: 'Переключить: область печати крупно / всё изделие' });
  const zoomBox = h('div', { class: 'kz-zoom' }, zoomOut, zoomV, zoomIn);
  const bottom = h('div', { class: 'kz-bottom' }, h('div', { class: 'kz-isle kz-isle-b' }, areaChips, viewSeg, focusB, zoomBox));
  const colorsBar = h('div', { class: 'kz-isle kz-colorsbar', 'aria-label': 'Цвет изделия' });

  const stageHost = h('div', { class: 'kz-stagehost' });
  const mugHost = h('div', { class: 'kz-mughost', hidden: true });
  const empty = h('div', { class: 'kz-empty' },
    h('b', null, 'Начните с фото или надписи'),
    h('span', null, 'Перетащите картинку прямо на изделие'),
    h('div', { class: 'kz-row' },
      h('button', { class: 'kz-btn kz-btn-dark', html: icon('image', 18) + '<span>Загрузить фото</span>', onclick: () => file.click() }),
      h('button', { class: 'kz-btn kz-btn-ghost', html: icon('text', 18) + '<span>Текст</span>', onclick: () => actions.addText() }),
      h('button', { class: 'kz-btn kz-btn-ghost', html: icon('sparkle', 18) + '<span>Шаблоны</span>', onclick: () => openPanel('templates') })));
  const ctx = h('div', { class: 'kz-ctx', role: 'toolbar', 'aria-label': 'Действия с объектом' });

  const propsBody = h('div', { class: 'kz-props-body' });
  const props = h('aside', { class: 'kz-props', 'aria-label': 'Настройки' }, h('button', { class: 'kz-props-grip', 'aria-label': 'Развернуть настройки', onclick: () => props.classList.toggle('is-expanded') }), propsBody);

  root.replaceChildren(stageHost, mugHost, top, tools, panel, bottom, colorsBar, empty, ctx, props, toast, file, projFile);

  // ---------- модули ----------
  const canvas = createCanvas(store, stageHost);
  const actions = createActions(store, notify);
  const app = { root, store, actions, canvas, notify, options, openPanel, pickFile: () => file.click(), pickProjectFile: () => projFile.click(), switchProduct, openProject, runProcessor, focusText: null, openFonts: null };
  attachInteraction(store, canvas, { onRemeasure: (ids) => actions.remeasure(ids) });
  const panels = createPanels(app);
  createProps(app, propsBody);

  const mobile = () => innerWidth < 860;

  /** Сообщить сцене, какие края заняты панелями — изделие центрируется в свободной части */
  function updateInsets() {
    const R = root.getBoundingClientRect();
    const rect = (el) => (el.offsetParent && getComputedStyle(el).visibility !== 'hidden' ? el.getBoundingClientRect() : null);
    const t = rect(top), b = rect(bottom), d = rect(tools), p = S.ui.panel ? rect(panel) : null, pr = S.ui.selection.length ? rect(props) : null;
    if (mobile()) {
      const sheet = pr || p, em = rect(empty);
      canvas.setInsets({ top: t ? t.bottom - R.top : 0, bottom: R.bottom - Math.min(sheet ? sheet.top : Infinity, em ? em.top : Infinity, b ? b.top : Infinity, d ? d.top : Infinity), left: 0, right: 0 });
    } else {
      const em = rect(empty);
      canvas.setInsets({ top: t ? t.bottom - R.top : 0, bottom: R.bottom - Math.min(b ? b.top : R.bottom, em ? em.top : R.bottom), left: (p || d ? (p || d).right : R.left) - R.left, right: pr ? R.right - pr.left : 0 });
    }
  }
  new ResizeObserver(() => requestAnimationFrame(updateInsets)).observe(root);
  const settle = () => setTimeout(updateInsets, 240); // после анимации панелей

  // ---------- панели ----------
  function openPanel(id) {
    S.ui.panel = id;
    root.dataset.panel = id || '';
    toolBtns.forEach((b) => b.classList.toggle('is-on', b.dataset.panel === id));
    if (id) {
      panelTitle.textContent = PANELS.find((p) => p.id === id).title;
      panels.render(id, panelBody);
    }
    settle();
  }
  function togglePanel(id) {
    openPanel(S.ui.panel === id ? null : id);
  }

  function setPreview(on) {
    root.classList.toggle('is-preview', on);
    previewB.classList.toggle('is-on', on);
    previewB.setAttribute('aria-pressed', String(on));
    if (on) store.select([]);
  }

  // ---------- верхняя и нижняя панели ----------
  function drawTop() {
    const p = S.product;
    const c = p.colors?.find((x) => x.id === S.doc.color);
    productChip.innerHTML = `${c ? `<i style="--sw:${c.hex}"></i>` : ''}<span>${p.title}</span>${icon('down', 16)}`;
    sideTabs.replaceChildren(...(p.sides.length > 1 ? p.sides.map((s) =>
      h('button', { role: 'tab', class: 'kz-side' + (s.id === S.ui.side ? ' is-on' : ''), 'aria-selected': s.id === S.ui.side ? 'true' : 'false', onclick: () => setSide(s.id) },
        ...(s.short ? [h('span', { class: 'kz-side-full' }, s.title), h('span', { class: 'kz-side-short' }, s.short)] : [s.title]),
        sideCount(s) ? h('i', null, String(sideCount(s))) : null)) : []));
    sideTabs.parentElement.hidden = p.sides.length < 2;
    undoB.disabled = !store.canUndo();
    redoB.disabled = !store.canRedo();
  }
  const sideCount = (s) => S.doc.elements.filter((e) => e.side === s.id).length;

  function drawColors() {
    const p = S.product;
    colorsBar.hidden = !p.colors;
    if (!p.colors) return;
    colorsBar.replaceChildren(...p.colors.map((c) =>
      h('button', { class: 'kz-swatch' + (c.id === S.doc.color ? ' is-on' : ''), style: `--sw:${c.hex}`, title: c.name, 'aria-label': c.name, onclick: () => actions.setColor(c.id) })));
    // фон студии подстраивается под изделие, чтобы и белое, и чёрное смотрелось контрастно
    root.dataset.tone = isDarkColor(productColor(p, S.doc)) ? 'dark' : 'light';
  }

  function setSide(id) {
    const s = S.product.sides.find((x) => x.id === id);
    store.setUI({ side: id, area: s.areas[0].id, selection: [], crop: null, view: 'edit' }, 'side');
  }

  function drawWorkbar() {
    const side = store.side();
    areaChips.replaceChildren(...(side.areas.length > 1 ? side.areas.map((a) =>
      h('button', { class: 'kz-chip' + (a.id === S.ui.area ? ' is-on' : ''), onclick: () => store.setUI({ area: a.id, selection: [] }, 'area') }, a.title)) : []));
    const pv = S.product.preview;
    if (pv?.type === 'mug') {
      const mk = (v, ico, t) => h('button', { class: 'kz-seg-b' + (S.ui.view === v ? ' is-on' : ''), html: icon(ico, 18) + `<span>${t}</span>`, onclick: () => setView(v) });
      const segs = [mk('edit', 'flat', 'Развёртка'), mk('mug', 'mug', 'На кружке')];
      if (S.ui.view === 'mug') {
        segs.push(h('button', { class: 'kz-seg-b', title: 'Повернуть кружку', html: icon('flipH', 18), onclick: () => store.setUI({ mugView: S.ui.mugView === 'left' ? 'right' : 'left' }, 'mug') }));
        if (S.product.chameleon) segs.push(h('button', { class: 'kz-seg-b' + (S.ui.mugHot ? ' is-on' : ''), title: 'Кружка-хамелеон: рисунок проявляется от горячего', html: icon('fire', 18) + `<span>${S.ui.mugHot ? 'Горячая' : 'Холодная'}</span>`, onclick: () => store.setUI({ mugHot: !S.ui.mugHot }, 'mug') }));
      }
      viewSeg.replaceChildren(...segs);
      viewSeg.hidden = false;
    } else {
      viewSeg.hidden = true;
    }
    const mugView = S.ui.view === 'mug';
    zoomBox.hidden = focusB.hidden = mugView;
    focusB.innerHTML = icon(canvas.getFocus() ? 'product' : 'fit', 16) + `<span>${canvas.getFocus() ? 'Всё изделие' : 'Область крупно'}</span>`;
    const wasEmpty = !empty.hidden;
    empty.hidden = S.doc.elements.some((e) => e.side === S.ui.side) || mugView;
    if (wasEmpty !== !empty.hidden) settle();
  }

  function setView(v) {
    store.setUI({ view: v, selection: v === 'mug' ? [] : S.ui.selection, crop: null }, 'mug');
  }

  let mugToken = 0;
  async function drawMug() {
    const on = S.ui.view === 'mug';
    stageHost.hidden = on;
    mugHost.hidden = !on;
    if (!on) return canvas.fit();
    const t = ++mugToken;
    const { renderMug } = await import('../editor/mug.js');
    const c = await renderMug(S.doc, S.product, { view: S.ui.mugView || 'right', hot: S.ui.mugHot });
    if (t !== mugToken) return;
    c.className = 'kz-mugcanvas';
    mugHost.replaceChildren(c);
  }

  const showZoom = () => (zoomV.textContent = Math.round(canvas.getZoom() * 100) + '%');
  zoomIn.onclick = () => canvas.setZoom(canvas.getZoom() * 1.25);
  zoomOut.onclick = () => canvas.setZoom(canvas.getZoom() / 1.25);
  zoomV.onclick = () => canvas.fit();
  focusB.onclick = () => {
    canvas.setFocus(!canvas.getFocus());
    drawWorkbar();
  };

  // ---------- плавающая панель над выделенным объектом ----------
  function drawCtx() {
    const sel = store.selected().filter((e) => e.side === S.ui.side);
    const r = sel.length && S.ui.view !== 'mug' ? canvas.selectionRect() : null;
    if (!r) return ctx.classList.remove('is-on');
    const R = root.getBoundingClientRect();
    const locked = sel.some((e) => e.locked);
    const one = sel.length === 1 ? sel[0] : null;
    const key = sel.map((e) => e.id + e.locked).join() + (S.ui.crop || '');
    if (ctx.dataset.key !== key) {
      ctx.dataset.key = key;
      const b = (ico, title, fn, cls = '') => h('button', { class: 'kz-ib ' + cls, title, 'aria-label': title, html: icon(ico, 18), onclick: fn });
      const kids = [];
      if (one?.type === 'text' && !locked) kids.push(h('button', { class: 'kz-ctx-t', title: 'Изменить текст', html: icon('text', 16) + 'Изменить', onclick: () => focusProps('text') }));
      if (one?.type === 'image' && !locked) kids.push(h('button', { class: 'kz-ctx-t' + (S.ui.crop ? ' is-on' : ''), html: icon(S.ui.crop ? 'check' : 'crop', 16) + (S.ui.crop ? 'Готово' : 'Обрезать'), onclick: () => store.setUI({ crop: S.ui.crop ? null : one.id }, 'crop') }));
      if (!locked) kids.push(b('copy', 'Дублировать', () => actions.duplicate()), b('up', 'Выше', () => actions.order('up')), b('down', 'Ниже', () => actions.order('down')));
      kids.push(b(locked ? 'lock' : 'unlock', locked ? 'Разблокировать' : 'Заблокировать', () => actions.toggle('locked'), locked ? 'is-on' : ''));
      if (!locked) kids.push(b('trash', 'Удалить', () => actions.remove(), 'kz-ib-danger'));
      ctx.replaceChildren(...kids);
    }
    ctx.classList.add('is-on');
    const w = ctx.offsetWidth, hgt = ctx.offsetHeight;
    let x = r.left + r.width / 2 - R.left - w / 2;
    let y = r.top - R.top - hgt - 44; // выше ручки поворота
    if (y < 70) y = r.bottom - R.top + 14;
    x = Math.max(8, Math.min(R.width - w - 8, x));
    ctx.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  canvas.onChange(() => {
    showZoom();
    drawCtx();
  });

  /** На телефоне раскрыть шторку настроек и сфокусировать поле */
  function focusProps(what) {
    if (mobile()) props.classList.add('is-expanded');
    if (what === 'text') app.focusText?.();
  }

  // ---------- сохранение ----------
  const autosave = debounce(async () => {
    if (!S.doc || (!S.doc.elements.length && !Object.keys(S.doc.backgrounds).length)) return (saved.textContent = '');
    // снимок берём сразу: пока ждём миниатюру, клиент может сменить изделие
    if (!S.doc.id) S.doc.id = uid('p');
    const doc = structuredClone(pruneAssets(S.doc)), product = S.product, side = S.ui.side;
    const mine = () => S.doc.id === doc.id;
    try {
      const { thumbnail } = await import('../export/export.js');
      const thumb = await thumbnail(doc, product, side).catch(() => null);
      await saveProject(doc, thumb);
      if (mine()) rememberLast(doc.id);
      saved.textContent = mine() ? 'Сохранено' : '';
      saved.title = 'Проект сохранён в этом браузере';
    } catch (err) {
      saved.textContent = 'Не сохранено';
      saved.title = 'Браузер не дал сохранить проект: ' + err.message;
    }
  }, 1200);

  // ---------- изделия и проекты ----------
  async function switchProduct(id) {
    if (S.product?.id === id) return openPanel(innerWidth < 860 ? null : 'catalog');
    const p = await loadProduct(id);
    if (!p) return;
    autosave.flush();
    const had = S.doc?.elements.length;
    store.load(p, createDoc(p));
    if (had) notify('Предыдущий дизайн сохранён в «Проекты»', 'ok');
    if (innerWidth < 860) openPanel(null);
  }

  async function openProject(id, given) {
    try {
      const doc = given || (await loadProject(id));
      if (!doc) throw new Error('Проект не найден');
      const p = await loadProduct(doc.productId);
      if (!p) throw new Error('В каталоге нет изделия «' + doc.productId + '»');
      autosave.flush();
      await Promise.all([...new Set(doc.elements.filter((e) => e.type === 'text').map((e) => e.font))].map(ensureFont));
      store.load(p, doc);
      if (doc.id) rememberLast(doc.id);
      actions.remeasure(doc.elements.filter((e) => e.type === 'text').map((e) => e.id));
      if (innerWidth < 860) openPanel(null);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function runProcessor(p, id) {
    const e = store.el(id);
    const blob = await (await fetch(S.doc.assets[e.asset].src)).blob();
    notify(p.title + '…');
    try {
      const out = await p.run(blob);
      await actions.replaceImage(id, new File([out], 'processed.png', { type: out.type || 'image/png' }));
      notify('Готово', 'ok');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function openFinish() {
    const m = await import('./finish.js');
    m.openFinish(app);
  }

  // ---------- файлы: выбор, перетаскивание, вставка ----------
  const addFiles = async (files, at) => {
    for (const f of files) {
      if (/\.json$/i.test(f.name)) {
        try {
          await openProject(null, await projectFromFile(f));
        } catch (err) {
          notify(err.message, 'error');
        }
      } else await actions.addImageFile(f, at);
    }
  };
  file.onchange = () => {
    addFiles([...file.files]);
    file.value = '';
  };
  projFile.onchange = () => {
    addFiles([...projFile.files]);
    projFile.value = '';
  };
  root.addEventListener('dragover', (e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    root.classList.add('is-drop');
  });
  root.addEventListener('dragleave', (e) => e.target === root || !root.contains(e.relatedTarget) ? root.classList.remove('is-drop') : null);
  root.addEventListener('drop', (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    root.classList.remove('is-drop');
    // область под курсором становится активной
    const areaEl = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.closest?.('[data-area]'))?.closest('[data-area]');
    if (areaEl) store.setUI({ area: areaEl.dataset.area }, 'area');
    const a = store.area();
    const p = canvas.toArea(S.ui.area, e.clientX, e.clientY);
    const inside = areaEl && p.x >= 0 && p.y >= 0 && p.x <= a.w && p.y <= a.h;
    addFiles([...e.dataTransfer.files], inside ? p : null);
  });
  document.addEventListener('paste', (e) => {
    if (!root.isConnected || e.target.closest?.('input, textarea')) return;
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (imgs.length) {
      e.preventDefault();
      addFiles(imgs);
    }
  });

  // ---------- клавиатура ----------
  root.tabIndex = -1;
  document.addEventListener('keydown', (e) => {
    if (!root.isConnected || root.querySelector('.kz-modal')) return;
    const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && (k === 'z' || k === 'я')) {
      if (typing) return;
      e.preventDefault();
      e.shiftKey ? store.redo() : store.undo();
      return;
    }
    if (typing) return;
    if (mod && (k === 'y' || k === 'н')) return e.preventDefault(), store.redo();
    if (mod && (k === 'd' || k === 'в')) return e.preventDefault(), actions.duplicate();
    if (mod && (k === 'c' || k === 'с')) return actions.copy();
    if (mod && (k === 'v' || k === 'м')) return actions.paste();
    if (mod && (k === 'a' || k === 'ф')) return e.preventDefault(), actions.selectAll();
    if (mod && (k === 'g' || k === 'п')) return e.preventDefault(), e.shiftKey ? actions.ungroup() : actions.group();
    if (e.key === 'Delete' || e.key === 'Backspace') return S.ui.selection.length && (e.preventDefault(), actions.remove());
    if (e.key === 'Escape') return S.ui.crop ? store.setUI({ crop: null }, 'crop') : store.select([]);
    if (e.key === 'Enter' && S.ui.crop) return store.setUI({ crop: null }, 'crop');
    const step = e.shiftKey ? 10 : 1;
    const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[e.key] && S.ui.selection.length) {
      e.preventDefault();
      actions.nudge(...arrows[e.key]);
    }
  });
  document.addEventListener('keyup', (e) => e.key.startsWith('Arrow') && store.endGesture());

  // двойной клик: текст → редактирование, картинка → обрезка
  canvas.svg.addEventListener('dblclick', (e) => {
    const n = e.target.closest('.kz-el');
    const el = n && store.el(n.dataset.id);
    if (!el || el.locked) return;
    if (el.type === 'text') {
      if (innerWidth < 860) props.classList.add('is-expanded');
      app.focusText?.();
    }
    if (el.type === 'image') store.setUI({ crop: el.id }, 'crop');
  });

  // ---------- реакция на изменения ----------
  store.subscribe((what) => {
    if (!S.product) return;
    drawTop();
    if (['load', 'side', 'area', 'mug', 'doc', 'color'].includes(what)) drawWorkbar();
    if (['load', 'doc', 'color'].includes(what)) drawColors();
    if (what === 'mug' || what === 'load' || what === 'side' || (S.ui.view === 'mug' && (what === 'doc' || what === 'color'))) drawMug();
    if (what === 'doc' || what === 'color') {
      saved.textContent = 'Сохраняю…';
      autosave();
    }
    if (S.ui.panel === 'layers' && ['doc', 'selection', 'side', 'load'].includes(what)) panels.render('layers', panelBody);
    if (S.ui.panel === 'catalog' && (what === 'load' || what === 'color')) panels.render('catalog', panelBody);
    if (what === 'selection') {
      root.classList.toggle('has-selection', S.ui.selection.length > 0);
      if (!S.ui.selection.length) props.classList.remove('is-expanded');
      // на телефоне после добавления элемента шторка инструмента уступает место настройкам
      if (mobile() && S.ui.selection.length && ['text', 'elements', 'upload', 'templates'].includes(S.ui.panel)) openPanel(null);
      settle();
    }
    if (what === 'selection' || what === 'crop') drawCtx();
    if (what === 'load') root.dataset.product = S.product.id;
  });
  addEventListener('beforeunload', () => autosave.flush());

  // ---------- старт ----------
  const startId = options.product && products.some((p) => p.id === options.product) ? options.product : null;
  const last = !startId && lastProjectId();
  let restored = false;
  if (last) {
    try {
      const doc = await loadProject(last);
      if (doc) {
        await openProject(null, doc);
        restored = true;
      }
    } catch {}
  }
  if (!restored) {
    const p = await loadProduct(startId || products[0].id);
    store.load(p, createDoc(p));
  }
  openPanel(mobile() || restored ? null : 'catalog');
  return app;
}
