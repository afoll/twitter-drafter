import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCEPT, checkGroup, inspectMedia } from '../src/validate.js';

const jpg = { type: 'image/jpeg' }, gif = { type: 'image/gif' }, mp4 = { type: 'video/mp4' };

test('the picker and per-post media rules agree', () => {
  for (const type of ACCEPT.split(',')) checkGroup([{ type }]);
  checkGroup([jpg, mp4, { type: 'image/png' }, { type: 'image/webp' }]);
  assert.throws(() => checkGroup(Array(5).fill(jpg)), /four/);
  assert.throws(() => checkGroup([gif, gif]), /GIF/);
  assert.throws(() => checkGroup([jpg, gif]), /GIF/);
  for (const type of ['image/svg+xml', 'text/html', '', 'constructor', '__proto__']) {
    assert.throws(() => checkGroup([{ type }]), /Choose/);
  }
});

test('size checks run before reading or decoding a file', async () => {
  for (const [item, max] of [[jpg, 5], [gif, 15], [mp4, 512]]) {
    await assert.rejects(inspectMedia({ ...item, size: max * 1024 * 1024 + 1 }), new RegExp(max + ' MB'));
  }
});

test('rejects empty, mislabeled or active content before creating a preview', async () => {
  for (const type of ACCEPT.split(',')) {
    await assert.rejects(inspectMedia(new Blob(['<svg></svg>'], { type })), /format/);
    await assert.rejects(inspectMedia(new Blob([], { type })), /format/);
  }
  await assert.rejects(inspectMedia(new Blob(['GIF89a'], jpg)), /format/);
  await assert.rejects(inspectMedia(new Blob(['0000ftypqt  '], mp4)), /format/);
});

test('download names are leaf names with the validated extension', async t => {
  // Stub only native decoding here. Browser checks use real image data.
  globalThis.document = { createElement: () => ({ decode: async () => {}, removeAttribute() {} }) };
  t.after(() => { delete globalThis.document; });
  const blob = new Blob([Uint8Array.of(0xff, 0xd8, 0xff)], jpg);
  for (const [name, expected] of [
    ['C:\\folder\\holiday.jpg', 'holiday.jpg'],
    ['../.image\u202epng.exe', 'imagepng.jpg'],
    ['snow day.JPEG', 'snow day.jpg'],
    ['NUL.exe', 'attachment.jpg'],
    ['../..', 'attachment.jpg'],
  ]) {
    assert.deepEqual(await inspectMedia(blob, name), { ...jpg, name: expected, size: 3 });
  }
});
