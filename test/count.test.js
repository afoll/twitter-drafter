import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, LIMIT } from '../src/count.js';

test('standard account limit is inclusive and overflow is measured without truncating', () => {
  assert.equal(LIMIT, 280);
  for (const text of ['a'.repeat(280), '漢'.repeat(140), 'a'.repeat(256) + ' https://x.com']) {
    assert.equal(analyze(text).length, 280);
    assert.equal(analyze(text).valid, true);
    const extra = analyze(text + ' 🎉');
    assert.equal(extra.length, 283);
    assert.equal(extra.over, 3);
    assert.equal(extra.valid, false);
    assert.equal(extra.invalid, false);
  }
});

test('short, long and bare links count as 23 and surrounding punctuation counts separately', () => {
  const long = 'https://example.com/' + 'a'.repeat(315) + '?q=a%20b#anchor';
  assert.equal(analyze(long).length, 23);
  assert.equal(analyze('http://x.com ' + long).length, 47);
  assert.equal(analyze('example.com.').length, 24);
  assert.equal(analyze('(example.com)').length, 25);
  assert.equal(analyze('test@example.com').length, 16);
  assert.equal(analyze('https://x.com/😊').length, 25);
});

test('URL offsets point to the original UTF-16 text even when NFC changes lengths', () => {
  const text = '😀 cafe\u0301.com cafe\u0301 https://example.com/long';
  const result = analyze(text);
  assert.equal(result.length, 55);
  assert.deepEqual(result.urls, [
    { start: 3, end: 12, url: 'cafe\u0301.com' },
    { start: 19, end: 43, url: 'https://example.com/long' },
  ]);
});

test('emoji sequences count as two, including new combinations and skin tones', () => {
  for (const emoji of ['👨‍👩‍👧‍👦', '🙋🏽', '🧑‍🔧', '🫱🏻‍🫲🏿', '🇺🇳', '1️⃣', '❤️‍🔥']) {
    assert.equal(analyze(emoji).length, 2, emoji);
  }
  assert.equal(analyze('©®©️®️').length, 6);
});

test('manual mentions, hashtags, line breaks and normalized accents are ordinary text', () => {
  assert.equal(analyze('@alice\n#test ').length, 13);
  assert.equal(analyze('cafe\u0301').length, 4);
  assert.equal(analyze('東京 Seoul').length, 10);
});

test('empty, invalid and over-limit states are independent', () => {
  assert.deepEqual(analyze(''), {
    length: 0, valid: false, empty: true, invalid: false, urls: [], over: 0,
  });
  assert.equal(analyze(' \n ').valid, false);
  for (const char of ['\uFFFE', '\uFEFF', '\uFFFF', '\uD800']) {
    assert.equal(analyze('a' + char).valid, false);
    const result = analyze('a'.repeat(281) + char);
    assert.equal(result.invalid, true);
    assert.ok(result.over > 0);
  }
});
