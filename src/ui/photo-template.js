import { h, uid, SVGNS, isDarkColor, blobToDataURL } from '../core/util.js';
import { ensureFont } from '../fonts/fonts.js';
import { printCodeError } from '../elements/print-codes.js';
import { productColor } from '../editor/canvas.js';
import { ACCEPT, prepareImageFile } from '../elements/image.js';
import { createPhotoTemplate, fitPhotoTemplate, photoSlots, photoTemplateMarkup, photoCropViewBox, photoFonts, availableTypefaces, headingFont, CAPTION_FONTS, PHOTO_MAX_ZOOM, PHOTO_LAYOUTS } from '../elements/photo-template.js';

const emptySlot = () => ({ asset: null, zoom: 1, x: .5, y: .5 });
const field = (title, input) => h('label', { class: 'kz-photo-field' }, h('span', null, title), input);
const option = (value, title) => h('option', { value }, title);
const button = (title, action, primary = false) => h('button', {
  type: 'button', class: 'kz-btn ' + (primary ? 'kz-btn-primary' : 'kz-btn-ghost'), onclick: action,
}, title);

export function openPhotoTemplate(app, layout, existing) {
  const { store, actions, root } = app;
  const previous = root.querySelector('.kz-photo-dialog');
  if (previous?.open) { previous.focus(); return; }
  const initialLayout = existing?.layout || (typeof layout === 'string' ? layout : layout.layout);
  const doc = store.state.doc, area = store.area();
  const draft = existing ? structuredClone(existing) : createPhotoTemplate(initialLayout, area, layout.word);
  const sideId = existing?.side || store.state.ui?.side;
  const areaId = existing?.area || area.id;
  const baseColor = doc.backgrounds[sideId + ':' + areaId] || productColor(store.state.product, doc);
  if (!existing) {
    draft.ink = isDarkColor(baseColor) ? '#ffffff' : '#101010';
  }
  let selected = 0, loading = false;
  const slotBank = [];
  const additions = Object.create(null);
  const previewAssets = new Map();
  // Кадрирование перерисовывает SVG многократно. Короткий Blob URL не копирует мегабайты data URI в каждую строку SVG.
  async function cachePreview(id, asset) {
    if (previewAssets.has(id)) return;
    try {
      const blob = await (await fetch(asset.src)).blob();
      if (dialog.open) previewAssets.set(id, { ...asset, src: URL.createObjectURL(blob) });
    } catch {
      // Исходный ресурс остаётся доступен при запрете fetch(data:) политикой сайта.
    }
  }
  const preferredWidth = draft.w;
  const liveFonts = new Set();
  function fit() {
    fitPhotoTemplate(draft, area, preferredWidth);
  }
  const originalFocus = document.activeElement;
  const getAsset = (id) => additions[id] || doc.assets[id];
  let labels = [];
  function syncSlots() {
    labels = photoSlots(draft.layout, draft.word);
    draft.slots?.forEach((slot, i) => { slotBank[i] = slot; });
    draft.slots = labels.map((_, i) => slotBank[i] ||= emptySlot());
    selected = Math.min(selected, Math.max(0, labels.length - 1));
  }

  const dialog = h('dialog', { class: 'kz-photo-dialog', 'aria-label': 'Настроить фотопринт' });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Предпросмотр фотопринта');
  const example = h('span', { class: 'kz-photo-example' }, 'Пример · замените фотографии');
  const preview = h('div', { class: 'kz-photo-preview' }, svg, example);
  preview.style.setProperty('--photo-paper', baseColor);
  const status = h('p', { role: 'status', class: 'kz-photo-status', 'aria-live': 'polite' });
  const typeface = h('select', { 'aria-label': 'Шрифт заголовка', onchange: () => {
    draft.typeface = typeface.value;
    fit();
    redraw();
  } }, availableTypefaces(draft).map(name => option(name, name)));
  typeface.value = headingFont(draft);
  const titleInput = h('input', { type: 'text', autocomplete: 'off', oninput: () => {
    draft.word = titleInput.value;
    fit();
    syncSlots();
    drawSlots();
    redraw();
  } });
  const caption = h('input', { type: 'text', maxlength: 80, 'aria-label': 'Подпись', oninput: () => { draft.caption = caption.value; fit(); redraw(); } });
  const date = h('input', { type: 'text', maxlength: 24, placeholder: '12.08.2026', 'aria-label': 'Дата', oninput: () => { draft.date = date.value; fit(); redraw(); } });
  const ink = h('input', { type: 'color', 'aria-label': 'Цвет надписи', oninput: () => { draft.ink = ink.value; redraw(); } });
  const effect = h('select', { 'aria-label': 'Обработка фото', onchange: () => { draft.mono = effect.value === 'mono'; redraw(); } },
    option('color', 'Цветные'), option('mono', 'Чёрно-белые'));
  const inkLabel = field('Цвет надписи', ink);
  const titleLabel = field('Слово', titleInput);
  const captionFont = h('select', { 'aria-label': 'Шрифт подписи', onchange: () => {
    draft.captionFont = captionFont.value;
    redraw();
  } }, CAPTION_FONTS.map(name => option(name, name)));
  captionFont.value = draft.captionFont || CAPTION_FONTS[0];
  const captionFontLabel = field('Шрифт подписи', captionFont);
  const codeKind = h('select', { 'aria-label': 'Код внизу', onchange: () => {
    draft.codeKind = codeKind.value;
    updateCode();
    fit(); redraw();
  } }, option('none', 'Без кода'), option('barcode', 'Штрихкод Code 128'), option('qr', 'QR-код'));
  const codeValue = h('input', { type: 'text', autocomplete: 'off', oninput: () => {
    draft.codeValue = codeValue.value;
    updateCode(); redraw();
  } });
  const codeField = field('Текст для кода', codeValue);
  const codeError = h('small', { class: 'kz-code-error', 'aria-live': 'polite' });
  codeError.id = uid('code-error');
  codeValue.setAttribute('aria-describedby', codeError.id);
  codeField.append(codeError);
  function updateCode() {
    const qr = draft.codeKind === 'qr';
    const label = qr ? 'Ссылка или текст для QR' : 'Данные штрихкода';
    codeField.firstElementChild.textContent = label;
    codeValue.setAttribute('aria-label', label);
    codeField.hidden = !draft.codeKind || draft.codeKind === 'none';
    codeValue.placeholder = qr ? 'Ссылка на песню или ваше послание' : 'Например, LOVE-2026';
    const error = printCodeError(draft.codeKind || 'none', codeValue.value);
    codeError.textContent = error;
    codeValue.setAttribute('aria-invalid', String(Boolean(error)));
  }
  codeKind.value = draft.codeKind || 'none';
  codeValue.value = draft.codeValue || '';
  updateCode();
  const textFields = h('div', { class: 'kz-photo-grid' }, titleLabel, field('Шрифт заголовка', typeface),
    field('Подпись', caption), field('Дата', date), field('Обработка фото', effect), inkLabel, captionFontLabel);
  if (draft.layout === 'poster') textFields.append(field('Код внизу', codeKind), codeField);

  const files = h('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true, 'aria-label': 'Загрузить несколько фото' });
  const file = h('input', { type: 'file', accept: ACCEPT, hidden: true, 'aria-label': 'Фото выбранного кадра' });
  const frames = h('div', { class: 'kz-photo-frames', role: 'group', 'aria-label': 'Кадры фотопринта' });
  const summary = h('span', { class: 'kz-photo-count' });
  const current = h('strong', { class: 'kz-photo-current' });
  const bulk = button('Загрузить несколько фото', () => files.click());
  const pick = button('Загрузить фото', () => file.click());
  const repeat = button('Повторить фото в пустых кадрах', () => {
    const source = getAsset(draft.slots[selected]?.asset) ? draft.slots[selected] : draft.slots.find((s) => getAsset(s.asset));
    if (!source) return;
    for (const slot of draft.slots) if (!getAsset(slot.asset)) slot.asset = source.asset;
    status.textContent = 'Пустые кадры заполнены выбранной фотографией.';
    drawSlots(); redraw();
  });
  const controls = [];
  for (const [key, title, min, max, step] of [
    ['zoom', 'Масштаб фото', 1, PHOTO_MAX_ZOOM, .05], ['x', 'По горизонтали', 0, 1, .01], ['y', 'По вертикали', 0, 1, .01],
  ]) {
    const input = h('input', { type: 'range', min, max, step, 'aria-label': title, oninput: () => {
      const slot = draft.slots[selected];
      if (!slot) return;
      slot[key] = Number(input.value);
      output.textContent = Math.round(slot[key] * 100) + '%';
      const frame = svg.querySelector(`[data-photo-slot="${selected}"]`);
      const asset = getAsset(slot.asset);
      if (frame && asset) {
        const box = { w: Number(frame.getAttribute('width')), h: Number(frame.getAttribute('height')) };
        frame.setAttribute('viewBox', photoCropViewBox(box, asset, slot));
      }
    } });
    const output = h('output');
    controls.push({ key, input, output, row: h('label', { class: 'kz-photo-slider' }, h('span', null, title), input, output) });
  }
  const crop = h('div', { class: 'kz-photo-crop' }, controls.map((c) => c.row));
  const countHeading = h('div', { class: 'kz-photo-heading' }, h('h3', null, 'Фотографии'), summary);
  const fieldset = h('fieldset', { class: 'kz-photo-fields' }, textFields,
    countHeading, bulk, frames, current, h('div', { class: 'kz-photo-picks' }, pick, repeat), crop, files, file);
  const save = button('Применить', apply, true);
  const cancel = button('Отмена', () => dialog.close());
  const footer = h('footer', { class: 'kz-photo-footer' }, status, cancel, save);
  dialog.append(h('div', { class: 'kz-photo-shell' }, h('header', null, h('h2', { tabindex: '-1' }, PHOTO_LAYOUTS[draft.layout].title + ' · ' + draft.word)),
    h('div', { class: 'kz-photo-content' }, preview, h('div', { class: 'kz-photo-scroll' }, fieldset)), footer));
  dialog.addEventListener('keydown', (event) => { event.stopPropagation(); });
  const viewport = window.visualViewport;
  const sizeToKeyboard = () => {
    if (!viewport) return;
    dialog.style.setProperty('--photo-height', viewport.height + 'px');
    dialog.style.setProperty('--photo-top', viewport.offsetTop + 'px');
  };
  dialog.addEventListener('close', () => {
    viewport?.removeEventListener('resize', sizeToKeyboard);
    viewport?.removeEventListener('scroll', sizeToKeyboard);
    for (const asset of previewAssets.values()) URL.revokeObjectURL(asset.src);
    dialog.remove();
    if (originalFocus?.isConnected) originalFocus.focus({ preventScroll: true });
  });
  dialog.addEventListener('dragover', (e) => { e.stopPropagation(); if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  dialog.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!loading && e.dataTransfer.files.length) upload([...e.dataTransfer.files], e.dataTransfer.files.length === 1 ? [selected] : bulkIndices());
  });
  dialog.addEventListener('paste', (e) => {
    if (e.clipboardData?.files.length) {
      e.preventDefault(); e.stopPropagation();
      if (!loading) upload([...e.clipboardData.files], [selected]);
    }
  });
  files.onchange = () => {
    const batch = [...files.files];
    files.value = '';
    if (batch.length) upload(batch, bulkIndices());
  };
  file.onchange = () => {
    const chosen = file.files[0];
    file.value = '';
    if (chosen) upload([chosen], [selected]);
  };

  function bulkIndices() {
    const all = draft.slots.map((_, i) => i);
    const missing = all.filter((i) => !getAsset(draft.slots[i].asset));
    return missing.length ? missing : all;
  }
  async function upload(batch, targets) {
    if (loading || !targets.length || !draft.slots.length) return;
    loading = fieldset.disabled = save.disabled = true;
    let added = 0;
    const failures = [];
    for (const image of batch) {
      if (added === targets.length || !dialog.open) break;
      status.textContent = 'Загружаем ' + image.name + '…';
      try {
        const { blob, w, h } = await prepareImageFile(image);
        const asset = { src: await blobToDataURL(blob), w, h, name: image.name };
        if (!dialog.open) return;
        const id = uid('a');
        additions[id] = asset;
        previewAssets.set(id, { ...asset, src: URL.createObjectURL(blob) });
        Object.assign(draft.slots[targets[added++]], emptySlot(), { asset: id });
      } catch (err) {
        failures.push(image.name + ' — ' + (err.message || 'не удалось прочитать файл'));
      }
    }
    loading = fieldset.disabled = save.disabled = false;
    if (!dialog.open) return;
    if (added) selected = targets[0];
    const extra = batch.length - added - failures.length;
    status.textContent = [added && `Загружено фото: ${added}.`, extra > 0 && `Свободные кадры закончились. Осталось файлов: ${extra}.`, ...failures].filter(Boolean).join(' ');
    drawSlots(); redraw();
  }
  function selectInitialSlot() {
    syncSlots();
    selected = 0;
  }
  function drawForm() {
    syncSlots();
    const letters = draft.layout === 'letters';
    const label = letters ? 'Слово' : draft.layout === 'archive' ? 'Отчество' : 'Заголовок';
    titleInput.setAttribute('aria-label', label);
    titleLabel.firstElementChild.textContent = label;
    titleInput.maxLength = letters ? 20 : 40;
    titleInput.value = draft.word || '';
    caption.value = draft.caption || '';
    date.value = draft.date || '';
    ink.value = draft.ink || '#101010';
    effect.value = draft.mono ? 'mono' : 'color';
    status.textContent = '';
    drawSlots(); redraw();
  }
  function chooseSlot(i) {
    selected = i;
    drawSlots();
    const active = frames.children[i];
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function drawSlots() {
    const filled = draft.slots.filter((s) => getAsset(s.asset)).length;
    summary.textContent = `${filled} из ${labels.length}`;
    const scroll = frames.scrollLeft;
    frames.replaceChildren(...labels.map((label, i) => {
      const asset = getAsset(draft.slots[i].asset);
      return h('button', { type: 'button', class: 'kz-photo-frame', 'data-slot': i, 'aria-label': label, 'aria-pressed': String(selected === i), onclick: () => chooseSlot(i) },
        asset ? h('img', { src: (previewAssets.get(draft.slots[i].asset) || asset).src, alt: '' }) : h('span', { class: 'kz-photo-plus', 'aria-hidden': 'true' }, '+'), h('small', null, label));
    }));
    frames.scrollLeft = scroll;
    const slot = draft.slots[selected], asset = slot && getAsset(slot.asset);
    current.textContent = slot ? labels[selected] + (asset ? ' · ' + asset.name : '') : 'Введите слово, чтобы добавить фотографии.';
    pick.disabled = bulk.disabled = !labels.length;
    pick.textContent = asset ? 'Заменить фото' : 'Загрузить фото';
    repeat.hidden = !filled || filled === labels.length;
    const repeatSource = asset || draft.slots.map((s) => getAsset(s.asset)).find(Boolean);
    repeat.title = repeatSource ? 'Заполнить пустые кадры фотографией ' + repeatSource.name : '';
    repeat.textContent = asset ? 'Повторить фото в пустых кадрах' : 'Повторить первое фото в пустых кадрах';
    bulk.title = filled === labels.length ? 'Заменить фотографии по порядку' : 'Заполнить пустые кадры по порядку';
    crop.hidden = !asset;
    if (slot) for (const { key, input, output } of controls) {
      input.value = slot[key] ?? (key === 'zoom' ? 1 : .5);
      output.textContent = Math.round(Number(input.value) * 100) + '%';
    }
  }
  function redraw() {
    captionFontLabel.hidden = !draft.caption && !draft.date;
    inkLabel.hidden = draft.layout === 'letters' && !draft.caption && !draft.date && !draft.word.includes('-');
    svg.setAttribute('viewBox', `${-draft.w / 2} ${-draft.h / 2} ${draft.w} ${draft.h}`);
    for (const family of photoFonts(draft)) if (!liveFonts.has(family)) {
      liveFonts.add(family);
      ensureFont(family, 'Я Aa', family === 'Dela Gothic One' ? 400 : 700);
    }
    const missingPhotos = draft.slots.some((slot) => !getAsset(slot.asset));
    example.hidden = !missingPhotos;
    const images = Object.fromEntries(draft.slots.filter((s) => s.asset).map((s) => [s.asset, previewAssets.get(s.asset) || getAsset(s.asset)]));
    svg.innerHTML = photoTemplateMarkup(draft, images, { demo: missingPhotos, editable: true });
  }
  function apply() {
    if (loading) return;
    if (draft.layout === 'letters' && /[^А-Яа-яЁёA-Za-z0-9 -]/u.test(draft.word)) {
      status.textContent = 'Для буквенного принта используйте русский или английский алфавит, цифры, пробелы и дефис.';
      titleInput.focus(); return;
    }
    if (!draft.word?.trim() || !labels.length) {
      status.textContent = draft.layout === 'archive' ? 'Введите отчество.' : 'Введите текст для фотопринта.';
      titleInput.focus(); return;
    }
    const error = printCodeError(draft.codeKind || 'none', draft.codeValue || '');
    if (error) { status.textContent = error; codeValue.focus(); return; }
    const missing = draft.slots.findIndex((slot) => !getAsset(slot.asset));
    if (missing !== -1) {
      status.textContent = draft.slots.some((slot) => getAsset(slot.asset))
        ? 'Добавьте фото в каждый кадр или повторите уже загруженное фото.'
        : 'Загрузите свои фотографии для печати.';
      chooseSlot(missing); return;
    }
    const used = Object.fromEntries(draft.slots.filter((s) => additions[s.asset]).map((s) => [s.asset, additions[s.asset]]));
    try {
      const result = draft.codeKind === 'none' ? { ...draft, codeValue: '' } : draft;
      actions.savePhotoTemplate(result, used, existing?.id);
      dialog.close();
    } catch (err) {
      status.textContent = err.message || 'Не удалось применить фотопринт.';
    }
  }

  selectInitialSlot();
  drawForm();
  root.append(dialog);
  dialog.showModal();
  sizeToKeyboard();
  viewport?.addEventListener('resize', sizeToKeyboard);
  viewport?.addEventListener('scroll', sizeToKeyboard);
  if (existing) {
    const ids = [...new Set(draft.slots.map((s) => s.asset).filter(Boolean))];
    void (async () => {
      for (const id of ids) {
        if (!dialog.open) return;
        if (getAsset(id)) await cachePreview(id, getAsset(id));
      }
      if (dialog.open) { drawSlots(); redraw(); }
    })();
  }
  dialog.querySelector('h2').focus({ preventScroll: true });
  return dialog;
}
