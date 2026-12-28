import { analyze, LIMIT } from './count.js';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// Each interval between offsets is one whole grapheme or a detected link.
function boundaries(text, urls) {
  const offsets = [0];
  let link = 0;
  for (const { index, segment } of graphemes.segment(text)) {
    const end = index + segment.length;
    while (link < urls.length && urls[link].end <= end) link++;
    if (!urls[link] || end <= urls[link].start) offsets.push(end);
  }
  return offsets;
}

export function splitPost(text, budget = LIMIT) {
  const { length, urls } = analyze(text);
  if (length <= budget) return [text];

  const offsets = boundaries(text, urls);
  const last = offsets.length - 1;
  const slice = (a, b) => text.slice(offsets[a], offsets[b]);
  const space = i => i < last && /^\s+$/u.test(slice(i, i + 1));
  const parts = [];
  let start = 0;
  while (start < last) {
    const weight = end => analyze(slice(start, end)).length;
    // Find the furthest fitting boundary. Always keep at least one unit,
    // even in the exceptional case of a single oversized grapheme.
    let end = start + 1, high = Math.min(last, start + budget);
    while (end < high) {
      const mid = Math.ceil((end + high) / 2);
      if (weight(mid) <= budget) end = mid;
      else high = mid - 1;
    }
    if (end === last) {
      parts.push(slice(start, last));
      break;
    }

    // Prefer a natural break when the post is reasonably full.
    let line, sentence, word;
    for (let i = end; i > start; i--) {
      if (space(i) && !space(i - 1)) {
        word ??= i;
        if (/[.!?…]["'”’)]?$/.test(slice(start, i))) sentence ??= i;
        if (/[\r\n]/.test(slice(i, i + 1))) line ??= i;
      }
      if (/[。！？]/.test(text[offsets[i] - 1])) sentence ??= i;
    }
    if (line && weight(line) >= budget * 0.65) end = line;
    else if (sentence && weight(sentence) >= budget * 0.65) end = sentence;
    else if (word) {
      // A long word may fit intact in the next post. If it cannot,
      // avoid leaving a tiny fragment alone before it.
      let next = word, stop = end;
      while (space(next)) next++;
      while (stop < last && stop < next + budget && !space(stop)) stop++;
      if (weight(word) >= budget * 0.4 ||
          ((stop === last || space(stop)) && analyze(slice(next, stop)).length <= budget)) end = word;
    }
    let cut = end;
    while (cut > start && space(cut - 1)) cut--;
    if (cut > start) parts.push(slice(start, cut));
    start = end;
    while (space(start)) start++;
  }
  return parts.length ? parts : [''];
}
