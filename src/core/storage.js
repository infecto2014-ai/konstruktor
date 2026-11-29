// Хранение проектов в браузере (IndexedDB): картинки занимают мегабайты,
// localStorage для этого мал.

import { availableTypefaces, CAPTION_FONTS, PHOTO_LAYOUTS, PHOTO_MAX_ZOOM, photoSlots } from '../elements/photo-template.js';

import { printCodeError } from '../elements/print-codes.js';

export function assetHolders(element) {
  return element.type === 'photoPrint' ? element.slots : element.asset ? [element] : [];
}

const DB = 'msuv-konstruktor';
const STORE = 'projects';
const INFO = 'project-info';
let dbp;

function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 2);
      let blocked = false;
      r.onupgradeneeded = e => {
        if (!e.oldVersion) r.result.createObjectStore(STORE, { keyPath: 'id' });
        const info = r.result.createObjectStore(INFO, { keyPath: 'id' });
        if (e.oldVersion === 1) {
          const cursor = r.transaction.objectStore(STORE).openCursor();
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (!row) return;
            const { id, name, productId, updated, thumb } = row.value;
            info.put({ id, name, productId, updated, thumb });
            row.continue();
          };
        }
      };
      r.onblocked = () => {
        blocked = true;
        dbp = null;
        rej(new Error('Закройте другие вкладки с прежней версией конструктора и повторите сохранение'));
      };
      r.onsuccess = () => {
        const conn = r.result;
        if (blocked) { conn.close(); return; }
        conn.onversionchange = () => { conn.close(); dbp = null; };
        res(conn);
      };
      r.onerror = () => { dbp = null; rej(r.error); };
    });
  }
  return dbp;
}

async function tx(stores, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(stores, mode);
    let req;
    try { req = fn(t); }
    catch (error) { t.abort(); rej(error); return; }
    t.oncomplete = () => res(req?.result);
    t.onabort = t.onerror = () => rej(t.error || new Error('Не удалось сохранить проект'));
  });
}

/** Удалить из проекта картинки, на которые больше никто не ссылается */
export function pruneAssets(doc) {
  const used = new Set(doc.elements.flatMap(assetHolders).map((e) => e.asset));
  for (const k of Object.keys(doc.assets)) if (!used.has(k)) delete doc.assets[k];
  return doc;
}

// The editor replaces an uploaded asset when the picture changes. Only the layout mutates.
export function projectSnapshot(doc) {
  const { assets, ...model } = doc;
  return pruneAssets({ ...structuredClone(model), assets: { ...assets } });
}

const storedImages = new WeakMap();
function databaseAsset(asset) {
  let entry = storedImages.get(asset);
  if (!entry || entry.src !== asset.src) {
    entry = { src: asset.src, blob: new Blob([asset.src]) };
    storedImages.set(asset, entry);
  }
  return { ...asset, src: entry.blob };
}

export function saveProject(doc, thumb) {
  const { id, name, productId, updated } = doc;
  const assets = Object.fromEntries(Object.entries(doc.assets).map(([key, asset]) => [key, databaseAsset(asset)]));
  return tx([STORE, INFO], 'readwrite', t => {
    t.objectStore(INFO).put({ id, name, productId, updated, thumb });
    return t.objectStore(STORE).put({ id, doc: { ...doc, assets } });
  });
}

export async function loadProject(id) {
  const record = await tx(STORE, 'readonly', t => t.objectStore(STORE).get(id));
  const doc = record?.doc;
  if (doc) await Promise.all(Object.values(doc.assets || {}).map(async asset => {
    if (!(asset.src instanceof Blob)) return; // version 1 saves kept the data URL as text
    const blob = asset.src;
    asset.src = await blob.text();
    storedImages.set(asset, { src: asset.src, blob });
  }));
  return doc;
}

export const deleteProject = id => tx([STORE, INFO], 'readwrite', t => {
  t.objectStore(INFO).delete(id);
  return t.objectStore(STORE).delete(id);
});

/** Список проектов без самих документов, свежие сверху */
export async function listProjects() {
  const info = await tx(INFO, 'readonly', t => t.objectStore(INFO).getAll());
  return info.sort((a, b) => b.updated - a.updated);
}

export const LAST_KEY = 'msuv-konstruktor:last';

export function rememberLast(id) {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {}
}

export function lastProjectId() {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

/** Файл проекта: тот же документ с картинками внутри */
export function projectToBlob(doc) {
  return new Blob([JSON.stringify({ format: 'msuv-project', ...pruneAssets({ ...doc, assets: { ...doc.assets } }) })], { type: 'application/json' });
}

export async function projectFromFile(file) {
  const data = JSON.parse(await file.text());
  if (data.format !== 'msuv-project' || !data.productId || !Array.isArray(data.elements)) {
    throw new Error('Это не файл проекта конструктора');
  }
  // Из переносимого JSON берём только автономные растр и значения модели.
  const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]+$/.test(value) && !Object.hasOwn(Object.prototype,value);
  const color = value => value === 'none' || /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value);
  const invalid = () => { throw new Error('В файле проекта повреждены параметры макета'); };
  if (!id(data.productId)) invalid();
  const objectIds = new Set();
  for (const [key, asset] of Object.entries(data.assets || {})) {
    if (!id(key) || !asset || typeof asset.src !== 'string' ||
        !/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(asset.src) ||
        !Number.isFinite(asset.w) || !Number.isFinite(asset.h) || asset.w <= 0 || asset.h <= 0) invalid();
  }
  for (const [key,value] of Object.entries(data.backgrounds || {})) {
    if (!/^[a-z0-9_-]+:[a-z0-9_-]+$/i.test(key) || !color(value)) invalid();
  }
  for (const e of data.elements) {
    if (!e || !id(e.id) || !id(e.side) || !id(e.area) || objectIds.has(e.id)) invalid();
    objectIds.add(e.id);
    if (!['shape','text','image','photoPrint'].includes(e.type)) invalid();
    for (const n of ['x','y','w','h']) if (!Number.isFinite(e[n])) invalid();
    for (const n of ['weight','stretchX','rotation','opacity','size','strokeWidth']) {
      if (e[n] != null && !Number.isFinite(e[n])) invalid();
    }
    for (const c of [e.fill,e.stroke,e.shadow?.color,e.border?.color]) if (c && !color(c)) invalid();
    for (const key of ['kind','asset','mask','filter','group']) if (e[key] && !id(e[key])) invalid();
    if (e.type === 'image' && !Object.hasOwn(data.assets || {},e.asset)) invalid();
    if (e.type === 'photoPrint') {
      if (!Object.hasOwn(PHOTO_LAYOUTS, e.layout) || typeof e.word !== 'string' || !e.word.trim() ||
          e.word.length > (e.layout === 'letters' ? 20 : 40) || e.w <= 0 || e.h <= 0 ||
          typeof e.caption !== 'string' || e.caption.length > 80 || typeof e.date !== 'string' || e.date.length > 24 ||
          typeof e.mono !== 'boolean' || !/^#[0-9a-f]{6}$/i.test(e.ink)) invalid();
      if (e.typeface !== undefined && !availableTypefaces(e).includes(e.typeface)) invalid();
      if (e.captionFont !== undefined && !CAPTION_FONTS.includes(e.captionFont)) invalid();
      if (e.codeKind !== undefined || e.codeValue !== undefined) {
        if (e.layout !== 'poster' || !['none','barcode','qr'].includes(e.codeKind) || typeof e.codeValue !== 'string' ||
            (e.codeKind === 'none' && e.codeValue !== '') || printCodeError(e.codeKind, e.codeValue)) invalid();
      }
      if (e.layout === 'letters' && /[^А-Яа-яЁёA-Za-z0-9 -]/u.test(e.word)) invalid();
      if (!Array.isArray(e.slots) || !e.slots.length || e.slots.length !== photoSlots(e.layout, e.word).length) invalid();
      for (const slot of e.slots) {
        if (!slot || !id(slot.asset) || !Object.hasOwn(data.assets || {}, slot.asset) ||
            !Number.isFinite(slot.zoom) || slot.zoom < 1 || slot.zoom > PHOTO_MAX_ZOOM ||
            ![slot.x, slot.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) invalid();
      }
    }
    if (e.font && !/^[\p{L}0-9 -]+$/u.test(e.font)) invalid();
  }
  delete data.format;
  return data;
}
