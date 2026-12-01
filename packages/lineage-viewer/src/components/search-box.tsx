import { forwardRef, useId, useMemo, useState, type KeyboardEvent } from 'react';
import { searchNodes } from '../search';
import type { GraphIndex } from '../model';

interface SearchBoxProps {
  index: GraphIndex;
  /** Only these node ids are searchable (those passing the filters). */
  allowed: ReadonlySet<string>;
  onSelect(nodeId: string): void;
}

export const SearchBox = forwardRef<HTMLInputElement, SearchBoxProps>(function SearchBox(
  { index, allowed, onSelect },
  ref,
) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(
    () => searchNodes(index, query, { limit: 20, allowed }),
    [index, query, allowed],
  );
  const showList = open && query.trim() !== '';

  function choose(id: string): void {
    onSelect(id);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (event.key === 'Enter') {
      const hit = results[active];
      if (hit) {
        event.preventDefault();
        choose(hit.id);
      }
    } else if (event.key === 'Escape') {
      if (open || query !== '') {
        event.stopPropagation();
        setOpen(false);
        if (!open) setQuery('');
      }
    }
  }

  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search objects
      </label>
      <input
        id={`${listId}-input`}
        ref={ref}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        placeholder="Search objects ( / )"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      />
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-slate-300 bg-white text-sm shadow-lg dark:border-slate-600 dark:bg-slate-900"
        >
          {results.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-slate-500 dark:text-slate-400">
              No matching objects
            </li>
          ) : (
            results.map((r, i) => (
              <li
                key={r.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown (not click) so the input keeps focus until the choice is made
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(r.id);
                }}
                onMouseEnter={() => setActive(i)}
                className={[
                  'cursor-pointer px-3 py-1.5',
                  i === active ? 'bg-indigo-50 dark:bg-indigo-950' : '',
                ].join(' ')}
              >
                <span className="font-medium text-slate-900 dark:text-slate-100">{r.node.name}</span>
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                  {r.node.schema} · {r.node.type}
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
});
