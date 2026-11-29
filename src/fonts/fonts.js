// Шрифты для надписей. Файлы лежат рядом (woff2, кириллица + латиница)
// и подгружаются только когда шрифт реально выбран.
// Чтобы добавить шрифт: положите woff2 в эту папку и допишите строку в FONTS.
// weights: [400, 700] с одним файлом — вариативный шрифт; bold: отдельный файл жирного.

const CYR = 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116';
const LAT = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';

export const FONT_CATS = [
  { id: 'sans', title: 'Без засечек' },
  { id: 'display', title: 'Акцидентные' },
  { id: 'serif', title: 'С засечками' },
  { id: 'script', title: 'Рукописные' },
  { id: 'fun', title: 'Декоративные' },
];

export const FONTS = [
  { family: "Montserrat", slug: 'montserrat', cat: 'sans', variable: true },
  { family: "Roboto", slug: 'roboto', cat: 'sans', variable: true },
  { family: "Roboto Condensed", slug: 'roboto-condensed', cat: 'sans', variable: true, weightRange: '100 900' },
  { family: "Open Sans", slug: 'open-sans', cat: 'sans', variable: true },
  { family: "Inter", slug: 'inter', cat: 'sans', variable: true },
  { family: "Manrope", slug: 'manrope', cat: 'sans', variable: true },
  { family: "Nunito", slug: 'nunito', cat: 'sans', variable: true },
  { family: "Raleway", slug: 'raleway', cat: 'sans', variable: true },
  { family: "Jost", slug: 'jost', cat: 'sans', variable: true },
  { family: "Exo 2", slug: 'exo-2', cat: 'sans', variable: true },
  { family: "Ubuntu", slug: 'ubuntu', cat: 'sans', bold: true },
  { family: "Rubik", slug: 'rubik', cat: 'sans', variable: true },
  { family: "Comfortaa", slug: 'comfortaa', cat: 'sans', variable: true },
  { family: "Oswald", slug: 'oswald', cat: 'sans', variable: true },
  { family: "Yanone Kaffeesatz", slug: 'yanone-kaffeesatz', cat: 'sans', variable: true },
  { family: "Unbounded", slug: 'unbounded', cat: 'display', variable: true },
  { family: "Russo One", slug: 'russo-one', cat: 'display' },
  { family: "Dela Gothic One", slug: 'dela-gothic-one', cat: 'display' },
  { family: "Rubik Mono One", slug: 'rubik-mono-one', cat: 'display' },
  { family: "Tektur", slug: 'tektur', cat: 'display', variable: true },
  { family: "Train One", slug: 'train-one', cat: 'display' },
  { family: "Rampart One", slug: 'rampart-one', cat: 'display' },
  { family: "Seymour One", slug: 'seymour-one', cat: 'display' },
  { family: "Stalinist One", slug: 'stalinist-one', cat: 'display' },
  { family: "Ruslan Display", slug: 'ruslan-display', cat: 'display' },
  { family: "Poiret One", slug: 'poiret-one', cat: 'display' },
  { family: "Jura", slug: 'jura', cat: 'display', variable: true },
  { family: "Playfair Display", slug: 'playfair-display', cat: 'serif', variable: true },
  { family: "Lora", slug: 'lora', cat: 'serif', variable: true },
  { family: "PT Serif", slug: 'pt-serif', cat: 'serif', bold: true },
  { family: "Merriweather", slug: 'merriweather', cat: 'serif', variable: true },
  { family: "Cormorant Garamond", slug: 'cormorant-garamond', cat: 'serif', variable: true },
  { family: "Alice", slug: 'alice', cat: 'serif' },
  { family: "Yeseva One", slug: 'yeseva-one', cat: 'serif' },
  { family: "Prata", slug: 'prata', cat: 'serif' },
  { family: "Old Standard TT", slug: 'old-standard-tt', cat: 'serif', bold: true },
  { family: "Kelly Slab", slug: 'kelly-slab', cat: 'serif' },
  { family: "Lobster", slug: 'lobster', cat: 'script' },
  { family: "Pacifico", slug: 'pacifico', cat: 'script' },
  { family: "Caveat", slug: 'caveat', cat: 'script', variable: true },
  { family: "Marck Script", slug: 'marck-script', cat: 'script' },
  { family: "Great Vibes", slug: 'great-vibes', cat: 'script' },
  { family: "Bad Script", slug: 'bad-script', cat: 'script' },
  { family: "Neucha", slug: 'neucha', cat: 'script' },
  { family: "Amatic SC", slug: 'amatic-sc', cat: 'script', bold: true },
  { family: "Pangolin", slug: 'pangolin', cat: 'script' },
  { family: "Kurale", slug: 'kurale', cat: 'script' },
  { family: "Philosopher", slug: 'philosopher', cat: 'script', bold: true },
  { family: "Press Start 2P", slug: 'press-start-2p', cat: 'fun' },
  { family: "Pixelify Sans", slug: 'pixelify-sans', cat: 'fun', variable: true },
  { family: "Rubik Wet Paint", slug: 'rubik-wet-paint', cat: 'fun' },
  { family: "Rubik Glitch", slug: 'rubik-glitch', cat: 'fun' },
  { family: "Rubik Doodle Shadow", slug: 'rubik-doodle-shadow', cat: 'fun' },
  { family: "Rubik Bubbles", slug: 'rubik-bubbles', cat: 'fun' },
  { family: "Rubik Spray Paint", slug: 'rubik-spray-paint', cat: 'fun' },
  { family: "Rubik Moonrocks", slug: 'rubik-moonrocks', cat: 'fun' },
  { family: "Rubik Puddles", slug: 'rubik-puddles', cat: 'fun' },
  { family: "Rubik Beastly", slug: 'rubik-beastly', cat: 'fun' },
  { family: "Rubik Vinyl", slug: 'rubik-vinyl', cat: 'fun' },
  { family: "Underdog", slug: 'underdog', cat: 'fun' },
  { family: "Pattaya", slug: 'pattaya', cat: 'fun' },
];

export const DEFAULT_FONT = 'Rubik';

const url = (file) => new URL('./' + file, import.meta.url).href;

/** Описание @font-face для шрифта: [{weight, subset, file, range}] */
function faces(f) {
  const list = [];
  for (const [subset, range] of [['cyrillic', CYR], ['latin', LAT]]) {
    list.push({ weight: f.weightRange || (f.variable ? '400 700' : '400'), file: `${f.slug}-${subset}-400.woff2`, range });
    if (f.bold) list.push({ weight: '700', file: `${f.slug}-${subset}-700.woff2`, range });
  }
  return list;
}

const registered = new Set();

/**
 * Подключить шрифт и дождаться загрузки нужных начертаний. Браузер скачивает
 * только те файлы (кириллица/латиница, обычный/жирный), что нужны для text.
 */
export function ensureFont(family, text = 'АаBb', weight = 400) {
  const f = FONTS.find((x) => x.family === family);
  if (!f) return Promise.resolve();
  if (!registered.has(family)) {
    registered.add(family);
    for (const fc of faces(f)) {
      document.fonts.add(new FontFace(f.family, `url(${url(fc.file)}) format('woff2')`, { weight: fc.weight, unicodeRange: fc.range, display: 'swap' }));
    }
  }
  return document.fonts.load(`${weight >= 600 ? 700 : 400} 16px '${family}'`, text || ' ').catch(() => null);
}

const b64cache = new Map();

async function fileBase64(file) {
  if (!b64cache.has(file)) {
    b64cache.set(
      file,
      fetch(url(file))
                .then((r) => {
          if (!r.ok) throw new Error('Не удалось загрузить файл шрифта ' + file);
          return r.arrayBuffer();
        })
        .then((buf) => {
          let s = '';
          const bytes = new Uint8Array(buf);
          for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          return btoa(s);
        }).catch((err) => { b64cache.delete(file); throw err; }),
    );
  }
  return b64cache.get(file);
}

/**
 * CSS со встроенными шрифтами — для экспорта SVG/PNG. Отрисованный через
 * <img> SVG не видит шрифты страницы, поэтому кладём их внутрь файла.
 */
export async function embeddedFontCSS(families) {
  const out = [];
  for (const family of new Set(families)) {
    const f = FONTS.find((x) => x.family === family);
    if (!f) continue;
    for (const fc of faces(f)) {
      const b64 = await fileBase64(fc.file);
      out.push(`@font-face{font-family:'${f.family}';font-weight:${fc.weight};unicode-range:${fc.range};src:url(data:font/woff2;base64,${b64}) format('woff2')}`);
    }
  }
  return out.join('\n');
}

export const fontStack = (family) => `'${family}', sans-serif`;
