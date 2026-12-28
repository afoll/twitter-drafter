import { importDrafts } from './drafts.js';
import { checkGroup } from './validate.js';

// TLB1 | uint32 big-endian JSON byte length | UTF-8 JSON | original files,
// once per ID in first-appearance order. Only the manifest is read into JS.
const MAGIC = 'TLB1';
const MAX_JSON = 16 * 1024 * 1024;
const KEYS = new Set(['id', 'name', 'type', 'size', 'alt', 'duration']);

function check(condition) {
  if (!condition) throw new Error('Invalid Threadline backup.');
}

function attachments(drafts) {
  const unique = new Map();
  for (const draft of drafts) {
    for (const { media = [] } of draft.posts) {
      check(Array.isArray(media));
      checkGroup(media);
      for (const item of media) {
        check(item && Object.keys(item).every(key => KEYS.has(key)));
        const { id, name, type, size, alt = '', duration } = item;
        check(typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id));
        check(typeof name === 'string' && name.length && !/[/\\]/.test(name));
        check(typeof type === 'string' && Number.isSafeInteger(size) && size > 0 && size <= 512 * 1024 * 1024);
        check(typeof alt === 'string' && [...alt].length <= 1000 &&
          (duration === undefined || (Number.isFinite(duration) && duration >= 0)));
        const previous = unique.get(id);
        if (previous) check(previous.type === type && previous.size === size);
        else unique.set(id, item);
      }
    }
  }
  return unique;
}

export async function makeBackup(drafts, readBlob) {
  const media = attachments(drafts);
  const json = new Blob([JSON.stringify({ drafts }, null, media.size ? 0 : 2)], { type: 'application/json;charset=utf-8' });
  check(json.size <= MAX_JSON);
  if (!media.size) return { filename: 'threadline-backup.json', blob: json };

  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.size);
  const parts = [MAGIC, length, json];
  for (const { id, size, type } of media.values()) {
    const file = await readBlob(id);
    if (!(file instanceof Blob) || file.size !== size || file.type !== type) {
      throw new Error('An attachment is missing or damaged. Backup was not saved.');
    }
    parts.push(file);
  }
  return { filename: 'threadline-backup.threadline', blob: new Blob(parts, { type: 'application/octet-stream' }) };
}

export async function readBackup(file) {
  const binary = await file.slice(0, 4).text() === MAGIC;
  let offset = 0, length = file.size;
  if (binary) {
    check(file.size >= 8);
    length = new DataView(await file.slice(4, 8).arrayBuffer()).getUint32(0);
    offset = 8;
  }
  check(length > 0 && length <= MAX_JSON && offset + length <= file.size);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.slice(offset, offset + length).arrayBuffer());
  offset += length;
  const drafts = importDrafts(text);
  const source = JSON.parse(text).drafts;
  const media = attachments(source);
  check(binary === (media.size > 0));

  // Imported IDs only identify data in this file. Never resolve them in the local database.
  const ids = new Map(), files = new Map();
  for (const { id, size, type } of media.values()) {
    check(size <= file.size - offset);
    const fresh = crypto.randomUUID();
    ids.set(id, fresh);
    files.set(fresh, file.slice(offset, offset + size, type));
    offset += size;
  }
  check(offset === file.size);
  source.forEach((draft, i) => draft.posts.forEach(({ media }, j) => {
    if (media?.length) {
      drafts[i].posts[j].media = media.map(item => ({ alt: '', ...item, id: ids.get(item.id) }));
    }
  }));
  return { drafts, files };
}
