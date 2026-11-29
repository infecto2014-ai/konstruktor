// Единая сетка 24 × 24. Крупные силуэты инструментов читаются и на нижней панели телефона.
// Пятно печати и второй тон наследуют палитру кнопки, включая её выбранное состояние.
const tone = 'var(--kz-icon-tone, transparent)';
const mark = 'var(--kz-icon-mark, currentColor)';

const icons = {
  product: `
    <path fill="${tone}" d="m8.2 3-4.6 2L1.8 9.9l3.7 1.5 1.2-2.2v11.3h10.6V9.2l1.2 2.2 3.7-1.5L20.4 5l-4.6-2a4 4 0 0 1-7.6 0Z"/>
    <path d="M8.2 3c.5 3.9 7.1 3.9 7.6 0" stroke-width="1.2"/>
    <path fill="${mark}" stroke="none" d="M10 10h5.2v4.6H10z"/>`,
  templates: `
    <path d="M3 17V4.8C3 3.8 3.8 3 4.8 3H17"/>
    <rect x="6.5" y="6.5" width="14.5" height="14.5" rx="1.5" fill="${tone}"/>
    <path d="M9.5 10h3.5v8H9.5z" fill="${mark}" stroke="none"/>
    <path d="M15.7 10h2.7m-2.7 3.5h2.7m-2.7 3.5h2.7" stroke-width="1.4"/>`,
  image: `
    <g transform="rotate(-6 12 12)">
      <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="1.9" fill="${tone}"/>
      <circle cx="8.1" cy="8.1" r="1.7" fill="${mark}" stroke="none"/>
      <path d="m5.7 16.5 4-4.5 2.3 2.1 3.8-5 2.5 3v4.4Z" fill="currentColor" stroke="none"/>
    </g>`,
  text: `
    <path fill="currentColor" fill-rule="evenodd" stroke="none" d="M1.7 19.5 7.5 4h3l5.8 15.5h-3.2l-1.3-3.9H6.1l-1.3 3.9ZM7 13h3.9L9 7.1Z"/>
    <path d="M16.7 10c3.8-1.2 5 0 5 2.9v6m-.1-5.4h-2.4c-4.7 0-4 6.7.6 5.2l1.8-1.1" stroke="${mark}" stroke-width="1.85"/>`,
  shapes: `
    <path fill="${tone}" d="m8 2.7 5.2 8.3H2.8Z"/>
    <rect x="3.7" y="14.2" width="7.3" height="7.1" rx="1"/>
    <circle cx="17.4" cy="15.6" r="4.7" fill="${mark}" stroke="none"/>`,
  layers: `
    <path d="m2.7 16.6 9.3 4.6 9.3-4.6m-18.6-4.5 9.3 4.6 9.3-4.6"/>
    <path d="M2.7 7.5 12 2.8l9.3 4.7-9.3 4.7Z" fill="${tone}"/>
    <path d="m8.4 7.5 3.6-1.8 3.6 1.8L12 9.3Z" fill="${mark}" stroke="none"/>`,
  folder: `
    <path d="M2.4 18.1V5.8c0-1 .6-1.6 1.6-1.6h4.8L11 6.5h6.6c1.1 0 1.7.6 1.7 1.6v2.6" fill="${tone}"/>
    <path d="M3 19.8 5.5 11h15.9l-2.2 7.8c-.2.6-.6 1-1.3 1Z" fill="${tone}"/>
    <path d="M8.2 14.5h4.4" stroke="${mark}" stroke-width="2.1"/>`,

  undo: '<path d="M9.3 4.6 3.5 10l5.8 5.4M4.4 10h9.7c3.9 0 6.4 2.3 6.4 5.8 0 2-.8 3.4-2.4 4.5"/>',
  redo: '<path d="m14.7 4.6 5.8 5.4-5.8 5.4m4.9-5.4H9.9c-3.9 0-6.4 2.3-6.4 5.8 0 2 .8 3.4 2.4 4.5"/>',
  plus: '<path d="M12 4.5v15m-7.5-7.5h15" stroke-width="2.2"/>',
  minus: '<path d="M4.5 12h15" stroke-width="2.2"/>',
  fit: '<path d="M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5"/><rect x="7.7" y="8.6" width="8.6" height="6.8" rx=".8"/>',
  trash: '<path d="M3.3 7h17.4M6 7l.9 12.4c.1 1 .6 1.6 1.6 1.6h7c1 0 1.5-.6 1.6-1.6L18 7M8.8 7V4.1c0-.6.5-1.1 1.2-1.1h4c.7 0 1.2.5 1.2 1.1V7"/><path d="m10 10 .4 7m3.6-7-.4 7" stroke-width="1.5"/>',
  copy: '<path d="M7.5 16.7H4.3V3.5h12v3.1"/><rect x="8.3" y="8" width="12.2" height="13" rx="1.1"/><path d="M11.6 12h5.5"/>',
  lock: '<path d="M7.5 10V7.3a4.5 4.5 0 1 1 9 0V10"/><rect x="4.6" y="10" width="14.8" height="11" rx="2"/><path d="M12 14.2V17" stroke-width="2.3"/>',
  unlock: '<path d="M7.4 10V7.2a4.5 4.5 0 0 1 8.7-1.6"/><rect x="4.6" y="10" width="14.8" height="11" rx="2"/><path d="M12 14.2V17" stroke-width="2.3"/>',
  eye: '<path d="M1.8 12c2.8-4.4 6-6.5 10.2-6.5s7.4 2.1 10.2 6.5c-2.8 4.4-6 6.5-10.2 6.5S4.6 16.4 1.8 12Z"/><circle cx="12" cy="12" r="3.15" stroke="none" fill="currentColor"/>',
  eyeOff: '<path d="m3 3 18 18M9.4 5.8a12 12 0 0 1 2.6-.3c4.2 0 7.4 2.1 10.2 6.5l-2.8 3.4M5.6 7.7A17.5 17.5 0 0 0 1.8 12c2.8 4.4 6 6.5 10.2 6.5a11 11 0 0 0 4-.7"/><path d="M9 11.5a3 3 0 0 0 3.5 3.5" stroke-width="2.25"/>',
  up: '<path d="M12 20V4.5m-6 6L12 4l6 6"/>',
  down: '<path d="M12 4v15.5m-6-6 6 6.5 6-6.5"/>',
  top: '<path d="M4 3.3h16M12 21V8m-5 5 5-5.5 5 5.5"/>',
  bottom: '<path d="M4 20.7h16M12 3v13m-5-5 5 5.5 5-5.5"/>',
  group: '<path d="M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5"/><path d="M6.7 6.7h6.8v6.8H6.7zm4.4 9.9v.7h6.2v-6.2h-.7"/>',
  ungroup: '<path d="M3 3h7v7H3zm11 11h7v7h-7zM14 4h5v5m0-5-5.6 5.6M4 14v5h5m-5 0 5.6-5.6"/>',
  flipH: '<path d="M12 2.8v18.4" stroke-dasharray="2 3"/><path d="m2.5 17.8 6.1-11v11Z"/><path d="m21.5 17.8-6.1-11v11Z" fill="currentColor" stroke="none"/>',
  flipV: '<path d="M2.8 12h18.4" stroke-dasharray="2 3"/><path d="m6.2 2.5 11 6.1h-11Z"/><path d="m6.2 21.5 11-6.1h-11Z" fill="currentColor" stroke="none"/>',
  crop: '<path d="M6.8 2v15.2H22M2 6.8h15.2V22"/><path d="m12.5 11.5 8.1-8.1" stroke-dasharray="2 3"/>',
  alignCx: '<path d="M12 1.8v3m0 5.4v3.3m0 5.4v3.3"/><path d="M3 6h18v3H3zM6.3 14.5h11.4v3H6.3Z" fill="currentColor" stroke="none"/>',
  alignCy: '<path d="M1.8 12h3m5.4 0h3.3m5.4 0h3.3"/><path d="M6 3h3v18H6zm8.5 3.3h3v11.4h-3Z" fill="currentColor" stroke="none"/>',
  bold: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M6 3h6.5c6.7 0 7.3 6.8 3.6 8.5 5 1.8 4.3 9.5-2.7 9.5H6Zm3.4 3v4.3h2.9c3.5 0 3.7-4.3.2-4.3Zm0 7.1V18h3.7c3.6 0 4-4.9-.2-4.9Z"/>',
  italic: '<path d="M11 3.8h7.6M5.4 20.2H13M14.9 4l-5.8 16" stroke-width="2.2"/>',
  alignL: '<path d="M3.5 4.5h17m-17 5h10.5m-10.5 5h15m-15 5h8"/>',
  alignC: '<path d="M3.5 4.5h17m-14 5h11m-13 5h15m-11.5 5h8"/>',
  alignR: '<path d="M3.5 4.5h17m-10.5 5h10.5m-15 5h15m-8 5h8"/>',
  upload: '<path d="M12 15V3m-5.2 5.3L12 3l5.2 5.3M3.8 15.7v4.5h16.4v-4.5"/>',
  download: '<path d="M12 3v12m-5.2-5.3L12 15l5.2-5.3M3.8 16.7v3.5h16.4v-3.5"/>',
  close: '<path d="m5.5 5.5 13 13m0-13-13 13" stroke-width="2"/>',
  check: '<path d="m3.5 12.6 5.1 5.2 11.9-12" stroke-width="2.3"/>',
  send: '<path d="m2.3 10.3 19.4-7.6-6.2 18.6-4.7-7.7Zm8.5 3.3L21 3.4"/>',
  mug: '<path d="M3 6.5h13v10.3a3.9 3.9 0 0 1-3.9 3.9H6.9A3.9 3.9 0 0 1 3 16.8Zm13 2.2h2.6a3.4 3.4 0 0 1 0 6.8H16"/><path d="M6.6 10.2h5.6v4.3H6.6Z" fill="currentColor" stroke="none"/>',
  flat: '<rect x="2.2" y="6.1" width="19.6" height="12" rx="1.3"/><path d="M6.2 7.9v8.5m11.6-8.5v8.5" stroke-dasharray="1.7 2.4"/>',
  rotateView: '<path d="M5 14.2c-1.6-.8-2.5-1.9-2.5-3.1 0-2.7 4.3-4.8 9.5-4.8s9.5 2.1 9.5 4.8-4.3 4.8-9.5 4.8H7.8m3.3-3.4-3.6 3.4 3.6 3.3"/>',
  fire: '<path d="M13.6 2.2c.6 4.1 4.3 6.2 4.8 10.6l1.2-1.5c2.6 6.2-1.3 10.3-7.2 10.3-4.7 0-8-3.1-8-7.7 0-2.9 1.4-5.7 4.2-8.5.1 2.4.9 3.5 2.1 4.3 1.4-1.8 2.4-4.1 2.9-7.5Z"/><path d="M12.5 13c-.4 2-2.2 2.9-2.2 4.7a2.2 2.2 0 0 0 4.4-.1c0-1.6-1.6-2.6-2.2-4.6Z" fill="currentColor" stroke="none"/>',
  more: '<path d="M4.3 10.5h3v3h-3zm6.2 0h3v3h-3zm6.2 0h3v3h-3z" fill="currentColor" stroke="none"/>',
  back: '<path d="M21 12H3.5m7-7-7 7 7 7"/>',
  chevronDown: '<path d="m5.7 9.1 6.3 6.3 6.3-6.3" stroke-width="2"/>',
  chevronRight: '<path d="m9.1 5.7 6.3 6.3-6.3 6.3" stroke-width="2"/>',
  sparkle: '<path d="m10.2 4.8 2 5.3 5.4 2-5.4 2-2 5.3-2-5.3-5.4-2 5.4-2Z"/><path d="M18.7 2.2v4.6m-2.3-2.3H21"/>',
  fileIn: '<path d="M5.7 8.5V3H15l4.6 4.6V21H5.7v-3M14.5 3v5.2h5.1M2.5 13h10m-3-3.1 3.1 3.1-3.1 3.1"/>',
  dots: '<path d="M7.3 3.8h3v3h-3zm6.4 0h3v3h-3zm-6.4 6.7h3v3h-3zm6.4 0h3v3h-3zm-6.4 6.7h3v3h-3zm6.4 0h3v3h-3z" fill="currentColor" stroke="none"/>',
};

export function icon(name, size = 20) {
  return `<svg class="kz-i" data-icon="${name}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name] || ''}</svg>`;
}
