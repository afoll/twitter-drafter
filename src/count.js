import emojiRegex from 'emoji-regex';
import configs from 'twitter-text/dist/configs.js';
import extractUrlsWithIndices from 'twitter-text/dist/extractUrlsWithIndices.js';
import hasInvalidCharacters from 'twitter-text/dist/hasInvalidCharacters.js';
import getCharacterWeight from 'twitter-text/dist/lib/getCharacterWeight.js';

const rules = configs.defaults;
export const LIMIT = rules.maxWeightedTweetLength;
const emojiPattern = emojiRegex();
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// Use current emoji sequences in place of twitter-text's Unicode 11 matcher.
// Single text symbols such as © retain their ordinary character weight.
function textLength(text) {
  let weight = 0;
  const remaining = text.replace(emojiPattern, emoji => {
    if (emoji.length === 1) return emoji;
    weight += rules.defaultWeight;
    return '';
  });
  for (const char of remaining) weight += getCharacterWeight(char, rules);
  return weight / rules.scale;
}

// Start the overflow highlight on a whole link or visible character. Only
// examine a limited prefix, even when someone pastes a complete article.
export function overflowIndex(text, urls, budget = LIMIT) {
  let link = 0;
  for (const { index, segment } of graphemes.segment(text)) {
    const url = urls[link];
    if (url && index >= url.start) {
      if (index === url.start) budget -= rules.transformedURLLength;
      if (index + segment.length >= url.end) link++;
    } else {
      budget -= textLength(segment.normalize());
    }
    if (budget < 0) return index;
  }
  return text.length;
}

// URL offsets refer to NFC text. Walk forward through both forms using their
// shared decomposition to map successive boundaries back to the editor.
function originalOffsets(text, nfc) {
  if (text === nfc) return index => index;
  let source = 0, previous = 0, pending = 0;
  return index => {
    pending += nfc.slice(previous, index).normalize('NFD').length;
    previous = index;
    while (pending > 0) {
      const char = String.fromCodePoint(text.codePointAt(source));
      source += char.length;
      pending -= char.normalize('NFD').length;
    }
    return source;
  };
}

export function analyze(text) {
  const nfc = text.normalize('NFC');
  const original = originalOffsets(text, nfc);
  let length = 0, cursor = 0;
  const urls = extractUrlsWithIndices(nfc).map(({ indices: [from, to] }) => {
    length += textLength(nfc.slice(cursor, from)) + rules.transformedURLLength;
    cursor = to;
    const start = original(from), end = original(to);
    return { start, end, url: text.slice(start, end) };
  });
  length += textLength(nfc.slice(cursor));

  const empty = !text.trim();
  const invalid = hasInvalidCharacters(text) || /[\uD800-\uDFFF]/u.test(text);
  const over = Math.max(0, length - LIMIT);
  return { length, valid: !empty && !invalid && !over, empty, invalid, urls, over };
}
