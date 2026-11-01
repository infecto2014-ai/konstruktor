// Экран «Готово»: файлы для печати, изображения изделия, проект и заявка.
// Модуль грузится только при открытии — экспорт не утяжеляет старт.

import { h, download } from '../core/util.js';
import { icon } from './icons.js';
import { usedAreas, printPNG, areaSVG, mockupPNG, fileBase, feasibleDpi, PRINT_DPI } from '../export/export.js';
import { estimate, buildFiles, orderSummary, summaryText, submitOrder, CONTACTS } from '../order/order.js';
import { projectToBlob } from '../core/storage.js';
import { renderMug } from '../editor/mug.js';

const rub = (n) => n.toLocaleString('ru-RU') + ' ₽';

export function openFinish(app) {
  const { store, notify } = app;
  const { doc, product } = store.state;
  const used = usedAreas(doc, product);
  const close = () => {
    overlay.classList.remove('is-open');
    setTimeout(() => overlay.remove(), 200);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);

  /** Кнопка, которая на время работы показывает «Готовлю…» */
  const job = (label, ico, fn, cls = 'kz-btn-ghost') => {
    const b = h('button', { class: 'kz-btn ' + cls, html: icon(ico, 18) + `<span>${label}</span>` });
    b.onclick = async () => {
      b.disabled = true;
      const old = b.innerHTML;
      b.innerHTML = '<span class="kz-spin"></span><span>Готовлю…</span>';
      try {
        await fn();
      } catch (err) {
        console.error(err);
        notify('Не получилось: ' + (err.message || err), 'error');
      } finally {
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
  const minQty = product.minQty || 1;
  const form = { quantity: Math.max(minQty, doc.order?.quantity || 1), size: doc.order?.size || product.sizes?.[2] || null, name: '', contact: '', comment: '' };
  const priceBox = h('div', { class: 'kz-price' });
  const drawPrice = () => {
    const est = estimate(doc, product, form.quantity);
    if (!est) {
      priceBox.innerHTML = `<span>Стоимость рассчитает менеджер</span>${product.priceNote ? `<small>${product.priceNote}</small>` : ''}`;
      return;
    }
    priceBox.innerHTML =
      `<ul>${est.lines.map((l) => `<li><span>${l.title}</span><b>${rub(l.price)}</b></li>`).join('')}</ul>` +
      `<div class="kz-price-t"><span>Предварительно, ${est.quantity} шт</span><b>${rub(est.total)}</b></div>` +
      (est.quantity > form.quantity ? `<small>Минимальный тираж — ${minQty} шт</small>` : '') +
      `<small>Точную цену подтвердит мастерская после проверки макета</small>`;
  };
  const inp = (k, attrs) => {
    const el = h(attrs.tag || 'input', { class: 'kz-in', ...attrs, tag: null });
    el.value = form[k] ?? '';
    el.addEventListener('input', () => {
      form[k] = attrs.type === 'number' ? Math.max(1, parseInt(el.value) || 1) : el.value;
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
  const status = h('div', { class: 'kz-order-status' });
  const sendBtn = job('Отправить в мастерскую', 'send', async () => {
    if (!used.length) throw new Error('добавьте дизайн');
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
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
    status.replaceChildren(
      h('div', { class: 'kz-ok' },
        h('b', null, 'Файлы заявки скачаны, текст заявки скопирован'),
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
        h('h4', null, 'Заявка в мастерскую'),
        h('div', { class: 'kz-grid2' },
          sizeSel,
          h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Количество'), inp('quantity', { type: 'number', min: minQty, inputmode: 'numeric' }))),
        priceBox,
        h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Имя'), inp('name', { autocomplete: 'name' })),
        h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Телефон или Telegram'), inp('contact', { autocomplete: 'tel' })),
        h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, 'Комментарий'), inp('comment', { tag: 'textarea', rows: 2 })),
        sendBtn,
        status)));
  const overlay = h('div', { class: 'kz-modal', onclick: (e) => e.target === overlay && close() }, sheet);
  app.root.append(overlay);
  drawPrice();
  requestAnimationFrame(() => overlay.classList.add('is-open'));
}
