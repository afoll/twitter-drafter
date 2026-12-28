// Inspect bytes as well as the declared type. Only pass local, recognized
// media to the browser's decoder, including when restoring a backup.
const formats = {
  'image/jpeg': { ext: 'jpg', max: 5, matches: h => h.startsWith('\xff\xd8\xff') },
  'image/png': { ext: 'png', max: 5, matches: h => h.startsWith('\x89PNG\r\n\x1a\n') },
  'image/webp': { ext: 'webp', max: 5, matches: h => h.startsWith('RIFF') && h.slice(8, 12) === 'WEBP' },
  'image/gif': { ext: 'gif', max: 15, matches: h => /^GIF8[79]a/.test(h) },
  'video/mp4': { ext: 'mp4', max: 512, matches: h => /^ftyp(isom|iso\d|mp4[12v]|avc1|dash|M4V |MSNV)/.test(h.slice(4)) },
};

export const ACCEPT = Object.keys(formats).join(',');

export function checkGroup(items) {
  if (items.length > 4) throw new Error('Attach up to four files per post.');
  if (items.some(item => !Object.hasOwn(formats, item?.type))) {
    throw new Error('Choose a JPEG, PNG, WebP, GIF or MP4 file.');
  }
  if (items.length > 1 && items.some(item => item.type === 'image/gif')) {
    throw new Error('A GIF needs its own post. Add just one GIF or choose other files.');
  }
}

function fileName(name, extension) {
  const base = String(name || '').normalize('NFKC').split(/[/\\]/).pop()
    .replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[<>:"|?*]/g, '_')
    .trim().replace(/\.[^.]*$/, '').replace(/^[. ]+|[. ]+$/g, '');
  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base);
  const stem = !base || reserved ? 'attachment' : [...base].slice(0, 60).join('');
  return stem + '.' + extension;
}

async function decode(blob) {
  const video = blob.type === 'video/mp4';
  const element = document.createElement(video ? 'video' : 'img');
  const url = URL.createObjectURL(blob);
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('File preview timed out. Try a different file.')), 15000);
      const fail = () => reject(new Error('This browser can’t read the file. Try a different file.'));
      if (video) {
        element.preload = 'metadata';
        element.onerror = fail;
        element.onloadedmetadata = () => {
          const { duration, videoWidth, videoHeight } = element;
          if (videoWidth && videoHeight && Number.isFinite(duration) && duration > 0) resolve(duration);
          else fail();
        };
      }
      element.src = url;
      if (!video) element.decode().then(resolve, fail);
    });
  } finally {
    clearTimeout(timer);
    element.onerror = element.onloadedmetadata = null;
    element.removeAttribute('src');
    if (video) element.load();
    URL.revokeObjectURL(url);
  }
}

export async function inspectMedia(blob, name = blob?.name) {
  checkGroup([blob]);
  const { type, size } = blob;
  const format = formats[type];
  if (size > format.max * 1024 * 1024) {
    throw new Error('Choose a ' + format.ext.toUpperCase() + ' file of ' + format.max + ' MB or less.');
  }
  const header = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  if (!format.matches(String.fromCharCode(...header))) {
    throw new Error('The file doesn’t match its format. Try exporting it again.');
  }
  const duration = await decode(blob);
  const info = { type, size, name: fileName(name, format.ext) };
  if (duration) info.duration = duration;
  return info;
}
