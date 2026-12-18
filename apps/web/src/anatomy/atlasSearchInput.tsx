import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { searchStructures } from './motions';
import { Search } from 'lucide-react';
import { displayName, type Surface } from './atlas';
import { findSurfaces, indexSurfaces } from './atlasSearch';

export function AtlasSearchInput({ items, pick, query, setQuery, leave }: {
  leave?:()=>void;
  items: Surface[]; pick: (item: Surface) => void; query: string; setQuery: (text: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const index = useMemo(() => indexSurfaces(items), [items]);
  const matches = useMemo(() => findSurfaces(index, query), [index, query]);
  const links = useMemo(()=>matches.length ? [] : searchStructures(query),[query,matches]);
  const expanded = !links.length && open && !!query.trim();
  const current = matches[active] ? active : 0;

  useEffect(() => {
    if (expanded) list.current?.children[current]?.scrollIntoView?.({ block: 'nearest' });
  }, [current, expanded, matches]);

  function choose(item: Surface, keyboard = false) {
    pick(item);
    setActive(0);
    setOpen(false);
    if (!keyboard) input.current?.blur();
  }

  return <div className="atlas-search">
    <Search size={19} aria-hidden />
    <input type="search" role="combobox" aria-label="전신 구조 검색" placeholder="근육·뼈·부위 검색 (한글, 영어)"
      ref={input} autoComplete="off" value={query} disabled={!items.length}
      aria-expanded={expanded} aria-controls={expanded ? id : undefined} aria-autocomplete="list"
      aria-activedescendant={expanded && matches.length ? id + '-' + current : undefined}
      onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape' && expanded) {
          event.preventDefault();
          setOpen(false);
        }
        if (!matches.length) return;
        if (event.key === 'Enter' && expanded) {
          event.preventDefault();
          choose(matches[current].item, true);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          const n = matches.length;
          setActive(expanded ? (current + (event.key === 'ArrowDown' ? 1 : n - 1)) % n : 0);
        }
      }} />
    {expanded && <div className="atlas-matches" onMouseDown={event => event.preventDefault()}>
      <div role="status">{matches.length ? '전신 검색 결과 ' + matches.length + '개' : '일치하는 구조가 없습니다. 다른 이름이나 부위를 입력하세요.'}</div>
      <ul ref={list} id={id} role="listbox" aria-label="검색한 구조">
        {matches.map(({item, alternative, region}, i) => <li role="option" key={item.id} id={id + '-' + i}
          aria-selected={current === i} onClick={() => choose(item)}>
          <strong>{displayName(item)}{alternative && ' (' + alternative + ')'}</strong>
          <span>{region} · {item.en}</span>
        </li>)}
      </ul>
    </div>}
    {links.length>0 && <section className="atlas-motions">
      <h2>운동에서 보기</h2>
      <div>{links.map(row=><a key={row.id} href={row.href} onClick={leave}>{row.label} · {row.detail}</a>)}</div>
    </section>}
  </div>;
}
