import { render } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  CircleAlert, CircleCheck, Copy, CopyPlus, Download, Ellipsis, Eye, FileDown,
  PanelLeft, Pencil, Plus, Trash2, Upload,
} from 'lucide';
import { download, draft, duplicate, label, load, measure, plural, post, splitWithNumbers, STORAGE } from './drafts.js';
import { makeBackup, readBackup } from './backup.js';
import { cleanupFiles, prepareMedia, readBlob, restoreMedia } from './files.js';
import { checkGroup } from './validate.js';
import { Action, Dialog, Guide, Icon, LinkDialog, MediaDialog, Popover, Preview, Privacy, Tool } from './ui.jsx';
import { Sidebar } from './sidebar.jsx';
import { Post } from './post.jsx';
import './style.css';
import './overlays.css';
import './media.css';

const narrow = matchMedia('(max-width: 820px)');
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
const nameOf = item => item.title.trim() || 'Untitled thread';

function App() {
  const [library, setLibrary] = useState(load);
  const received = useRef();
  const [error, setError] = useState(!!library.blocked);
  const [drawer, setDrawer] = useState(narrow.matches);
  const [hidden, setHidden] = useState(narrow.matches);
  const [modal, openModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(library);
  latest.current = library;
  const timer = useRef(), titleRef = useRef(), fileInput = useRef(), drag = useRef(null);
  const { active, drafts, dark } = library;
  const current = drafts.find(d => d.id === active);
  const { posts, numbered } = current;
  const total = posts.length;
  const seen = new Set();
  const results = posts.map(({ text, media }, i) => {
    const result = measure(text, i, numbered ? total : 0, media);
    const key = JSON.stringify([result.output.trim(), result.media.map(file => file.id)]);
    result.duplicate = !result.empty && seen.has(key);
    seen.add(key);
    return result;
  });
  const words = posts.reduce((n, p) => n + (p.text.match(/\S+/g)?.length || 0), 0);
  const issues = results.filter(r => !r.valid && !r.empty);
  const allEmpty = results.every(r => r.empty);
  const fullText = results.map(r => r.output).join('\n\n');
  const close = () => openModal(null);
  const showGuide = () => openModal({ kind: 'guide' });

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (library.blocked || library === received.current) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(library));
      setError(false);
    } catch { setError(true); }
  }, [library]);

  useEffect(() => {
    // Sweep files left behind if the tab closed before the Undo window ended.
    cleanupFiles();
    function resize() {
      setDrawer(narrow.matches);
      setHidden(narrow.matches);
    }
    narrow.addEventListener('change', resize);
    return () => narrow.removeEventListener('change', resize);
  }, []);

  // Pick up edits from other tabs sharing this library.
  useEffect(() => {
    function sync(e) {
      if (e.key !== STORAGE || !e.newValue || error) return;
      const next = load();
      if (next.blocked) return;
      const selected = next.drafts.find(d => d.id === active);
      if (selected) next.active = active;
      // Don't close a dialog on behalf of a different thread, or write a
      // selection back to storage in a loop between two tabs.
      if (JSON.stringify(selected) !== JSON.stringify(current)) close();
      if (JSON.stringify(next) === JSON.stringify(library)) return;
      setToast(null);
      received.current = next;
      setLibrary(next);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [library, error]);

  function notify(message, undo) {
    clearTimeout(timer.current);
    setToast({ message, undo });
    timer.current = setTimeout(() => setToast(null), undo ? 6500 : 2600);
  }

  function save(patch) {
    setToast(null);
    setLibrary({ ...library, ...patch });
  }

  function edit(changes) {
    const next = { ...current, ...changes, updated: Date.now() };
    save({ drafts: [next, ...drafts.filter(d => d.id !== active)] });
  }

  function focusPost(item, pos) {
    queueMicrotask(() => {
      const field = document.getElementById('post-' + item.id);
      if (!field) return;
      field.focus({ preventScroll: true });
      field.setSelectionRange(pos ?? field.value.length, pos ?? field.value.length);
      field.closest('article').scrollIntoView({ block: 'nearest' });
    });
  }

  function select(id, items = drafts) {
    save({ drafts: items, active: id });
    if (drawer) setHidden(true);
    document.querySelector('main').scrollTop = 0;
  }

  function create(item = draft()) {
    select(item.id, [item, ...drafts]);
    focusPost(item.posts[0]);
  }

  function rename() {
    titleRef.current.focus();
    titleRef.current.select();
  }

  function removeDraft() {
    const left = drafts.filter(d => d.id !== active);
    if (!left.length) left.push(draft());
    select(left[0].id, left);
    close();
    notify('Thread deleted', () => setLibrary(library));
    cleanupFiles();
  }

  function add(at) {
    const next = [...posts], item = post();
    next.splice(at, 0, item);
    edit({ posts: next });
    focusPost(item);
  }

  function remove(index) {
    const next = posts.filter((p, i) => i !== index);
    if (!next.length) next.push(post());
    edit({ posts: next });
    notify(total === 1 ? 'Post cleared' : 'Post removed', () => setLibrary(library));
    if (posts[index].media?.length) cleanupFiles();
  }

  function move(from, to) {
    if (from === to) return;
    const next = [...posts];
    next.splice(to, 0, next.splice(from, 1)[0]);
    edit({ posts: next });
    focusPost(next[to]);
  }

  function split(index, pos) {
    const text = posts[index].text;
    const parts = pos == null ? splitWithNumbers(text, total, numbered)
      : [text.slice(0, pos).trimEnd(), text.slice(pos).trimStart()];
    if (parts.length === 1) return notify('There’s no safe place to split this post.');
    const next = [...posts];
    next.splice(index, 1, { ...posts[index], text: parts[0] }, ...parts.slice(1).map(post));
    edit({ posts: next });
    focusPost(next[index + 1], 0);
    notify('Split into ' + plural(parts.length, 'post'), () => setLibrary(library));
  }

  async function copy(text, whole = false, hasMedia = false) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const field = document.createElement('textarea');
      field.value = text;
      field.style = 'position:fixed;top:0;left:0;opacity:0';
      (document.querySelector('dialog[open]') || document.body).append(field);
      field.select();
      let success;
      try { success = document.execCommand('copy'); } catch { success = false; } finally { field.remove(); }
      if (!success) return notify('Clipboard unavailable. Select the post text to copy it.');
    }
    const warning = whole && results.some(r => !r.valid);
    if (hasMedia) notify('Text copied. Attach the media separately on X.');
    else notify(whole ? (warning ? 'Copied draft with unfinished posts' : 'Thread copied') : 'Post copied');
  }

  const copyAll = () => copy(fullText, true, results.some(result => result.media.length));

  // File validation and IndexedDB writes are asynchronous. Apply the result to
  // the original post even if the user typed, reordered or switched drafts.
  function editMedia(postId, update) {
    const state = latest.current;
    const owner = state.drafts.find(d => d.id === active);
    if (!owner?.posts.some(p => p.id === postId)) return false;
    const next = {
      ...owner, updated: Date.now(),
      posts: owner.posts.map(p => p.id === postId ? { ...p, media: update(p.media || []) } : p),
    };
    setLibrary({ ...state, drafts: [next, ...state.drafts.filter(d => d.id !== active)] });
    setToast(null);
    return true;
  }

  async function attach(item, files) {
    if (busy) return notify('Please wait for the current files to finish saving.');
    if (error) return notify('Enable browser storage before adding files.');
    setBusy(true);
    try {
      const media = await prepareMedia(item.media || [], files);
      if (!editMedia(item.id, existing => {
        const combined = [...existing, ...media];
        checkGroup(combined);
        return combined;
      })) {
        notify('The post was removed before the files could be attached.');
        cleanupFiles();
      }
    } catch (err) {
      cleanupFiles();
      notify(err.message || 'Unable to attach media.');
    }
    finally { setBusy(false); }
  }

  function removeFile(postId, id) {
    editMedia(postId, items => items.filter(file => file.id !== id));
    notify('Attachment removed', () => setLibrary(library));
    cleanupFiles();
  }

  function saveAlt(alt) {
    editMedia(modal.postId, items => items.map(file => file.id === modal.file.id ? { ...file, alt } : file));
    close();
  }

  async function backup() {
    setBusy(true);
    try {
      const { filename, blob } = await makeBackup(drafts, readBlob);
      download(filename, blob);
    } catch (err) { notify(err.message || 'Unable to back up all drafts.'); }
    finally { setBusy(false); }
  }

  async function restore(e) {
    const file = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const { drafts: incoming, files } = await readBackup(file);
      await restoreMedia(incoming, files);
      setLibrary(latest => ({ ...latest, active: incoming[0].id, drafts: [...incoming, ...latest.drafts] }));
      document.querySelector('main').scrollTop = 0;
      notify('Imported ' + plural(incoming.length, 'draft'));
    } catch (err) {
      notify(err instanceof SyntaxError ? 'Choose a valid Threadline backup.' : err.message || 'Unable to import drafts.');
    } finally { setBusy(false); }
  }

  const notice = toast && <div class="toast" role="status">
    {toast.message}
    {toast.undo && <button onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
  </div>;
  const drawerOpen = drawer && !hidden;
  return <>
    <Sidebar {...{ library, select, create, hidden, drawer }} hide={() => setHidden(true)}
      toggleDark={() => save({ dark: !dark })} guide={showGuide}/>
    <div class="workspace" inert={drawerOpen}>
      <header>
        <Tool label={hidden ? 'Show sidebar' : 'Hide sidebar'} icon={PanelLeft} size={20} onClick={() => setHidden(!hidden)}/>
        <span class="rule"/>
        <button class={'saved ' + (error ? 'danger' : '')} onClick={() => openModal({ kind: 'privacy' })}
          title={error ? 'Export a backup to keep your changes.' : 'How Threadline stores your drafts'}>
          <Icon icon={error ? CircleAlert : CircleCheck} size={16} weight={2}/>
          {error ? 'Unsaved' : busy ? 'Working…' : 'Saved locally'}
        </button>
        <div class="spacer"/>
        <button class="btn preview-btn" onClick={() => openModal({ kind: 'preview' })} aria-label="Preview">
          <Icon icon={Eye} size={17}/><span>Preview</span>
        </button>
        <button class="btn solid" disabled={allEmpty} onClick={copyAll}>
          <Icon icon={Copy} size={16}/>Copy thread
        </button>
        <Popover label="Thread options" icon={Ellipsis} size={21}>
          <Action icon={Pencil} onClick={rename}>Rename thread</Action>
          <Action icon={CopyPlus} onClick={() => create(duplicate(current))}>
            Duplicate thread</Action>
          <Action icon={FileDown} onClick={() => download(nameOf(current).replace(/[\\/:*?"<>|]/g, '-') + '.txt', fullText)}>
            Save as text</Action>
          <hr/>
          <Action icon={Download} disabled={busy} onClick={backup}>
            Back up all drafts</Action>
          <Action icon={Upload} disabled={busy} onClick={() => fileInput.current.click()}>Import drafts</Action>
          <hr/>
          <Action icon={Trash2} class="danger" onClick={() => openModal({ kind: 'delete' })}>Delete thread</Action>
        </Popover>
        <input hidden type="file" ref={fileInput} accept=".threadline,.json,application/json,application/octet-stream" onChange={restore}/>
      </header>
      {error && <div role="alert" class="unsaved">Local storage unavailable. Back up all drafts from the thread options menu before leaving.</div>}
      <main>
        <div class="composer">
          <div class="heading">
            <div class="title-line">
              <div class="title-box">
                <span aria-hidden="true">{current.title || 'Untitled thread'}</span>
                <input aria-label="Thread title" ref={titleRef} placeholder="Untitled thread"
                  value={current.title} onInput={e => edit({ title: e.currentTarget.value })}
                  onKeyDown={e => { if (e.key === 'Enter') focusPost(posts[0]); }}/>
              </div>
              <Tool label="Rename thread" icon={Pencil} size={17} onClick={rename}/>
            </div>
            <div class="summary">
              <span>{plural(total, 'post')}</span><i/><span>{plural(words, 'word')}</span>
              {issues.length > 0 && <><i/><button class="danger" onClick={() => focusPost(posts[results.indexOf(issues[0])])}>
                {issues.length} to fix</button></>}
            </div>
            <button type="button" class="number" role="switch" aria-checked={numbered}
              title="Append 1/3, 2/3… and include numbers in character counts"
              onClick={() => edit({ numbered: !numbered })}>Auto-number<span/></button>
          </div>
          <section aria-label="Thread editor" class="thread">
            {posts.map((item, index) => <Post key={item.id}
              {...{ item, index, total, move, copy, notify, openModal, drag, busy, attach, removeFile }}
              result={results[index]} duplicate={results[index].duplicate}
              updateText={text => edit({ posts: posts.map(p => p.id === item.id ? { ...p, text } : p) })}
              add={() => add(index + 1)} remove={() => remove(index)} split={pos => split(index, pos)}/>)}
            <button class="add" onClick={() => add(total)} aria-label="Add post">
              <span class="marker"><Icon icon={Plus} size={18} weight={2.2}/></span>
              Add post <kbd>{shortcut} ↵</kbd>
            </button>
          </section>
        </div>
      </main>
    </div>
    {modal?.kind === 'guide' && <Guide close={close}/>}
    {modal?.kind === 'privacy' && <Privacy close={close}/>}
    {modal?.kind === 'media' && <MediaDialog close={close} file={modal.file} save={saveAlt}/>}
    {modal?.kind === 'link' && <LinkDialog close={close} initial={modal.initial} insert={modal.insert}/>}
    {modal?.kind === 'preview' && <Preview {...{ close, results, copy, copyAll, notice }}/>}
    {modal?.kind === 'delete' && <Dialog title="Delete thread?" close={close}>
      <p>This will remove <strong>{label(current)}</strong> and all its posts from this browser.</p>
      <div class="dialog-actions"><button class="btn" onClick={close}>Cancel</button>
        <button class="btn destructive" onClick={removeDraft}>Delete thread</button></div>
    </Dialog>}
    {modal?.kind !== 'preview' && notice}
  </>;
}

render(<App/>, document.getElementById('app'));
