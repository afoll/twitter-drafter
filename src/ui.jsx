import { createElement } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Copy, Download, ExternalLink, X } from 'lucide';
import { analyze, LIMIT } from './count.js';
import { download } from './drafts.js';
import { readBlob } from './files.js';
import { Gallery, Media } from './media.jsx';

export function Icon({ icon, size = 18, weight = 1.8, className }) {
  return <svg class={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width={weight} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {icon.map(([type, attrs]) => createElement(type, attrs))}
  </svg>;
}

export function Tool({ icon, size, label, className = '', ...props }) {
  return <button type="button" class={'tool ' + className} aria-label={label} title={label} {...props}>
    <Icon icon={icon} size={size}/>
  </button>;
}

export function Action({ icon, children, ...props }) {
  return <button type="button" {...props}><Icon icon={icon} size={16}/>{children}</button>;
}

// Use viewport coordinates so even the last post's actions stay on-screen.
export function Popover({ label, icon, size, children, className = '', disabled }) {
  const [open, setOpen] = useState(false);
  const host = useRef();
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = host.current;
    const panel = anchor.lastElementChild;
    const r = anchor.firstElementChild.getBoundingClientRect();
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const x = r.left > innerWidth / 2 ? r.right - w : r.left;
    const y = r.bottom + h + 12 > innerHeight && r.top > h + 10 ? r.top - h - 6 : r.bottom + 6;
    panel.style.left = Math.max(10, Math.min(x, innerWidth - w - 10)) + 'px';
    panel.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
    function outside(e) {
      if (!anchor.contains(e.target)) setOpen(false);
    }
    function close() { setOpen(false); }
    function key(e) {
      if (e.key === 'Escape') {
        close();
        anchor.firstElementChild.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', close);
    document.addEventListener('scroll', outside, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', close);
      document.removeEventListener('scroll', outside, true);
    };
  }, [open]);
  return <div ref={host} class="popover-host">
    <Tool label={label} disabled={disabled} size={size} icon={icon} aria-expanded={open} onClick={() => setOpen(!open)}/>
    {open && <div class={'popover ' + className} role="group" aria-label={label}
      onClick={e => { if (e.target.closest('button')) setOpen(false); }}>{children}</div>}
  </div>;
}

export function Dialog({ title, close, children, wide }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('input')?.focus();
    return () => dialog.close();
  }, []);
  return <dialog class={wide ? 'wide' : ''} ref={ref} aria-label={title}
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === ref.current) close(); }}>
    <div class="dialog-inner">
      <div class="dialog-head"><h2>{title}</h2><Tool icon={X} label="Close" onClick={close}/></div>
      {children}
    </div>
  </dialog>;
}

export function MarkedText({ text, urls, overflow = text.length }) {
  const nodes = [];
  let start = 0;
  function plain(end) {
    const split = Math.max(start, Math.min(overflow, end));
    nodes.push(text.slice(start, split));
    if (split < end) nodes.push(<mark>{text.slice(split, end)}</mark>);
  }
  for (const link of urls) {
    plain(link.start);
    nodes.push(link.start >= overflow ? <mark class="url">{link.url}</mark> : <span class="url">{link.url}</span>);
    start = link.end;
  }
  plain(text.length);
  return nodes;
}

export function Meter({ result, onGuide }) {
  const { length, over, invalid, urls } = result;
  const description = (over ? over + ' over the limit' : (LIMIT - length) + ' remaining')
    + (urls.length ? ' · ' + urls.length + ' × 23 for links' : '') + ' · Character guide';
  return <button type="button" class={'meter ' + (over || invalid ? 'danger' : length >= 260 ? 'warn' : '')}
    title={description} aria-label={description} onClick={onGuide}>
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" stroke="var(--ring)"/>
      <circle cx="10" cy="10" r="8.5" stroke="currentColor" stroke-linecap="round"
        pathLength="280" stroke-dasharray={Math.min(length, LIMIT) + ' 280'} transform="rotate(-90 10 10)"/>
    </svg>
    <span><b>{length}</b> / {LIMIT}</span>
  </button>;
}

export function Guide({ close }) {
  return <Dialog title="How X counts characters" close={close}>
    <p>Each post on a standard X account has a limit of <strong>280 weighted characters</strong>.</p>
    <dl class="guide">
      <dt>0</dt><dd>Photos, GIFs and videos attached to a post. Alt text is separate too.</dd>
      <dt>23</dt><dd>Each recognized link, even a short one. Look for purple text in the editor.</dd>
      <dt>2</dt><dd>A whole emoji, including skin tones and family sequences. Most Chinese, Japanese and Korean characters also count as two.</dd>
      <dt>1</dt><dd>Most Latin letters, punctuation, spaces and line breaks. Accents are normalized before counting.</dd>
    </dl>
    <p>Typed @mentions, hashtags and optional post numbers count toward the limit. Your draft title stays private.</p>
    <p>X makes the final call on link detection, safety and whether a post is accepted.</p>
    <a class="guide-link" href="https://docs.x.com/fundamentals/counting-characters" target="_blank" rel="noopener noreferrer">
      View X’s counting rules <Icon icon={ExternalLink} size={15}/></a>
  </Dialog>;
}

export function Privacy({ close }) {
  return <Dialog title="Where your drafts are saved" close={close}>
    <p>Threadline saves text and media in this browser profile on this device. The app doesn’t upload drafts to GitHub, X or a shared database.</p>
    <p>The three starter threads are examples everyone gets. Other visitors can’t browse your drafts.</p>
    <p>Anyone using this browser profile can open your library. Drafts and backups have no password or encryption from Threadline.</p>
    {location.protocol === 'https:' && <p>Other pages running on <strong>{location.host}</strong> in this profile share the same browser storage.</p>}
    <p>Clearing site data can erase your drafts. Use <strong>Thread options (⋯) → Back up all drafts</strong> to keep a private copy, including attachments.</p>
  </Dialog>;
}

export function MediaDialog({ close, file, save }) {
  const [alt, setAlt] = useState(file.alt);
  const [message, setMessage] = useState('');
  const video = file.type === 'video/mp4';
  const length = [...alt].length;
  async function saveFile() {
    try {
      const blob = await readBlob(file.id);
      if (!blob) throw new Error();
      download(file.name, blob);
    } catch { setMessage('This attachment is unavailable. Try restoring a backup.'); }
  }
  async function copyAlt() {
    try {
      await navigator.clipboard.writeText(alt);
      setMessage('Alt text copied');
    } catch { setMessage('Select the description and copy it manually.'); }
  }
  return <Dialog title={video ? 'Video' : 'Image details'} close={close} wide>
    <div class="media-full"><Media item={file} controls/></div>
    <div class="file-info">
      <span title={file.name}>{file.name}</span>
      {file.size < 1024 * 1024 ? Math.ceil(file.size / 1024) + ' KB' : (file.size / 1024 / 1024).toFixed(1) + ' MB'}
    </div>
    {!video && <>
      <div class="alt-heading">
        <label for="image-description">Alt text</label>
        <Tool icon={Copy} size={15} label="Copy alt text" onClick={copyAlt} disabled={!alt.trim()}/>
        <span class={length > 1000 ? 'danger' : ''}>{length} / 1,000</span>
      </div>
      <textarea rows="3" class="description" id="image-description" placeholder="Describe what’s in the image…"
        value={alt} onInput={e => { setAlt(e.currentTarget.value); setMessage(''); }}/>
    </>}
    {message && <p role="status">{message}</p>}
    <div class="dialog-actions">
      <button class="btn" onClick={saveFile}><Icon icon={Download} size={16}/>Download original</button>
      <button class="btn primary" disabled={length > 1000} onClick={() => video ? close() : save(alt)}>{video ? 'Done' : 'Save'}</button>
    </div>
  </Dialog>;
}

export function LinkDialog({ close, initial, insert }) {
  const [value, setValue] = useState(initial);
  const text = value.trim();
  const valid = text && analyze(text).urls.some(link => link.url === text);
  return <Dialog title="Insert link" close={close}>
    <form onSubmit={e => { e.preventDefault(); if (valid) { close(); insert(text); } }}>
      <input type="text" inputMode="url" autoComplete="off" placeholder="https://example.com"
        aria-label="Link address" value={value} onInput={e => setValue(e.currentTarget.value)}/>
      <p class={text && !valid ? 'danger' : ''}>
        {text && !valid ? 'Enter one complete link recognized by X’s parser.' : 'A recognized link counts as 23 characters.'}
      </p>
      <div class="dialog-actions"><button type="button" class="btn" onClick={close}>Cancel</button>
        <button type="submit" class="btn primary" disabled={!valid}>Insert link</button></div>
    </form>
  </Dialog>;
}

export function Preview({ close, results, copy, copyAll, notice }) {
  return <Dialog title="Thread preview" close={close} wide>
    <div class="preview">
      {results.map((result, i) => <div class="preview-row" key={i}>
        <div class="avatar">Y</div>
        <div class="preview-body">
          <strong>You</strong> <span class="handle">@you</span>
          {(!result.empty || !result.media.length) &&
            <div class="preview-text" dir="auto">{result.empty ? <i>Empty post</i>
              : <MarkedText text={result.output} urls={result.urls}/>}</div>}
          <Gallery items={result.media}/>
          {!result.valid && <small class="danger">{result.invalid ? 'Invalid character' :
            result.empty ? 'Add some text' : result.over + ' over the limit'}</small>}
        </div>
        <Tool icon={Copy} size={17} label={'Copy post ' + (i + 1)}
          disabled={result.empty} onClick={() => copy(result.output, false, !!result.media.length)}/>
      </div>)}
    </div>
    {results.some(r => r.media.length) && <p>Copying includes text only. Attach your files and add alt text separately on X.</p>}
    <div class="dialog-actions"><button class="btn" onClick={close}>Back to editor</button>
      <button class="btn solid" disabled={results.every(r => r.empty)} onClick={copyAll}>
        <Icon icon={Copy} size={16}/>Copy thread</button></div>
    {notice}
  </Dialog>;
}
