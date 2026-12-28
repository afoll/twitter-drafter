import { useEffect, useRef, useState } from 'preact/hooks';
import { CircleHelp, FileText, Moon, Plus, Search, Sun, X } from 'lucide';
import plane from './plane.svg';
import { dateLabel, label, plural } from './drafts.js';
import { Icon, Tool } from './ui.jsx';

export function Sidebar({ library, select, create, toggleDark, guide, hide, hidden, drawer }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState(false);
  const [now, setNow] = useState(Date.now);
  const input = useRef();
  const sidebar = useRef();
  const { active, drafts, dark } = library;
  const term = query.toLowerCase().trim();
  const visible = !term ? drafts : drafts.filter(d => d.title.toLowerCase().includes(term) ||
    d.posts.some(p => p.text.toLowerCase().includes(term)));

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (drawer && !hidden) sidebar.current.querySelector('button').focus();
  }, [drawer, hidden]);

  function endSearch() {
    setSearch(false);
    setQuery('');
  }

  return <>
    {drawer && !hidden && <div class="scrim" onClick={hide}/>}
    <aside ref={sidebar} hidden={hidden} aria-label="Thread library" onKeyDown={e => {
      if (e.key === 'Escape') search ? endSearch() : drawer && hide();
    }}>
      <div class="brand">
        <img src={plane} width="34" height="34" alt=""/>Threadline
        {drawer && <Tool icon={X} label="Close sidebar" onClick={hide}/>}
      </div>
      <button class="btn primary new" onClick={() => { endSearch(); create(); }}>
        <Icon icon={Plus} weight={2.15} size={19}/>New thread
      </button>
      <div class="draft-heading">
        {search ? <div class="search">
          <Icon icon={Search} size={16}/>
          <input ref={input} placeholder="Search drafts" aria-label="Search drafts" value={query}
            onInput={e => setQuery(e.currentTarget.value)}/>
          <Tool icon={X} size={16} label="Close search" onClick={endSearch}/>
        </div> : <>
          <h2>Drafts</h2><span class="count">{drafts.length}</span>
          <Tool icon={Search} label="Search drafts" onClick={() => {
            setSearch(true);
            requestAnimationFrame(() => input.current?.focus());
          }}/>
        </>}
      </div>
      <nav aria-label="Drafts">
        {visible.map(item => <button class="draft" aria-current={item.id === active ? 'page' : undefined}
          key={item.id} onClick={() => { select(item.id); endSearch(); }}>
          <Icon icon={FileText} size={18}/>
          <span class="details"><span class="name">{label(item)}</span>
            <span class="meta">{plural(item.posts.length, 'post')}<i/>{dateLabel(item.updated, now)}</span>
          </span>
        </button>)}
        {!visible.length && <p class="no-match">No matching drafts</p>}
      </nav>
      <div class="scenery" aria-hidden="true"/>
      <footer>
        <button onClick={guide}><Icon icon={CircleHelp} size={18}/>Character guide</button>
        <Tool icon={dark ? Sun : Moon} label={dark ? 'Light mode' : 'Dark mode'} onClick={toggleDark}/>
      </footer>
    </aside>
  </>;
}
