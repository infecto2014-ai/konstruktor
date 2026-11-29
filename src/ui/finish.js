// Экран «Готово»: файлы для печати, изображения изделия, проект и заявка.
// Модуль грузится только при открытии — экспорт не утяжеляет старт.

import { h, download } from '../core/util.js';
import { icon } from './icons.js';
import { usedAreas, printPNG, areaSVG, mockupPNG, fileBase, feasibleDpi, PRINT_DPI } from '../export/export.js';
import { estimate, estimatePayload, estimateFiles, buildFiles, orderSummary, summaryText, submitOrder, CONTACTS } from '../order/order.js';
import { projectSnapshot, projectToBlob } from '../core/storage.js';
import { renderMug } from '../editor/mug.js';

const rub = (n) => n.toLocaleString('ru-RU') + ' ₽';

export function openFinish(app) {
  const { store, notify } = app;
  const { doc, product } = store.state;
  const used = usedAreas(doc, product);
  const opener = document.activeElement;
  let working = false;
  const close = () => {
    if (working) return;
    opener?.focus();
    overlay.classList.remove('is-open');
    setTimeout(() => overlay.remove(), 200);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const fields = [...sheet.querySelectorAll('button:not(:disabled),input,select,textarea,a[href]')];
    if (e.shiftKey && document.activeElement === fields[0]) { e.preventDefault(); fields.at(-1)?.focus(); }
    if (!e.shiftKey && document.activeElement === fields.at(-1)) { e.preventDefault(); fields[0]?.focus(); }
  };
  document.addEventListener('keydown', onKey);

  /** Кнопка, которая на время работы показывает «Готовлю…» */
  const job = (label, ico, fn, cls = 'kz-btn-ghost') => {
    const b = h('button', { class: 'kz-btn ' + cls, html: icon(ico, 18) + `<span>${label}</span>` });
    b.onclick = async () => {
      if (working) return;
      working = true;
      b.disabled = true;
      const old = b.innerHTML;
      b.innerHTML = '<span class="kz-spin"></span><span>Готовлю…</span>';
      try {
        await fn();
      } catch (err) {
        console.warn(err);
        notify('Не получилось: ' + (err.message || err), 'error');
      } finally {
        working = false;
        b.disabled = false;
        b.innerHTML = old;
      }
    };
    return b;
  };

  // ---------- печатные файлы ----------
  const printRows = used.length
    ? used.map(({ side, area, count }) => {
        const dpi = feasibleDpi(area);
        return h('li', { class: 'kz-file' },
          h('div', null,
            h('b', null, side.title === area.title ? area.title : `${side.title} · ${area.title}`),
            h('small', null, `${area.w} × ${area.h} мм · ${dpi} dpi${dpi < PRINT_DPI ? ' (максимум для браузера)' : ''} · элементов: ${count}`)),
          h('div', { class: 'kz-row' },
            job('PNG', 'download', async () => {
              const r = await printPNG(doc, product, side.id, area.id);
              download(r.blob, `${fileBase(product, side, area)}_${r.dpi}dpi.png`);
            }),
            job('SVG', 'download', async () => {
              download(new Blob([await areaSVG(doc, product, side.id, area.id)], { type: 'image/svg+xml' }), `${fileBase(product, side, area)}.svg`);
            })));
      })
    : [h('li', { class: 'kz-note' }, 'Дизайн пока пустой — добавьте фото или текст.')];

  // ---------- изображения изделия ----------
  const sidesUsed = product.sides.filter((s) => used.some((u) => u.side.id === s.id));
  const mockRows = sidesUsed.map((s) =>
    job(s.title, 'image', async () => download(await mockupPNG(doc, product, s.id), `${fileBase(product, s)}_mockup.png`)));
  if (product.preview?.type === 'mug' && used.length) {
    for (const [view, t] of [['right', 'Кружка: ручка справа'], ['left', 'Кружка: ручка слева']]) {
      mockRows.push(job(t, 'mug', async () => {
        const c = await renderMug(doc, product, { view, hot: true, scale: 8 });
        download(await new Promise((r) => c.toBlob(r, 'image/png')), `${fileBase(product)}_mug_${view}.png`);
      }));
    }
  }

  // ---------- заявка ----------
  const colored = doc.color && !['white','black'].includes(doc.color);
  const minQty = colored && ['tshirt','hoodie','shopper'].includes(product.id)
    ? (product.id === 'shopper' ? 10 : 5) : product.minQty || 1;
  const form = { quantity: Math.max(minQty, doc.order?.quantity || 1), size: doc.order?.size || product.sizes?.[2] || null, name: '', contact: '', comment: '' };
  const priceBox = h('div', { class: 'kz-price' });
  const drawPrice = () => {
    const est = app.options.quote ? app.options.quote(estimatePayload(doc, product, form.quantity)) : estimate(doc, product, form.quantity);
    if (!est) {
      priceBox.innerHTML = `<span>Стоимость рассчитает менеджер</span>${product.priceNote ? `<small>${product.priceNote}</small>` : ''}`;
      return;
    }
    priceBox.innerHTML =
      `<ul>${est.lines.map((l) => `<li><span>${l.title}</span><b>${rub(l.price)}</b></li>`).join('')}</ul>` +
      `<div class="kz-price-t"><span>Предварительно, ${est.quantity} шт</span><b>${rub(est.total)}</b></div>` +
      (minQty > 1 ? `<small>Минимальный тираж для этого варианта — ${minQty} шт.</small>` : '') +
      `<small>Точную цену подтвердит мастерская после проверки макета</small>`;
  };
  const inp = (k, attrs) => {
    const el = h(attrs.tag || 'input', { class: 'kz-in', ...attrs, tag: null });
    el.value = form[k] ?? '';
    el.addEventListener('input', () => {
      form[k] = attrs.type === 'number' ? el.valueAsNumber : el.value;
      if (attrs.type === 'number' && (!Number.isSafeInteger(form[k]) || form[k] < minQty)) {
        priceBox.textContent = `Укажите целый тираж от ${minQty} шт.`;
        return;
      }
      if (k === 'quantity' || k === 'size') {
        store.change((d) => (d.order = { ...(d.order || {}), [k]: form[k] }), { history: false });
        drawPrice();
      }
    });
    return el;
  };
  const sizeSel = product.sizes
    ? h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Размер'),
        (() => {
          const s = h('select', { class: 'kz-select' }, product.sizes.map((x) => h('option', { value: x }, x)));
          s.value = form.size;
          s.onchange = () => {
            form.size = s.value;
            store.change((d) => (d.order = { ...(d.order || {}), size: s.value }), { history: false });
          };
          return s;
        })())
    : null;
  const status = h('div', { class: 'kz-order-status', role: 'status' });
  const integrated = typeof app.options.onEstimate === 'function';
  const addToEstimate = job('Сохранить в смету', 'check', async () => {
    if (!used.length) throw new Error('Добавьте рисунок, текст или фон зоны');
    if (!Number.isSafeInteger(form.quantity) || form.quantity < minQty) throw new Error('Проверьте тираж');
    const fields = sheet.querySelectorAll('input,select');
    fields.forEach(el => el.disabled = true);
    try {
      await app.saveCurrent();
      const snapshot = projectSnapshot(doc);
      // The integration receives its own asset records. Data URL strings are immutable.
      for (const id of Object.keys(snapshot.assets)) snapshot.assets[id] = { ...snapshot.assets[id] };
      snapshot.order = { size: form.size, quantity: form.quantity };
      const payload = estimatePayload(snapshot, product, form.quantity);
      payload.files = await estimateFiles(payload, product, title => { status.textContent = 'Подготовка PNG · ' + title; });
      await app.options.onEstimate(payload);
      status.textContent = 'Позиция сохранена в смете';
    } catch (error) {
      status.textContent = error.message;
      throw error;
    } finally {
      fields.forEach(el => el.disabled = false);
    }
  }, 'kz-btn-primary');
  const sendBtn = job('Отправить в мастерскую', 'send', async () => {
    if (!used.length) throw new Error('добавьте дизайн');
    if (!Number.isSafeInteger(form.quantity) || form.quantity < minQty) throw new Error('Проверьте тираж');
    if (!form.name.trim() || !form.contact.trim()) {
      status.innerHTML = '<p class="kz-err">Укажите имя и телефон или Telegram — чтобы мы могли связаться</p>';
      return;
    }
    const summary = orderSummary(doc, product, form);
    const files = await buildFiles(doc, product, (t) => (status.innerHTML = `<p class="kz-note">${t}…</p>`));
    const res = await submitOrder(summary, files, app.options.orderEndpoint);
    if (!res.manual) {
      status.innerHTML = '<p class="kz-ok">Заявка отправлена! Мы свяжемся с вами в рабочее время.</p>';
      return;
    }
    // Приёма заявок на сервере пока нет — отдаём файлы и текст заявки клиенту
    for (const f of files) download(f.blob, f.name);
    const text = summaryText(summary);
    download(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${fileBase(product)}_zayavka.txt`);
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {}
    status.replaceChildren(
      h('div', { class: 'kz-ok' },
        h('b', null, copied ? 'Файлы скачаны, текст заявки скопирован' : 'Файлы и текст заявки готовы к скачиванию'),
        h('p', null, 'Отправьте их нам удобным способом — и мы подтвердим заказ:'),
        h('div', { class: 'kz-row kz-row-wrap' },
          h('a', { class: 'kz-btn kz-btn-dark', href: CONTACTS.telegram, target: '_blank', rel: 'noopener' }, 'Telegram'),
          h('a', { class: 'kz-btn kz-btn-ghost', href: `mailto:${CONTACTS.email}?subject=${encodeURIComponent('Заказ из конструктора: ' + product.title)}&body=${encodeURIComponent(text)}` }, 'Почта'),
          h('a', { class: 'kz-btn kz-btn-ghost', href: 'tel:' + CONTACTS.phone.replace(/[^\d+]/g, '') }, CONTACTS.phone))));
  }, 'kz-btn-primary');

  const sheet = h('div', { class: 'kz-finish', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Готово' },
    h('header', null, h('h3', null, 'Готово к печати'), h('button', { class: 'kz-ib', 'aria-label': 'Закрыть', html: icon('close', 20), onclick: close })),
    h('div', { class: 'kz-finish-body' },
      h('section', { class: 'kz-sec' },
        h('h4', null, 'Печатные макеты'),
        h('p', { class: 'kz-note' }, product.category === 'print' ? 'Только дизайн, в натуральную величину, с вылетами под обрез.' : 'Только дизайн, в натуральную величину. Прозрачный фон — для печати на ткани и сувенирах.'),
        h('ul', { class: 'kz-files' }, printRows)),
      mockRows.length ? h('section', { class: 'kz-sec' }, h('h4', null, 'Изображение изделия'), h('div', { class: 'kz-row kz-row-wrap' }, mockRows)) : null,
      h('section', { class: 'kz-sec' },
        h('h4', null, 'Проект'),
        h('p', { class: 'kz-note' }, 'Файл можно открыть в конструкторе и продолжить редактирование.'),
        job('Скачать проект', 'download', async () => download(projectToBlob(doc), `${fileBase(product)}.msuv.json`))),
      h('section', { class: 'kz-sec kz-order' },
        h('h4', null, integrated ? 'Позиция сметы' : 'Заявка в мастерскую'),
        h('div', { class: 'kz-grid2' },
          sizeSel,
          h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Количество'), inp('quantity', { type: 'number', min: minQty, inputmode: 'numeric' }))),
        priceBox,
        integrated ? addToEstimate : [
        h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Имя'), inp('name', { autocomplete: 'name' })),
        h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Телефон или Telegram'), inp('contact', { autocomplete: 'tel' })),
        h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Комментарий'), inp('comment', { tag: 'textarea', rows: 2 })),
        sendBtn],
        status)));
  const overlay = h('div', { class: 'kz-modal', onclick: (e) => e.target === overlay && close() }, sheet);
  app.root.append(overlay);
  drawPrice();
  sheet.querySelector('button').focus();
  requestAnimationFrame(() => overlay.classList.add('is-open'));
}
