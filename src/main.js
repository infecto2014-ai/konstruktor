// Точка входа модуля. Подключение на любой странице сайта:
//
//   <link rel="stylesheet" href="/konstruktor/styles/konstruktor.css">
//   <div id="konstruktor"></div>
//   <script type="module">
//     import { mountKonstruktor } from '/konstruktor/src/main.js';
//     mountKonstruktor(document.getElementById('konstruktor'), { product: 'tshirt' });
//   </script>
//
// Опции:
//   product        — id изделия при первом открытии (например, из ссылки ?product=mug)
//   returnUrl, initialDoc, quantity, size, color — вход из карточки или сохранённой позиции.
//   onEstimate(payload), quote(payload) — передача макетов и расчёт на сайте 4.0.
//   orderEndpoint  — URL приёма заявок (multipart POST). Без него заявка
//                    отдаётся клиенту файлами + контакты мастерской.

import { createApp } from './ui/app.js';
import { registerImageProcessor } from './elements/image.js';

export { registerImageProcessor };

export function mountKonstruktor(el, options = {}) {
  if (!el) throw new Error('mountKonstruktor: не найден элемент для конструктора');
  const params = new URLSearchParams(location.search);
  return createApp(el, { product: params.get('product'), color: params.get('color'), size: params.get('size'), quantity: params.get('quantity'), ...options });
}
