import test from 'node:test';
import assert from 'node:assert/strict';
import { draft, importDrafts, measure, splitWithNumbers } from '../src/drafts.js';
import { overflowIndex } from '../src/count.js';

test('numbering consumes real space in the clipboard text, with no change to blank posts', () => {
  const original = 'a'.repeat(252) + ' https://x.com';
  assert.equal(measure(original, 1, 0).length, 276);
  const numbered = measure(original, 1, 3);
  assert.equal(numbered.length, 281);
  assert.equal(numbered.over, 1);
  assert.equal(numbered.output, original + '\n\n2/3');
  assert.equal(measure('  ', 0, 2).output, '  ');
});

test('crossing a digit boundary during a split reserves room for the final numbers', () => {
  const parts = splitWithNumbers('🍂'.repeat(280), 9, true);
  assert.equal(parts.length, 3);
  assert.equal(parts.join(''), '🍂'.repeat(280));
  for (const [i, part] of parts.entries()) assert.equal(measure(part, 8 + i, 11).valid, true);
});

test('overflow highlighting starts at the whole offending link, emoji or accented letter', () => {
  for (const [prefix, tail] of [
    ['a'.repeat(257) + ' ', 'https://x.com'],
    ['a'.repeat(279), '👨‍👨‍👦‍👦'],
    ['https://example.com ' + 'a'.repeat(256), 'e\u0301'],
  ]) {
    const text = prefix + tail;
    assert.equal(overflowIndex(text, measure(text).urls), prefix.length);
  }
});

test('backup import gives each draft and post fresh IDs and preserves text and settings', () => {
  const original = draft('Glacier', ['🇮🇸', '<test> & \nhttps://example.com'], true);
  const [copy] = importDrafts(JSON.stringify({ drafts: [original] }));
  assert.notEqual(copy.id, original.id);
  assert.notEqual(copy.posts[0].id, original.posts[0].id);
  assert.deepEqual(copy.posts.map(p => p.text), original.posts.map(p => p.text));
  assert.equal(copy.title, original.title);
  assert.equal(copy.numbered, true);
  for (const malformed of [{}, {drafts: []}, {drafts: [original, {posts: []}]}]) {
    assert.throws(() => importDrafts(JSON.stringify(malformed)));
  }
});
