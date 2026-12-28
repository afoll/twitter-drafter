import test from 'node:test';
import assert from 'node:assert/strict';
import { draft } from '../src/drafts.js';
import { makeBackup, readBackup } from '../src/backup.js';

const photo = { id: 'photo', type: 'image/png', name: '神社.png', size: 4, alt: 'Torii gate ⛩️' };
const clip = { id: 'clip', type: 'video/mp4', name: 'river.mp4', size: 2, alt: '', duration: 24.5 };
const originals = {
  photo: new Blob([Uint8Array.of(0, 255, 7, 42)], { type: photo.type }),
  clip: new Blob([Uint8Array.of(9, 32)], { type: clip.type }),
};

function library() {
  const entry = draft('Kyoto 京都', ['Near the train station.', '', 'River'], true);
  entry.posts[0].media = [photo];
  entry.posts[1].media = [{ ...photo, alt: 'A second description' }];
  entry.posts[2].media = [clip];
  return [entry];
}

test('text drafts use the original JSON and import without media', async () => {
  const drafts = [draft('Notes', ['One', 'Two'])];
  const { filename, blob } = await makeBackup(drafts);
  assert.equal(filename, 'threadline-backup.json');
  assert.equal(await blob.text(), JSON.stringify({ drafts }, null, 2));
  const copy = await readBackup(blob);
  assert.equal(copy.files.size, 0);
  assert.equal(copy.drafts[0].posts[1].text, 'Two');
  assert.notEqual(copy.drafts[0].id, drafts[0].id);
});

test('binary backup preserves raw bytes, reuses shared files and remaps all IDs', async () => {
  const drafts = library();
  const calls = [];
  const { filename, blob } = await makeBackup(drafts, async id => {
    calls.push(id);
    return originals[id];
  });
  assert.equal(filename, 'threadline-backup.threadline');
  assert.deepEqual(calls, ['photo', 'clip']);
  assert.deepEqual(new Uint8Array(await blob.slice(-6).arrayBuffer()), Uint8Array.of(0, 255, 7, 42, 9, 32));
  const { drafts: [copy], files } = await readBackup(blob);
  assert.equal(files.size, 2);
  assert.equal(copy.title, drafts[0].title);
  assert.equal(copy.numbered, true);
  assert.notEqual(copy.id, drafts[0].id);
  assert.equal(copy.posts[0].media[0].id, copy.posts[1].media[0].id);
  for (const [i, post] of copy.posts.entries()) {
    const before = drafts[0].posts[i];
    const media = post.media[0], old = before.media[0];
    assert.notEqual(post.id, before.id);
    assert.notEqual(media.id, old.id);
    assert.deepEqual({ ...media, id: old.id }, old);
    assert.equal(files.get(media.id).type, old.type);
    assert.deepEqual(await files.get(media.id).arrayBuffer(), await originals[old.id].arrayBuffer());
  }
});

test('missing, mismatched or conflicting files cannot be exported', async () => {
  for (const bad of [undefined, originals.clip, new Blob(['x'], { type: photo.type })]) {
    await assert.rejects(makeBackup(library(), () => bad), /attachment/);
  }
  const drafts = library();
  drafts[0].posts[1].media[0].size++;
  await assert.rejects(makeBackup(drafts, id => originals[id]));
});

test('cannot import external or dangling references, truncated files or invalid lengths', async () => {
  const drafts = library();
  const { blob } = await makeBackup(drafts, id => originals[id]);
  for (const invalid of [
    new Blob([JSON.stringify({ drafts })]),
    new Blob(['TLB1', Uint8Array.of(255, 255, 255, 255)]),
    blob.slice(0, 7), blob.slice(0, -1), new Blob([blob, 'surplus']),
  ]) await assert.rejects(readBackup(invalid));

  for (const bad of [{ id: 'https://example.com/photo' }, { src: 'https://example.com/photo' },
    { size: -1 }, { size: 1.5 }, { type: 'text/html' }]) {
    const entry = draft('Bad');
    entry.posts[0].media = [{ ...photo, ...bad }];
    const json = new Blob([JSON.stringify({ drafts: [entry] })]);
    const length = new DataView(new ArrayBuffer(4));
    length.setUint32(0, json.size);
    await assert.rejects(readBackup(new Blob(['TLB1', length, json, originals.photo])));
  }
});
