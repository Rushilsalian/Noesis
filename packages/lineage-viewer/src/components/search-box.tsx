import { forwardRef, useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Input } from '@noesis/ui/components/input';
import { searchNodes } from '../search';
import { SearchIcon } from './icons';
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
      <SearchIcon className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
      <Input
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
        className="pl-8 pr-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {query === '' ? (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-1.5 hidden h-5 min-w-5 items-center justify-center rounded-sm border bg-muted px-1 font-mono text-caption text-muted-foreground sm:inline-flex"
        >
          /
        </kbd>
      ) : null}
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-popover text-sm text-popover-foreground shadow-lg"
        >
          {results.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-muted-foreground">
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
                  i === active ? 'bg-accent' : '',
                ].join(' ')}
              >
                <span className="font-mono text-small font-medium text-foreground">{r.node.name}</span>
                <span className="ml-2 text-xs text-muted-foreground">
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
