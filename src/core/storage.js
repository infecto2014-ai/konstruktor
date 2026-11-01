// Хранение проектов в браузере (IndexedDB): картинки занимают мегабайты,
// localStorage для этого мал.

const DB = 'msuv-konstruktor';
const STORE = 'projects';
let dbp;

function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}

/** Удалить из проекта картинки, на которые больше никто не ссылается */
export function pruneAssets(doc) {
  const used = new Set(doc.elements.filter((e) => e.asset).map((e) => e.asset));
  for (const k of Object.keys(doc.assets)) if (!used.has(k)) delete doc.assets[k];
  return doc;
}

export const saveProject = (doc, thumb) =>
  tx('readwrite', (s) => s.put({ id: doc.id, name: doc.name, productId: doc.productId, updated: doc.updated, thumb, doc }));

export const loadProject = (id) => tx('readonly', (s) => s.get(id)).then((r) => r?.doc);

export const deleteProject = (id) => tx('readwrite', (s) => s.delete(id));

/** Список проектов без самих документов, свежие сверху */
export async function listProjects() {
  const all = (await tx('readonly', (s) => s.getAll())) || [];
  return all
    .map(({ id, name, productId, updated, thumb }) => ({ id, name, productId, updated, thumb }))
    .sort((a, b) => b.updated - a.updated);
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
  return new Blob([JSON.stringify({ format: 'msuv-project', ...pruneAssets(structuredClone(doc)) })], { type: 'application/json' });
}

export async function projectFromFile(file) {
  const data = JSON.parse(await file.text());
  if (data.format !== 'msuv-project' || !data.productId || !Array.isArray(data.elements)) {
    throw new Error('Это не файл проекта конструктора');
  }
  delete data.format;
  return data;
}
