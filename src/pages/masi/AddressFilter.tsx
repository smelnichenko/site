import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fetchMasiAddresses, type MasiAddressSuggestion } from '../../services/api';
import { isSearchDown, SEARCH_DOWN, type AddressChoice } from './address';
import AddressDistance from './AddressDistance';
import { errorMessage } from './format';

/** What masi answered to a text: what it may mean, or why there is no answer. */
interface Answer {
  q: string;
  items: MasiAddressSuggestion[];
  total: number;
  error: string | null;
}

/** How many the list under the field offers at once; its last line brings the next ones. */
const SUGGESTIONS = 10;

/**
 * What a typed text may mean, read a page at a time: `more` adds the next page. Null until masi has answered this very
 * text: what it said to an older one is never shown under a newer one, nor chosen from.
 */
function useSuggestions(q: string) {
  const [asked, setAsked] = useState({ q, page: 0 });
  const [answer, setAnswer] = useState<Answer | null>(null);
  if (asked.q !== q) setAsked({ q, page: 0 });

  useEffect(() => {
    if (!asked.q) return undefined;
    const controller = new AbortController();
    fetchMasiAddresses(asked.q, asked.page, SUGGESTIONS, controller.signal)
      .then((p) =>
        setAnswer((before) => ({
          q: asked.q,
          // the pages before this one stay: none for the first, so another text's lines never do
          items: [...(before?.items.slice(0, asked.page * SUGGESTIONS) ?? []), ...p.content],
          total: p.totalElements,
          error: null,
        })),
      )
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        const error = isSearchDown(e) ? SEARCH_DOWN : errorMessage(e, 'Failed to find the address');
        setAnswer({ q: asked.q, items: [], total: 0, error });
      });
    return () => controller.abort();
  }, [asked]);

  const fresh = answer?.q === q ? answer : null;
  /** The page after the ones held: pressed again before it is there, nothing more is asked, never the page after it. */
  function more() {
    const page = Math.ceil((fresh?.items.length ?? 0) / SUGGESTIONS);
    setAsked((now) => (now.q === q && now.page === page ? now : { q, page }));
  }

  return { answer: fresh, more };
}

/** One line of the list. The keys are the field's (aria-activedescendant): a line takes no focus of its own. */
function Option({
  id,
  active,
  onPick,
  children,
}: Readonly<{ id: string; active: boolean; onPick: () => void; children: ReactNode }>) {
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
    <div // NOSONAR typescript:S6819 a native <option> holds plain text and takes no press of its own under a text field
      id={id}
      role="option"
      aria-selected={active}
      onMouseDown={(e) => e.preventDefault()} // the focus stays in the field: leaving it closes the list
      onClick={onPick}
    >
      {children}
    </div>
  );
}

/** The field: a town, a postcode, a street or an address typed, best with its town after a comma, and what it may mean under it to choose from. */
function AddressField({
  id,
  onChoose,
}: Readonly<{ id?: string; onChoose: (chosen: MasiAddressSuggestion) => void }>) {
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useId();
  const { answer, more } = useSuggestions(typed.trim());
  const items = answer?.items ?? [];
  const hasMore = items.length < (answer?.total ?? 0);
  const last = items.length - (hasMore ? 0 : 1);
  const shown = open && typed.trim() !== '' && answer !== null;

  useEffect(() => {
    if (shown) document.getElementById(`${list}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [shown, list, active]);

  function pick(i: number) {
    if (i < items.length) onChoose(items[i]);
    else if (hasMore) more();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (shown) setActive(Math.min(last, Math.max(0, active + (e.key === 'ArrowDown' ? 1 : -1))));
      setOpen(true);
    } else if (shown && e.key === 'Enter') {
      e.preventDefault(); // the highlighted one, not the form's search
      pick(active);
    } else if (shown && e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="masi-address">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-label="Place"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={list}
        aria-activedescendant={shown && items.length > 0 ? `${list}-${active}` : undefined}
        autoComplete="off"
        placeholder="town, postcode, or street, town"
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <div className="masi-address-list">
          {answer.error && (
            <div className="muted" role="alert">
              {answer.error}
            </div>
          )}
          {!answer.error && items.length === 0 && (
            <output className="muted">No place matches.</output>
          )}
          <div // NOSONAR typescript:S6819 a <datalist> cannot show "town, Germany" beside a name, nor "more…"
            id={list}
            role="listbox"
            aria-label="Places"
          >
            {items.map((s, i) => (
              <Option
                key={`${s.place}|${s.postal}|${s.street}|${s.house}|${s.what}`}
                id={`${list}-${i}`}
                active={i === active}
                onPick={() => pick(i)}
              >
                {s.name}
                {s.formerName && ` (formerly ${s.formerName})`}
                <span className="muted">
                  {' - '}
                  {[s.what, s.where].filter(Boolean).join(', ')}
                </span>
              </Option>
            ))}
            {hasMore && (
              <Option
                id={`${list}-${items.length}`}
                active={active === items.length}
                onPick={() => pick(items.length)}
              >
                more…
              </Option>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The address filter of the jobs, the companies and the people (ops plan 115): a place typed and chosen, then the list
 * in it or within a distance of it; taken off like the lists' other filters. `id`: the field's, for a label of the page.
 */
export default function AddressFilter({
  address,
  id,
}: Readonly<{ address: AddressChoice; id?: string }>) {
  const box = useRef<HTMLDivElement>(null);
  /** The control just used has gone: the focus goes to the one in its place, not to the top of the page. */
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    // the distance, or the field again; the place itself where no distance of it can be asked
    const next =
      box.current?.querySelector<HTMLElement>('select, input') ??
      box.current?.querySelector('button');
    next?.focus();
  }, [address.words]);

  function choose(chosen: MasiAddressSuggestion | null) {
    moved.current = true;
    address.choose(chosen);
  }

  return (
    <div className="masi-address-filter" ref={box}>
      {address.words ? (
        <>
          <button
            type="button"
            className="status-badge"
            aria-label={`remove ${address.words}`}
            onClick={() => choose(null)}
          >
            {address.words} ×
          </button>
          {address.measurable && (
            <AddressDistance key={address.words} km={address.km} onChange={address.setKm} />
          )}
        </>
      ) : (
        <AddressField id={id} onChoose={choose} />
      )}
    </div>
  );
}
