import { useEffect, useState } from 'react';
import {
  fetchMasiMarketCountries,
  switchMasiMarketCountry,
  type MasiMarketCountry,
} from '../../services/api';
import MasiNav from '../../components/MasiNav';
import { errorMessage, formatDate, noteClass } from './format';

/** Estonia, which masi never turns off. */
const FLOOR = 'EE';

function stateOf(c: MasiMarketCountry): string {
  if (c.on || c.everOn) {
    const word = c.on ? 'on' : 'off';
    return c.changedAt ? `${word} since ${formatDate(c.changedAt)}` : word;
  }
  return c.ready ? 'never on' : 'not ready: its places are not in masi yet';
}

/** What turning a country on or off does, said before it is confirmed. */
function consequence(c: MasiMarketCountry): string {
  return c.on
    ? `Turn ${c.name} off? masi stops collecting its jobs and hides them from everyone. Nothing is deleted: turned on again, they are back.`
    : `Turn ${c.name} on? masi asks the boards for its jobs from the next run on, and users can pick it. Its own sources stay off until you switch them on, on the Sources page.`;
}

/** What takes the focus the moment it is drawn: a country's question, and its button once that is answered. */
const focused = (el: HTMLElement | null) => el?.focus();

/**
 * The countries masi collects jobs for, for admins: every EU country, on or off, the ones on first. A change is confirmed
 * in the country's own row, which says what it does.
 */
export default function MasiAdmin() {
  const [countries, setCountries] = useState<MasiMarketCountry[] | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  /** The country last asked about: its button takes the focus back once its question is answered. */
  const [last, setLast] = useState<string | null>(null);
  /** The list not read, or why the country asked about was not switched, said in its row. */
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchMasiMarketCountries(controller.signal)
      .then(setCountries)
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(e, 'Failed to load the countries'));
      });
    return () => controller.abort();
  }, []);

  async function flip(c: MasiMarketCountry) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await switchMasiMarketCountry(c.code, !c.on);
      setCountries((all) => all?.map((o) => (o.code === next.code ? next : o)) ?? null);
      setSaid(`${next.name} is ${next.on ? 'on' : 'off'}`);
      setAsked((a) => (a === c.code ? null : a)); // not another country's question, asked meanwhile
    } catch (e: unknown) {
      setError(errorMessage(e, `${c.name} was not switched`));
    } finally {
      setBusy(false);
    }
  }

  const rows = [...(countries ?? [])].sort(
    (a, b) =>
      Number(b.on) - Number(a.on) ||
      Number(b.everOn) - Number(a.everOn) ||
      a.name.localeCompare(b.name),
  );
  return (
    <div>
      <MasiNav />
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Countries masi collects jobs for</h2>
        </div>
        {error && !countries && (
          <p className={noteClass('ERROR')} role="alert">
            {error}
          </p>
        )}
        {countries && (
          <ul className="masi-countries">
            {rows.map((c) => (
              <li key={c.code} aria-label={c.name}>
                <div>
                  <span>{c.name}</span>
                  <span className="muted">{stateOf(c)}</span>
                </div>
                {c.code !== FLOOR && (c.on || c.ready) && (
                  <Switch
                    country={c}
                    asked={asked === c.code}
                    last={last === c.code}
                    busy={busy}
                    error={error}
                    onAsk={() => {
                      setAsked(c.code);
                      setLast(c.code);
                      setError(null);
                      setSaid('');
                    }}
                    onCancel={() => {
                      if (!busy) setAsked(null);
                    }}
                    onConfirm={() => void flip(c)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <output className="sr-only">{said}</output>
      </div>
    </div>
  );
}

interface SwitchProps {
  country: MasiMarketCountry;
  asked: boolean;
  last: boolean;
  busy: boolean;
  error: string | null;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * A country's button; once pressed, what it does and the two buttons that confirm it or leave it. While masi is asked they
 * are aria-disabled, never disabled: a disabled button drops the keyboard's focus.
 */
function Switch({
  country,
  asked,
  last,
  busy,
  error,
  onAsk,
  onCancel,
  onConfirm,
}: Readonly<SwitchProps>) {
  const act = country.on ? 'Turn off' : 'Turn on';
  if (!asked) {
    return (
      <button
        type="button"
        className="btn-small"
        ref={last ? focused : undefined}
        aria-label={`${act} ${country.name}`}
        onClick={onAsk}
      >
        {act}
      </button>
    );
  }
  return (
    <div className="masi-country-asked">
      <p ref={focused} tabIndex={-1}>
        {consequence(country)}
      </p>
      {error && (
        <p className={noteClass('ERROR')} role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className={`btn-small ${country.on ? 'btn-danger' : 'btn-primary'}`}
        aria-disabled={busy}
        onClick={onConfirm}
      >
        {act} {country.name}
      </button>
      <button type="button" className="btn-small" aria-disabled={busy} onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
