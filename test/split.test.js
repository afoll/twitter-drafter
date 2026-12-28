import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/count.js';
import { splitPost } from '../src/split.js';

test('a post that fits is returned unchanged', () => {
  for (const text of ['', '   ', '  😀  ', 'a'.repeat(280), 'https://example.com/' + 'x'.repeat(600)]) {
    assert.deepEqual(splitPost(text), [text]);
  }
});

test('prefers filled paragraphs, sentences, then whole words', () => {
  const paragraph = 'p'.repeat(190);
  const sentence = 's'.repeat(195) + '.';
  const words = 'word '.repeat(40).trim();
  assert.deepEqual(splitPost(paragraph + '\r\n\r\n' + words), [paragraph, words]);
  assert.deepEqual(splitPost(sentence + ' ' + words), [sentence, words]);
  assert.deepEqual(splitPost('Hi. ' + words + ' ' + 'z'.repeat(100)), ['Hi. ' + words, 'z'.repeat(100)]);
});

test('uses the reserved budget and preserves grapheme clusters', () => {
  for (const unit of ['👩🏽‍💻', '🇯🇵', '東', 'e\u0301']) {
    const perPost = Math.floor(263 / analyze(unit).length);
    assert.deepEqual(splitPost(unit.repeat(perPost * 2 + 1), 263),
      [unit.repeat(perPost), unit.repeat(perPost), unit]);
  }
});

test('leaves a long word whole if it fits, but fills posts if it cannot', () => {
  assert.deepEqual(splitPost('Note: ' + 'a'.repeat(280)), ['Note:', 'a'.repeat(280)]);
  assert.deepEqual(splitPost('Note: ' + 'a'.repeat(300)), ['Note: ' + 'a'.repeat(274), 'a'.repeat(26)]);
});

test('keeps long links intact wherever they land, including after decomposed text', () => {
  const url = 'https://example.com/' + 'x'.repeat(600);
  for (const n of [246, 247]) {
    const first = 'a'.repeat(n) + 'e\u0301';
    const text = first + ' ' + url + ' ' + 'b'.repeat(300);
    const parts = splitPost(text, 271);
    assert.equal(parts[0], n === 246 ? first + ' ' + url : first);
    assert.ok(parts.every(part => analyze(part).length <= 271));
    assert.ok(parts.some(part => part.includes(url)));
    assert.equal(parts.join('').replaceAll(' ', ''), text.replaceAll(' ', ''));
  }
});

test('makes progress across long whitespace and an indivisible grapheme', () => {
  const giant = 'b' + '\u0301'.repeat(300);
  assert.deepEqual(splitPost(giant + ' '.repeat(1000) + 'end'), [giant, 'end']);
  assert.deepEqual(splitPost(' '.repeat(1000)), ['']);
});
