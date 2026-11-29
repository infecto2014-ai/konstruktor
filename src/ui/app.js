// Каркас интерфейса «студия»: изделие на весь экран, вокруг плавают острова —
// инструменты слева, настройки справа, области печати и масштаб снизу.
// На телефоне инструменты уезжают вниз, панели — в шторки.

import { h, uid, download, isDarkColor } from '../core/util.js';
import { icon } from './icons.js';
import { createStore, createDoc } from '../core/store.js';
import { saveProject, loadProject, rememberLast, lastProjectId, projectFromFile, projectToBlob, projectSnapshot } from '../core/storage.js';
import { createCanvas, productColor } from '../editor/canvas.js';
import { attachInteraction } from '../editor/interaction.js';
import { createActions } from '../editor/actions.js';
import { createPanels, PANELS } from './panels.js';
import { createProps } from './props.js';
import { loadProduct, products } from '../products/index.js';
import { ACCEPT } from '../elements/image.js';
import { photoFonts } from '../elements/photo-template.js';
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

  const sideTabs = h('div', { class: 'kz-sides', role: 'group', 'aria-label': 'Сторона изделия' });
  const productChip = h('button', { class: 'kz-prodchip', title: 'Сменить изделие', onclick: () => openPanel('catalog') });
  const undoB = h('button', { class: 'kz-ib', title: 'Отменить (Ctrl+Z)', 'aria-label': 'Отменить', html: icon('undo'), onclick: () => store.undo() });
  const redoB = h('button', { class: 'kz-ib', title: 'Повторить (Ctrl+Shift+Z)', 'aria-label': 'Повторить', html: icon('redo'), onclick: () => store.redo() });
  const previewB = h('button', { class: 'kz-ib', title: 'Просмотр без рамок', 'aria-label': 'Просмотр без рамок', 'aria-pressed': 'false', html: icon('eye'), onclick: () => setPreview(!root.classList.contains('is-preview')) });
  const saved = h('span', { class: 'kz-saved', role: 'status', 'aria-live': 'polite' });
  const finishLabel = options.onEstimate ? 'В смету' : 'Файлы';
  const doneB = h('button', { class: 'kz-btn kz-btn-primary kz-done', 'aria-label': finishLabel, onclick: () => openFinish() }, h('span', { html: icon('check', 18), 'aria-hidden': 'true' }), h('span', null, finishLabel));

  const top = h('header', { class: 'kz-top' },
    h('div', { class: 'kz-isle kz-isle-l' },
      options.returnUrl ? h('a', { href: options.returnUrl, class: 'kz-back', 'aria-label': 'Вернуться к товару', title: 'Вернуться к товару', html: icon('back', 20) }) : null,
      !options.returnUrl ? h('img', { class: 'kz-logo', src: new URL('../../styles/logo.svg', import.meta.url).href, alt: 'Мастерская сувениров' }) : null,
      productChip),
    h('div', { class: 'kz-isle kz-isle-c' }, sideTabs),
    h('div', { class: 'kz-isle kz-isle-r' }, saved, undoB, redoB, previewB, doneB));

  const panelId = uid('kz-panel-');
  const toolBtns = PANELS.map((p) =>
    h('button', { class: 'kz-tool', 'data-panel': p.id, 'aria-label': p.title, 'aria-controls': panelId, 'aria-expanded': 'false', title: p.title, onclick: () => togglePanel(p.id) }, h('span', { html: icon(p.icon, 26) }), h('span', null, p.title)));
  const tools = h('nav', { class: 'kz-tools', 'aria-label': 'Инструменты' }, toolBtns);

  const panelTitle = h('h3');
  const panelBody = h('div', { class: 'kz-panel-body' });
  const panel = h('aside', { id: panelId, class: 'kz-panel', 'aria-label': 'Панель инструмента' },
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
  const addMenu = h('div', { class: 'kz-add-menu', hidden: true, 'aria-label': 'Добавить на изделие' },
    h('button', { onclick: () => { closeAdd(); file.click(); } }, 'Изображение'),
    h('button', { onclick: async () => { closeAdd(); await actions.addText(); focusProps('text'); } }, 'Текст'),
    h('button', { onclick: () => { closeAdd(); openPanel('templates'); } }, 'Шаблон'));
  const addButton = h('button', { class: 'kz-btn kz-btn-primary', 'aria-expanded': 'false', onclick: () => {
    addMenu.hidden = !addMenu.hidden;
    addButton.setAttribute('aria-expanded', String(!addMenu.hidden));
    if (!addMenu.hidden) addMenu.firstChild.focus();
  } }, h('span', { html: icon('plus', 17) }), 'Добавить принт');
  const empty = h('div', { class: 'kz-empty' }, addButton, addMenu);
  function closeAdd() { addMenu.hidden = true; addButton.setAttribute('aria-expanded', 'false'); }

  const propsBody = h('div', { class: 'kz-props-body' });
  const placementList = h('section', { class: 'kz-placements', 'aria-label': 'Нанесения по зонам' });
  const sheetDone = h('button', { class: 'kz-sheet-done', onclick: () => {
    document.activeElement?.blur();
    store.select([]);
    openPanel(null);
    canvas.setFocus(false);
    drawWorkbar();
    previewB.focus();
  } }, 'Готово');
  const props = h('aside', { class: 'kz-props', 'aria-label': 'Настройки' }, placementList, sheetDone, propsBody);

  root.replaceChildren(stageHost, mugHost, top, tools, panel, bottom, colorsBar, empty, props, toast, file, projFile);

  props.insertBefore(colorsBar, sheetDone);
  window.visualViewport?.addEventListener('resize', () => root.style.setProperty('--keyboard-height', window.visualViewport.height + 'px'));

  // ---------- модули ----------
  const canvas = createCanvas(store, stageHost);
  const actions = createActions(store, notify);
  const app = { root, store, actions, canvas, notify, options, openPanel, openPlacement, editPhotoPrint, pickFile: () => file.click(), pickProjectFile: () => projFile.click(), switchProduct, openProject, runProcessor, focusText: null, openFonts: null };
  attachInteraction(store, canvas, { onRemeasure: (ids) => actions.remeasure(ids) });
  const panels = createPanels(app);
  createProps(app, propsBody);

  const mobile = () => innerWidth < 860;

  async function editPhotoPrint(layout, existing) {
    const doc = S.doc;
    try {
      const { openPhotoTemplate } = await import('./photo-template.js');
      if (S.doc === doc && root.isConnected) openPhotoTemplate(app, layout, existing);
    } catch {
      notify('Не удалось открыть настройки фотопринта. Попробуйте ещё раз.', 'error');
    }
  }

  /** Сообщить сцене, какие края заняты панелями — изделие центрируется в свободной части */
  function updateInsets() {
    const R = root.getBoundingClientRect();
    const rect = (el) => (el.offsetParent && getComputedStyle(el).visibility !== 'hidden' ? el.getBoundingClientRect() : null);
    const t = rect(top), b = rect(bottom), d = rect(tools), p = S.ui.panel ? rect(panel) : null, pr = rect(props);
    if (mobile()) {
      const sheet = p || pr;
      const low = Math.min(...[sheet, b, d].filter(Boolean).map((el) => el.top), R.bottom);
      canvas.setInsets({ top: t ? t.bottom - R.top : 0, bottom: R.bottom - low, left: 0, right: 0 });
    } else {
      canvas.setInsets({ top: t ? t.bottom - R.top : 0, bottom: b ? R.bottom - b.top : 0, left: (p || d ? (p || d).right : R.left) - R.left, right: pr ? R.right - pr.left : 0 });
    }
    if (!empty.hidden && S.product) {
      const a = store.area(), m = canvas.areaNode(a.id)?.getScreenCTM();
      if (m) {
        const c = new DOMPoint(a.w / 2, a.h / 2).matrixTransform(m);
        empty.style.left = (c.x - R.left) + 'px';
        empty.style.top = (c.y - R.top) + 'px';
      }
    }
  }
  let insetFrame = 0, settleTimer;
  function scheduleInsets() {
    if (!insetFrame) insetFrame = requestAnimationFrame(() => { insetFrame = 0; updateInsets(); });
  }
  const observer = new ResizeObserver(scheduleInsets);
  [root, top, props, panel, bottom].forEach((node) => observer.observe(node));
  const settle = () => {
    scheduleInsets();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(scheduleInsets, 220);
  };

  // ---------- панели ----------
  function openPanel(id) {
    closeAdd();
    S.ui.panel = id;
    root.dataset.panel = id || '';
    toolBtns.forEach((b) => {
      const active = b.dataset.panel === id;
      b.classList.toggle('is-on', active);
      b.setAttribute('aria-expanded', String(active));
    });
    if (id) {
      panelTitle.textContent = PANELS.find((p) => p.id === id).title;
    }
    panels.render(id, panelBody);
    settle();
  }
  function togglePanel(id) {
    openPanel(S.ui.panel === id ? null : id);
  }

  function setPreview(on) {
    root.classList.toggle('is-preview', on);
    previewB.classList.toggle('is-on', on);
    previewB.setAttribute('aria-pressed', String(on));
    document.activeElement?.blur();
    if (on) {
      editPlace = { side: S.ui.side, area: S.ui.area, selection: [...S.ui.selection], view: S.ui.view, panel: S.ui.panel, camera: canvas.camera() };
      openPanel(null);
      const side = usedSides().find((s) => s.id === S.ui.side) || usedSides()[0] || store.side();
      setSide(side.id);
      if (S.product.preview?.type === 'mug') setView('mug');
      canvas.setFocus(false);
    } else if (editPlace) {
      const prev = editPlace;
      editPlace = null;
      store.setUI({ side: prev.side, area: prev.area, view: prev.view, crop: null }, 'side');
      store.select(prev.selection);
      canvas.restoreCamera(prev.camera);
      openPanel(prev.panel);
    }
    previewB.setAttribute('aria-label', on ? 'Вернуться к редактированию' : 'Просмотр без рамок');
    previewB.title = previewB.getAttribute('aria-label');
    drawTop();
    drawWorkbar();
    settle();
  }

  // ---------- верхняя и нижняя панели ----------
  let editPlace = null, sleevesOpen = false, drawnColor, topKey = '';
  matchMedia('(max-width: 859px)').addEventListener('change', () => {
    if (S.product) { sleevesOpen = false; drawTop(); settle(); }
  });
  function usedSides() {
    return S.product.sides.filter((s) => s.areas.some((a) => S.doc.backgrounds[s.id + ':' + a.id] || store.areaElements(s.id, a.id).some((e) => !e.hidden)));
  }
  function openPlacement(side, area, ids) {
    if (S.ui.view === 'mug') setView('edit');
    if (S.ui.side !== side) setSide(side);
    store.setUI({ area, view: 'edit' }, 'area');
    store.select(ids);
    openPanel(null);
    canvas.setFocus(true);
    drawWorkbar();
    settle();
  }
  function drawTop() {
    const p = S.product;
    const c = p.colors?.find((x) => x.id === S.doc.color);
    if (productChip.dataset.product !== p.id || drawnColor !== S.doc.color) {
      productChip.dataset.product = p.id;
      productChip.innerHTML = `${c ? `<i style="--sw:${c.hex}"></i>` : ''}<span>${p.title}</span>${icon('chevronDown', 16)}`;
    }
    const preview = root.classList.contains('is-preview');
    const used = preview ? usedSides() : [];
    const sides = used.length ? used : p.sides;
    const nextKey = [p.id, preview, mobile(), sleevesOpen, ...sides.map((side) => side.id)].join('|');
    if (nextKey === topKey) {
      for (const b of sideTabs.querySelectorAll('[data-side]')) {
        const active = b.dataset.side === S.ui.side;
        b.classList.toggle('is-on', active);
        if ((b.getAttribute('aria-pressed') === 'true') !== active) b.setAttribute('aria-pressed', String(active));
      }
      return;
    }
    topKey = nextKey;
    const previousFocus = sideTabs.contains(document.activeElement) ? document.activeElement.textContent : '';
    const tabs = [];
    const sleeves = sides.filter((s) => ['left', 'right'].includes(s.id));
    for (const side of sides) {
      if (!preview && mobile() && sleeves.includes(side)) {
        if (side !== sleeves[0]) continue;
        tabs.push(h('button', { class: 'kz-side', 'aria-expanded': String(sleevesOpen), onclick: () => { sleevesOpen = !sleevesOpen; drawTop(); } }, 'Рукава', h('span', { html: icon('chevronDown', 14) })));
        continue;
      }
      tabs.push(sideButton(side));
    }
    sideTabs.replaceChildren(...tabs);
    if (mobile() && sleevesOpen && !preview && sleeves.length) sideTabs.append(h('div', { class: 'kz-sleeves' }, sleeves.map(sideButton)));
    sideTabs.parentElement.hidden = sides.length < 2;
    if (previousFocus) ([...sideTabs.querySelectorAll('button')].find((b) => b.textContent === previousFocus) || sideTabs.querySelector('[aria-expanded]'))?.focus({ preventScroll: true });
    function sideButton(s) {
      return h('button', { 'data-side': s.id, class: 'kz-side' + (s.id === S.ui.side ? ' is-on' : ''), 'aria-pressed': String(s.id === S.ui.side), onclick: () => { sleevesOpen = false; setSide(s.id); } }, s.title);
    }
  }

  function drawColors() {
    const p = S.product;
    drawnColor = S.doc.color;
    colorsBar.hidden = !p.colors;
    if (!p.colors) { root.dataset.tone = 'light'; return; }
    colorsBar.replaceChildren(...p.colors.filter((c) => !c.legacy || c.id === S.doc.color).map((c) =>
      h('button', { class: 'kz-swatch' + (c.id === S.doc.color ? ' is-on' : ''), style: `--sw:${c.hex}`, title: c.name, 'aria-label': c.name, onclick: () => actions.setColor(c.id) })));
    // фон студии подстраивается под изделие, чтобы и белое, и чёрное смотрелось контрастно
    root.dataset.tone = isDarkColor(productColor(p, S.doc)) ? 'dark' : 'light';
  }

  function setSide(id) {
    const s = S.product.sides.find((x) => x.id === id);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && S.ui.side !== id) stageHost.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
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
        segs.push(h('button', { class: 'kz-seg-b', title: 'Повернуть кружку', html: icon('rotateView', 18) + `<span>Ручка ${S.ui.mugView === 'left' ? 'слева' : 'справа'}</span>`, onclick: () => store.setUI({ mugView: S.ui.mugView === 'left' ? 'right' : 'left' }, 'mug') }));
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
    drawEmpty();
  }

  function drawEmpty() {
    const wasEmpty = !empty.hidden;
    empty.hidden = S.doc.elements.some((e) => !e.hidden && e.side === S.ui.side && e.area === S.ui.area) || !!S.doc.backgrounds[S.ui.side + ':' + S.ui.area] || S.ui.view === 'mug';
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
    if (!on) { ++mugToken; return; }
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

  canvas.onChange((what) => {
    if (what !== 'camera') return;
    if (!empty.hidden) scheduleInsets();
    showZoom();
  });

  /** На телефоне раскрыть шторку настроек и сфокусировать поле */
  function focusProps(what) {
    if (mobile()) props.classList.add('is-expanded');
    if (what === 'text') app.focusText?.();
  }

  // ---------- сохранение ----------
  let timer;
  let revision = 0;
  let pendingSave = Promise.resolve();
  let scheduledDoc = null, scheduledRevision = -1, scheduledSide = null;
  const itemId = new URL(location.href).searchParams.get('item');

  function markCurrent(doc) {
    const url = new URL(location.href);
    url.searchParams.set('project', doc.id);
    history.replaceState(history.state, '', url);
    rememberLast(doc.id);
  }

  // Сохраняем снимки по порядку, даже когда миниатюра первого ещё рисуется.
  // Ресурсы истории остаются в живом документе для Undo.
  function flushSave() {
    clearTimeout(timer);
    if (!S.doc) return pendingSave;
    if (S.doc === scheduledDoc && revision === scheduledRevision && S.ui.side === scheduledSide) return pendingSave;
    const untouched = !S.doc.id && !S.doc.elements.length && !Object.keys(S.doc.backgrounds).length && saved.textContent !== 'Сохраняю…';
    if (untouched) return pendingSave;
    S.doc.id ||= uid('p');
    if (itemId) S.doc.draftFor = itemId;
    const current = S.doc;
    const doc = projectSnapshot(current);
    const product = S.product, side = S.ui.side, version = revision;
    scheduledDoc = current;
    scheduledRevision = version;
    scheduledSide = side;
    const save = async () => {
      const { thumbnail } = await import('../export/export.js');
      const thumb = await thumbnail(doc, product, side).catch(() => null);
      await saveProject(doc, thumb);
      if (current === S.doc && revision === version) {
        markCurrent(doc);
        saved.textContent = 'Сохранено';
        saved.title = 'Проект сохранён в этом браузере';
        saved.onclick = null;
        saved.removeAttribute('tabindex');
        saved.setAttribute('role', 'status');
        saved.onkeydown = null;
      }
    };
    pendingSave = pendingSave.catch(() => {}).then(save);
    pendingSave.catch(() => {
      if (current === scheduledDoc && version === scheduledRevision && side === scheduledSide) scheduledDoc = null;
      if (current !== S.doc || revision !== version) return;
      saved.textContent = 'Скачать проект';
      saved.title = 'Автосохранение недоступно. Скачайте редактируемый файл';
      saved.setAttribute('role', 'button');
      saved.tabIndex = 0;
      saved.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); saved.click(); } };
      saved.onclick = () => download(projectToBlob(current), 'proekt.msuv.json');
      notify('Не удалось сохранить проект в браузере. Скачайте файл проекта.', 'error');
    });
    return pendingSave;
  }

  function autosave() {
    revision++;
    clearTimeout(timer);
    timer = setTimeout(flushSave, 450);
  }
  app.saveCurrent = flushSave;

  async function switchProduct(id) {
    if (S.product?.id === id) return openPanel(mobile() ? null : 'catalog');
    const p = await loadProduct(id);
    if (!p) return;
    try { await flushSave(); } catch { return; }
    const url = new URL(location.href);
    url.searchParams.set('product', id);
    for (const key of ['project','color','quantity','size']) url.searchParams.delete(key);
    history.replaceState(history.state, '', url);
    store.load(p, createDoc(p));
    saved.textContent = '';
    if (mobile()) openPanel(null);
  }

  async function openProject(id, given, persisted = !given) {
    try {
      const doc = given || await loadProject(id);
      if (!doc) throw new Error('Проект не найден');
      const p = await loadProduct(doc.productId);
      if (!p) throw new Error('В каталоге нет изделия «' + doc.productId + '»');
      if (S.doc) await flushSave();
      await Promise.all(doc.elements.flatMap(e => e.type === 'photoPrint' ? photoFonts(e).map(f => ensureFont(f, e.word + e.caption + e.date, f === 'Dela Gothic One' ? 400 : 700)) : e.type === 'text' ? [ensureFont(e.font, e.text, e.weight)] : []));
      store.load(p, doc);
      if (persisted && doc.id) {
        markCurrent(doc);
        saved.textContent = 'Сохранено';
        saved.title = 'Проект сохранён в этом браузере';
      } else saved.textContent = 'Сохраняю…';
      await actions.remeasure(doc.elements.filter(e => e.type === 'text' && !e.tbox).map(e => e.id));
      if (mobile()) openPanel(null);
      return true;
    } catch (err) {
      notify(err.message, 'error');
      return false;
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
    await actions.flushMeasurements();
    const m = await import('./finish.js');
    m.openFinish(app);
  }

  // ---------- файлы: выбор, перетаскивание, вставка ----------
  const addFiles = async (files, at) => {
    for (const f of files) {
      if (/\.json$/i.test(f.name)) {
        try {
          const imported = await projectFromFile(f);
          imported.id = uid('p');
          if (await openProject(null, imported)) await flushSave();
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
    if (!root.isConnected || root.querySelector('dialog[open]') || e.target.closest?.('input, textarea')) return;
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (imgs.length) {
      e.preventDefault();
      addFiles(imgs);
    }
  });

  // ---------- клавиатура ----------
  root.tabIndex = -1;
  document.addEventListener('keydown', (e) => {
    if (!root.isConnected || root.querySelector('.kz-modal,dialog[open]')) return;
    const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && (k === 'z' || k === 'я')) {
      if (typing) return;
      e.preventDefault();
      e.shiftKey ? store.redo() : store.undo();
      return;
    }
    if (e.key === 'Escape') {
      if (typing) { e.target.blur(); return; }
      if (root.classList.contains('is-preview')) return setPreview(false);
      if (!addMenu.hidden) { closeAdd(); return addButton.focus(); }
      if (S.ui.trial) return store.setUI({ trial: null }, 'trial');
      if (S.ui.panel) { const previous = S.ui.panel; openPanel(null); return toolBtns.find((b) => b.dataset.panel === previous)?.focus(); }
    }
    if (typing || root.classList.contains('is-preview')) return;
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
    if (arrows[e.key] && sideTabs.contains(e.target)) {
      const buttons = [...sideTabs.querySelectorAll('button')];
      const idx = buttons.indexOf(e.target);
      const delta = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1;
      buttons[(idx + delta + buttons.length) % buttons.length]?.focus();
      e.preventDefault();
      return;
    }
    if (arrows[e.key] && S.ui.selection.length) {
      e.preventDefault();
      actions.nudge(...arrows[e.key]);
    }
  });
  document.addEventListener('keyup', (e) => e.key.startsWith('Arrow') && store.endGesture());

  // двойной клик: текст → редактирование, картинка → обрезка
  canvas.svg.addEventListener('dblclick', (e) => {
    const n = e.target.closest('.kz-el') || document.elementsFromPoint(e.clientX, e.clientY).map((node) => node.closest('.kz-el')).find(Boolean);
    const el = n && store.el(n.dataset.id);
    if (!el || el.locked) return;
    if (el.type === 'photoPrint') { store.select([el.id]); editPhotoPrint(el.layout, el); }
    if (el.type === 'text') {
      if (innerWidth < 860) props.classList.add('is-expanded');
      store.select([el.id]);
      app.focusText?.();
    }
    if (el.type === 'image') { store.select([el.id]); store.setUI({ crop: el.id }, 'crop'); }
  });

  // ---------- реакция на изменения ----------
  store.subscribe((what) => {
    if (!S.product) return;
    const colorChanged = drawnColor !== S.doc.color;
    if (what === 'load' || what === 'side' || colorChanged || (what === 'doc' && editPlace)) drawTop();
    if (undoB.disabled === store.canUndo()) undoB.disabled = !store.canUndo();
    if (redoB.disabled === store.canRedo()) redoB.disabled = !store.canRedo();
    if (['load', 'side', 'area', 'mug'].includes(what)) drawWorkbar();
    else if (what === 'doc') drawEmpty();
    if (what === 'load' || colorChanged) drawColors();
    if (what === 'mug' || what === 'load' || what === 'side' || (S.ui.view === 'mug' && (what === 'doc' || what === 'color'))) drawMug();
    if (what === 'doc' || what === 'color') {
      if (saved.textContent !== 'Сохраняю…') saved.textContent = 'Сохраняю…';
      autosave();
    }
    if (S.ui.panel === 'layers' && ['doc', 'selection', 'side', 'load'].includes(what)) panels.render('layers', panelBody);
    if (S.ui.panel === 'catalog' && (what === 'load' || colorChanged)) panels.render('catalog', panelBody);
    if (['doc', 'load', 'selection', 'area', 'side'].includes(what)) panels.placements(placementList);
    if (['load','side','area','selection','mug','doc'].includes(what)) {
      const hasSelection = S.ui.selection.length > 0;
      const changed = root.classList.contains('has-selection') !== hasSelection;
      root.classList.toggle('has-selection', hasSelection);
      if (!S.ui.selection.length) props.classList.remove('is-expanded');
      // на телефоне после добавления элемента шторка инструмента уступает место настройкам
      if (what === 'selection' && mobile() && S.ui.selection.length && ['text', 'elements', 'upload', 'templates'].includes(S.ui.panel)) openPanel(null);
      if (changed || what !== 'doc') settle();
    }
    if (what === 'load') root.dataset.product = S.product.id;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saved.textContent === 'Сохраняю…') flushSave(); });

  // ---------- старт ----------
  const startId = options.product && products.some((p) => p.id === options.product) ? options.product : null;
  const requested = new URL(location.href).searchParams.get('project');
  const last = requested || (!startId && !itemId && !options.initialDoc && lastProjectId());
  let restored = false;
  if (last) {
    try {
      const doc = await loadProject(last);
      if (doc && (!itemId || doc.draftFor === itemId)) restored = await openProject(null, doc, true);
      else if (requested && !options.initialDoc) notify('Сохранённый проект не найден в этом браузере', 'error');
    } catch { notify('Не удалось восстановить локальный проект', 'error'); }
  }
  if (!restored && options.initialDoc) {
    const doc = structuredClone(options.initialDoc);
    doc.id = uid('p');
    doc.draftFor = itemId;
    if (options.quantity) doc.order = { ...doc.order, quantity: options.quantity };
    restored = await openProject(null, doc);
    if (restored) await flushSave().catch(() => {});
  }
  if (!restored) {
    const p = await loadProduct(startId || products[0].id);
    const doc = createDoc(p);
    if (p.colors?.some(c => c.id === options.color)) doc.color = options.color;
    if (p.sizes?.includes(options.size)) doc.order.size = options.size;
    const qty = Number(options.quantity);
    if (Number.isSafeInteger(qty) && qty > 0) doc.order.quantity = qty;
    store.load(p, doc);
  }
  openPanel(new URLSearchParams(location.search).get('panel') === 'templates' ? 'templates' : null);
  return app;
}
