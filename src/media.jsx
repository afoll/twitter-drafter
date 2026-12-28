import { useEffect, useState } from 'preact/hooks';
import { readBlob } from './files.js';

export function Media({ item, controls = false }) {
  const [src, setSrc] = useState();
  useEffect(() => {
    let live = true, url;
    readBlob(item.id).then(blob => {
      if (!live) return;
      if (!blob || blob.type !== item.type || blob.size !== item.size) throw new Error('Missing media');
      url = URL.createObjectURL(blob);
      setSrc(url);
    }).catch(() => { if (live) setSrc(null); });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.id]);
  if (!src) return <span class="media-status">{src === null ? 'File unavailable' : 'Loading…'}</span>;
  return item.type === 'video/mp4'
    ? <video src={src} aria-label={item.name} controls={controls} playsInline preload="metadata"
        onError={() => setSrc(null)}/>
    : <img src={src} alt={item.alt || item.name} draggable={false} loading="lazy" onError={() => setSrc(null)}/>;
}

export function Gallery({ items }) {
  if (!items?.length) return null;
  return <div class={'gallery gallery-' + items.length}>
    {items.map(item => <Media key={item.id} item={item} controls/>)}
  </div>;
}
