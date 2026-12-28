import { useRef } from 'preact/hooks';
import {
  ArrowDown, ArrowUp, CircleAlert, Copy, Ellipsis, GripVertical,
  Link2, Plus, Scissors, Smile, Trash2,
} from 'lucide';
import { Action, Icon, MarkedText, Meter, Popover, Tool } from './ui.jsx';
import { LIMIT, overflowIndex } from './count.js';

const emojis = ('😀 😊 😂 😅 🥹 😍 🤔 😎 🤩 🥳 🙌 👋 👍 👏 🙏 💪 ' +
  '🧵 👇 👉 👀 ✍️ 🫶 ❤️ 💜 🔥 ✨ 🚀 💡 🎉 🎯 🌱 ⭐ ' +
  '📌 📚 📝 ☕ 🧠 🌎 📷 💻 ✅ ❌ ⚠️ 💯 ➡️ 📣 🔗 🛠️').split(' ');

export function Post({
  item, index, total, result, duplicate, updateText, add, remove, move, split,
  openModal, copy, notify, drag,
}) {
  const editor = useRef();
  const n = index + 1;
  const { text } = item;
  const { over, invalid, urls, empty } = result;
  const overflow = over ? overflowIndex(text, urls, LIMIT - result.addition.length) : text.length;
  const problem = invalid || over > 0;
  const warning = invalid ? 'Contains a character X won’t accept' :
    over ? over + ' over the limit' : duplicate ? 'Duplicate post' : '';
  const splitLabel = over ? 'Split into posts' : 'Split at cursor';

  function insert(value, link = false) {
    const field = editor.current;
    const before = text.slice(0, field.selectionStart);
    const after = text.slice(field.selectionEnd);
    if (link) {
      if (/\S$/.test(before)) value = ' ' + value;
      if (/^[^\s.,;!?)\]]/.test(after)) value += ' ';
    }
    updateText(before + value + after);
    const pos = before.length + value.length;
    queueMicrotask(() => {
      field.focus();
      field.setSelectionRange(pos, pos);
    });
  }

  function insertLink() {
    const { selectionStart, selectionEnd } = editor.current;
    const initial = text.slice(selectionStart, selectionEnd);
    openModal({ kind: 'link', initial, insert: value => insert(value, true) });
  }

  function splitHere() {
    if (over) return split();
    const pos = editor.current.selectionStart;
    if (!text.slice(0, pos).trim() || !text.slice(pos).trim()) {
      editor.current.focus();
      notify('Place the cursor between two parts of your post.');
    } else if (urls.some(u => u.start < pos && pos < u.end)) {
      notify('Place the cursor outside the link to keep it intact.');
    } else {
      split(pos);
    }
  }

  return <article class={'row ' + (problem ? 'problem' : '')} aria-label={'Post ' + n}>
    <div class="marker" title={total > 1 ? 'Drag to reorder' : undefined} draggable={total > 1}
      onDragStart={e => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(n));
        drag.current = index;
      }}
      onDragEnd={() => { drag.current = null; }}>
      <span>{n}</span><Icon icon={GripVertical} size={17}/>
    </div>
    <div class="card"
      onDragOver={e => {
        if (drag.current == null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (drag.current !== index) e.currentTarget.classList.add('drop');
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('drop');
      }}
      onDrop={e => {
        if (drag.current == null) return;
        e.preventDefault();
        e.currentTarget.classList.remove('drop');
        move(drag.current, index);
        drag.current = null;
      }}
      onClick={e => { if (e.target === e.currentTarget) editor.current.focus(); }}>
      <div class="writing">
        <div class="mirror" aria-hidden="true" dir="auto">
          <MarkedText text={text} urls={urls} overflow={overflow}/>{'\u200b'}
        </div>
        <textarea ref={editor} rows="2" dir="auto" spellcheck="true"
          onScroll={e => { e.currentTarget.previousElementSibling.scrollTop = e.currentTarget.scrollTop; }}
          aria-label={'Post ' + n} id={'post-' + item.id} aria-describedby={'count-' + item.id}
          aria-invalid={problem ? 'true' : undefined}
          placeholder={index === 0 ? 'What’s on your mind?' : 'Continue your thread…'}
          value={text}
          onInput={e => updateText(e.currentTarget.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) {
              e.preventDefault();
              add();
            }
          }}/>
      </div>
      {result.addition && <div class="numbering">{result.addition.trim()}</div>}
      {warning && <div class={'issue ' + (problem ? 'danger' : '')}>
        <Icon icon={CircleAlert} size={15}/>{warning}
        {over > 0 && !empty && <button onClick={splitHere}>Split into posts</button>}
      </div>}
      <div class="post-bar">
        <Popover icon={Smile} label="Insert emoji" size={19} className="emojis">
          {emojis.map(emoji => <button key={emoji} onClick={() => insert(emoji)}>{emoji}</button>)}
        </Popover>
        <Tool icon={Link2} label="Insert link" size={20} onClick={insertLink}/>
        <Tool icon={Scissors} label={splitLabel} disabled={empty} onClick={splitHere}/>
        <div class="spacer"/>
        <span class="sr" aria-live="polite" id={'count-' + item.id}>{result.length} of 280. {warning}</span>
        <Meter result={result} onGuide={() => openModal({ kind: 'guide' })}/>
        <span class="rule"/>
        <Tool icon={Copy} size={17} label={'Copy post ' + n} disabled={empty}
          onClick={() => copy(result.output)}/>
        <Popover icon={Ellipsis} label={'Post ' + n + ' options'} size={20}>
          <Action icon={Plus} onClick={add}>Insert post below</Action>
          <Action icon={ArrowUp} disabled={index === 0} onClick={() => move(index, index - 1)}>Move up</Action>
          <Action icon={ArrowDown} disabled={n === total} onClick={() => move(index, index + 1)}>Move down</Action>
          <hr/>
          <Action icon={Trash2} class="danger" onClick={remove}>{total === 1 ? 'Clear post' : 'Remove post'}</Action>
        </Popover>
      </div>
    </div>
  </article>;
}
