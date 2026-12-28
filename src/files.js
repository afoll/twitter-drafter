import { STORAGE } from './drafts.js';
import { checkGroup, inspectMedia } from './validate.js';

// Keep originals out of localStorage so keystrokes never serialize large files.
// Local HTML copies can share a file: database in some browsers.
const dbName = 'threadline.media.v1' + (location.protocol === 'file:' ? ':' + location.pathname : '');
let connection;

function database() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        db.onclose = () => { connection = undefined; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

async function access(mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode);
    tx.onabort = () => reject(tx.error);
    try {
      const request = run(tx.objectStore('files'));
      tx.oncomplete = () => resolve(request?.result);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export function readBlob(id) {
  return access('readonly', store => store.get(id));
}

async function storeFiles(files) {
  if (!files.size) return;
  try {
    await access('readwrite', store => {
      for (const [id, blob] of files) store.add(blob.slice(0, blob.size, blob.type), id);
    });
  } catch {
    throw new Error('Couldn’t save media. Check available space and browser storage permissions.');
  }
}

export async function prepareMedia(existing, files) {
  checkGroup([...existing, ...files]);
  const media = [], blobs = new Map();
  for (const file of files) {
    const data = await inspectMedia(file);
    const id = crypto.randomUUID();
    media.push({ ...data, id, alt: '' });
    blobs.set(id, file);
  }
  await storeFiles(blobs);
  return media;
}

export async function restoreMedia(drafts, files) {
  const inspected = new Map();
  for (const { posts } of drafts) {
    for (const { media = [] } of posts) {
      checkGroup(media);
      for (const item of media) {
        if (!inspected.has(item.id)) {
          inspected.set(item.id, await inspectMedia(files.get(item.id), item.name));
        }
        const info = inspected.get(item.id);
        delete item.duration;
        Object.assign(item, info);
      }
    }
  }
  // Validate the entire backup before writing any files.
  await storeFiles(files);
}

function referenced() {
  const ids = new Set();
  const value = localStorage.getItem(STORAGE);
  if (!value) throw new Error('Library unavailable');
  for (const { posts } of JSON.parse(value).drafts) {
    for (const { media = [] } of posts) for (const item of media) ids.add(item.id);
  }
  return ids;
}

// Duplicated drafts share immutable originals. Give Undo time to restore the
// reference, then check all saved drafts again, including edits in other tabs.
export async function cleanupFiles() {
  try {
    const ids = await access('readonly', store => store.getAllKeys());
    if (!ids.length) return;
    const used = referenced();
    const unused = ids.filter(id => !used.has(id));
    if (unused.length) setTimeout(() => {
      access('readwrite', store => {
        const now = referenced();
        for (const id of unused) if (!now.has(id)) store.delete(id);
      }).catch(() => {}); // Retry on next launch.
    }, 9000);
  } catch { /* Text editing still works with IndexedDB disabled. */ }
}
