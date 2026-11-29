// Элементы управления инспектора: число, ползунок, цвет, переключатели.
// Каждый контрол умеет sync() — обновить значение без пересоздания DOM.

import { h, round, uid } from '../core/util.js';
import { icon } from './icons.js';

export const PALETTE = ['#16141b', '#ffffff', '#00a0dc', '#e5007d', '#ffd21f', '#e63b2e', '#2fa34a', '#1f2a44', '#8a5cf6', '#b9bbbd'];

export function createBinder() {
  const syncs = [];
  return {
    add(fn) {
      syncs.push(fn);
      return fn;
    },
    sync() {
      for (const s of syncs) s();
    },
  };
}

/** Поле с подписью */
export const field = (label, ...ctl) => h('label', { class: 'kz-f' }, h('span', { class: 'kz-f-l' }, label), ...ctl);

export function num(b, { get, set, step = 1, min, max, unit, digits = 1 }) {
  const input = h('input', { type: 'number', inputmode: 'decimal', step, min, max, class: 'kz-num' });
  const commit = () => {
    const v = parseFloat(String(input.value).replace(',', '.'));
    if (Number.isFinite(v)) set(min != null ? Math.max(min, max != null ? Math.min(max, v) : v) : v);
  };
  input.addEventListener('change', () => { commit(); input.value = round(get(), digits); });
  input.addEventListener('keydown', (e) => e.key === 'Enter' && input.blur());
  b.add(() => document.activeElement !== input && (input.value = round(get(), digits)));
  return h('span', { class: 'kz-num-w' }, input, unit ? h('i', null, unit) : null);
}

export function range(b, { get, set, min, max, step, fmt = (v) => v, gesture }) {
  const id = uid('r');
  const input = h('input', { type: 'range', id, min, max, step, class: 'kz-range' });
  const out = h('output', { for: id });
  let g = null;
  input.addEventListener('pointerdown', () => (g = gesture()));
  input.addEventListener('input', () => {
    set(parseFloat(input.value), g || 'kbd-' + id);
    out.textContent = fmt(parseFloat(input.value));
  });
  input.addEventListener('change', () => (g = null));
  b.add(() => {
    if (document.activeElement !== input) input.value = get();
    out.textContent = fmt(get());
  });
  return h('span', { class: 'kz-range-w' }, input, out);
}

/** Цвет: палитра + произвольный цвет; allowNone — кнопка «нет» */
export function color(b, { get, set, allowNone, gesture }) {
  const native = h('input', { type: 'color', class: 'kz-color-native', 'aria-label': 'Свой цвет' });
  let g = null;
  native.addEventListener('focus', () => (g = gesture()));
  native.addEventListener('input', () => set(native.value, g));
  const sw = PALETTE.map((c) => h('button', { type: 'button', class: 'kz-sw', style: `--sw:${c}`, title: c, onclick: () => set(c) }));
  const none = allowNone ? h('button', { type: 'button', class: 'kz-sw kz-sw-none', title: 'Без цвета', onclick: () => set('none') }) : null;
  const custom = h('span', { class: 'kz-sw kz-sw-custom', title: 'Свой цвет' }, native);
  b.add(() => {
    const v = get();
    [...sw, none].forEach((s) => s && s.classList.toggle('is-on', (s === none ? 'none' : s.title) === (v || 'none').toLowerCase()));
    if (v && v !== 'none' && v[0] === '#' && document.activeElement !== native) native.value = v.length === 4 ? '#' + [...v.slice(1)].map((x) => x + x).join('') : v;
    custom.classList.toggle('is-on', !!v && v !== 'none' && !PALETTE.includes(v.toLowerCase()));
  });
  return h('div', { class: 'kz-colors' }, none, sw, custom);
}

/** Группа кнопок-переключателей: options [{ value, icon, title }] */
export function seg(b, { get, set, options, multi }) {
  const btns = options.map((o) =>
    h('button', { type: 'button', class: 'kz-seg-b', title: o.title, 'aria-label': o.title, html: o.icon ? icon(o.icon, 18) : o.label, onclick: () => set(multi ? !get(o.value) : o.value, o.value) }),
  );
  b.add(() => btns.forEach((x, i) => {
    const on = multi ? !!get(options[i].value) : get() === options[i].value;
    x.classList.toggle('is-on', on);
    x.setAttribute('aria-pressed', on ? 'true' : 'false');
  }));
  return h('div', { class: 'kz-seg' }, btns);
}

export const iconBtn = (name, title, onclick, cls = '') =>
  h('button', { type: 'button', class: 'kz-ib ' + cls, title, 'aria-label': title, html: icon(name, 18), onclick });
