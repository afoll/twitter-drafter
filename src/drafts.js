import { analyze, LIMIT } from './count.js';
import { splitPost } from './split.js';

export const STORAGE = 'threadline.library.v1';
const newId = () => crypto.randomUUID();
export const post = (text = '') => ({ id: newId(), text });
export const draft = (title = '', texts = [''], numbered = false) => ({
  id: newId(), title, posts: texts.map(post), numbered, updated: Date.now(),
});

export function duplicate(item) {
  const copy = draft((item.title.trim() || 'Untitled thread') + ' (copy)', [], item.numbered);
  copy.posts = item.posts.map(p => ({ ...p, id: newId() }));
  return copy;
}

function samples() {
  const kyoto = draft('48 hours in Kyoto', [
    'Two days in Kyoto, 41,000 steps, and the best bowl of ramen I’ve ever had. Here’s what I’d do all over again. 🧵',
    'Get to Fushimi Inari before 7am. Walk past the first stretch of red gates and keep climbing. Ten minutes later, you’ll have the trail almost to yourself.',
    'Rent a bike and follow the Kamo River north. I found a few great spots to stop along the way in the city’s official guide at https://kyoto.travel/en/',
  ]);
  const books = draft('Books worth rereading', [
    'Every summer I go back to a few books I’ve already underlined to pieces. These two always have something new to say.',
    'The Summer Book by Tove Jansson. A grandmother and a little girl spend a summer on a tiny island. I love the way they argue.',
    'Invisible Cities by Italo Calvino. Pick a page at random and you’re somewhere entirely different. A great companion for a train ride.',
    'Which book has changed the most for you between readings?',
  ]);
  const project = draft('Weekend project ideas', [
    'A small weekend project for anyone with a camera roll full of screenshots: turn the best twelve into a little printed calendar.',
    'I’m starting with photos of my dog asleep in unlikely places. February is a laundry basket.',
  ]);
  const drafts = [kyoto, books, project].map(item => ({ ...item, updated: null }));
  return { drafts, active: kyoto.id, dark: false };
}

function isDraft(value) {
  return typeof value?.title === 'string' && typeof value.numbered === 'boolean' &&
    Array.isArray(value.posts) && value.posts.length > 0 &&
    value.posts.every(item => typeof item?.text === 'string');
}

export function importDrafts(data) {
  const parsed = JSON.parse(data);
  if (!Array.isArray(parsed?.drafts) || !parsed.drafts.length || !parsed.drafts.every(isDraft)) {
    throw new Error('Invalid backup');
  }
  return parsed.drafts.map(item => draft(item.title, item.posts.map(p => p.text.replace(/\r\n?/g, '\n')), item.numbered));
}

export function load() {
  let data;
  try {
    data = localStorage.getItem(STORAGE);
    if (!data) return samples();
    const value = JSON.parse(data);
    if (Array.isArray(value?.drafts) && value.drafts.every(isDraft) &&
        value.drafts.some(item => item.id === value.active)) return value;
  } catch { /* Private mode or an unreadable library. Keep the original intact. */ }
  return { ...samples(), blocked: true };
}

export function label(item) {
  return item.title.trim() || item.posts.find(p => p.text.trim())?.text.trim().split('\n')[0].slice(0, 75) || 'Untitled thread';
}

export function plural(n, unit) {
  return n + ' ' + unit + (n === 1 ? '' : 's');
}

export function dateLabel(updated, now) {
  if (updated === null) return 'Example';
  const minutes = Math.floor((now - updated) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return new Date(updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Keep the optional number out of the editable text, but use the exact final
// string for the meter, preview, clipboard and plain-text download.
function suffix(i, total) {
  return '\n\n' + (i + 1) + '/' + total;
}

export function measure(text, number, total, media = []) {
  const addition = total && (text.trim() || media.length)
    ? (text.trim() ? suffix(number, total) : suffix(number, total).trim()) : '';
  const output = text + addition;
  const result = analyze(output);
  if (media.length && result.empty && !result.invalid && !result.over) result.valid = true;
  return { ...result, output, addition, media };
}

export function splitWithNumbers(text, total, numbered) {
  if (!numbered) return splitPost(text);
  // Re-evaluate if the new total passes 9, 99, etc. Reserve the widest suffix.
  let digits = String(total).length;
  while (true) {
    const parts = splitPost(text, LIMIT - (3 + digits * 2));
    const next = String(total + parts.length - 1).length;
    if (next <= digits) return parts;
    digits = next;
  }
}

export function download(filename, value, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(value instanceof Blob ? value : new Blob([value], { type: type + ';charset=utf-8' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
