import { QrCode, QrSegment } from '../vendor/qrcodegen.js';
import { BARS } from '../vendor/code128-patterns.js';

const utf8 = new TextEncoder();
const qrLimit = 256;
const barcodeLimit = 24;

export function printCodeError(kind, value) {
  if (kind === 'none') return '';
  if (kind !== 'qr' && kind !== 'barcode') return 'Выберите QR-код или штрихкод.';
  if (typeof value !== 'string' || !value.length) return 'Введите данные для кода.';
  if (kind === 'barcode') {
    if (/[^\x00-\x7f]/.test(value)) return 'Для Code 128 используйте латиницу, цифры и знаки ASCII.';
    if (value.length > barcodeLimit) return 'Для Code 128 в футере доступно до 24 символов.';
  } else {
    if (/[\ud800-\udfff]/u.test(value)) return 'В тексте QR-кода есть повреждённый символ.';
    if (value.length > qrLimit || utf8.encode(value).length > qrLimit) return 'Для QR-кода в футере доступно до 256 байт UTF-8.';
  }
  return '';
}

// Code 128 symbols use the same index for ASCII space through underscore in sets A and B.
function code128Symbols(value) {
  if (/^(?:[0-9]{2})+$/.test(value)) {
    return [105, ...value.match(/../g).map(Number)]; // Set C packs two digits per symbol.
  }
  let useA = value.charCodeAt(0) < 32;
  const symbols = [useA ? 103 : 104];
  for (const char of value) {
    const ascii = char.charCodeAt(0);
    if (!useA && ascii < 32) { symbols.push(101); useA = true; }
    if (useA && ascii > 95) { symbols.push(100); useA = false; }
    symbols.push(ascii < 32 ? ascii + 64 : ascii - 32);
  }
  return symbols;
}

function barcodeGraphic(value) {
  const symbols = code128Symbols(value);
  let sum = symbols[0];
  for (let i = 1; i < symbols.length; i++) sum += i * symbols[i];
  symbols.push(sum % 103, 106);
  const bits = symbols.map(symbol => BARS[symbol]).join('');
  const path = Array.from(bits.matchAll(/1+/g), run => {
    const width = run[0].length;
    return `M${10 + run.index} 0h${width}v1h-${width}z`;
  }).join('');
  return { width: bits.length + 20, height: 1, path };
}

let lastQr;
function qrGraphic(value) {
  if (lastQr?.value === value) return lastQr;
  // ECI 26 explicitly identifies UTF-8 to scanners decoding Cyrillic text.
  const segments = [QrSegment.makeEci(26), QrSegment.makeBytes(utf8.encode(value))];
  const matrix = QrCode.encodeSegments(segments, QrCode.Ecc.MEDIUM);
  const runs = [];
  for (let y = 0; y < matrix.size; y++) {
    for (let x = 0; x < matrix.size;) {
      if (!matrix.getModule(x, y)) { x++; continue; }
      const start = x;
      while (x < matrix.size && matrix.getModule(x, y)) x++;
      const width = x - start;
      runs.push(`M${start + 4} ${y + 4}h${width}v1h-${width}z`);
    }
  }
  lastQr = { value, width: matrix.size + 8, height: matrix.size + 8, path: runs.join('') };
  return lastQr;
}

export function printCodeMarkup(kind, value, x, y, w, h) {
  if (kind === 'none' || printCodeError(kind, value)) return '';
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return '';
  const graphic = kind === 'qr' ? qrGraphic(value) : barcodeGraphic(value);
  const aspect = kind === 'qr' ? 'xMidYMid meet' : 'none';
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${graphic.width} ${graphic.height}" preserveAspectRatio="${aspect}"><rect width="${graphic.width}" height="${graphic.height}" fill="#fff"/><path fill="#000" d="${graphic.path}"/></svg>`;
}
