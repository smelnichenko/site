import { useEffect, useId, useState } from 'react';
import {
  fetchMasiAiBudget,
  patchMasiAiBudget,
  type MasiAiBudget,
  type MasiAiBudgetChange,
  type MasiBudget,
} from '../../services/api';
import { errorMessage, formatUsd, noteClass } from './format';

/** The shares the web UI sets, in the order shown, with what each purpose is. */
const SHARES: ReadonlyArray<{ purpose: string; label: string }> = [
  { purpose: 'EXTRACT', label: 'EXTRACT share of the day (collectors reading postings)' },
  { purpose: 'ENRICH', label: 'ENRICH share of the day (contact pictures, company visits)' },
  { purpose: 'SCORE', label: 'SCORE share of the day (the analysis lane)' },
  { purpose: 'MATCH', label: 'MATCH share of the day (the matching lane)' },
];

/** Each field's text as the operator typed it: the value in force, until it is changed. */
type Draft = Record<string, string>;

function draftOf(b: MasiAiBudget): Draft {
  const d: Draft = { daily: String(b.daily.value), monthly: String(b.monthly.value) };
  for (const { purpose } of SHARES) {
    const s = b.shares[purpose];
    if (s) d[purpose] = String(s.value);
  }
  return d;
}

/**
 * What a field holds as a number, or null when it holds none: empty, or what the browser could not read as one
 * (validity.badInput: "1,5" in a locale that writes "1.5"). Null is refused, never sent: a setting is handed back to
 * the deployment's value only by its own button.
 */
function amountOf(text: string, unreadable: boolean | undefined): number | null {
  if (unreadable || text.trim() === '') return null;
  const v = Number(text);
  return Number.isFinite(v) ? v : null;
}

const DAY_LABEL = 'Day (USD, UTC day)';
const MONTH_LABEL = 'Month (USD, UTC month)';

/** The fields in the order shown: each one's key in the change, its words, and its budget in masi's answer. */
const FIELDS: ReadonlyArray<{
  key: string;
  label: string;
  of: (b: MasiAiBudget) => MasiBudget | undefined;
}> = [
  { key: 'daily', label: DAY_LABEL, of: (b) => b.daily },
  { key: 'monthly', label: MONTH_LABEL, of: (b) => b.monthly },
  ...SHARES.map(({ purpose, label }) => ({
    key: purpose,
    label,
    of: (b: MasiAiBudget) => b.shares[purpose],
  })),
];

/** The change that hands one field back to the deployment's value. */
function clearOf(key: string): MasiAiBudgetChange {
  if (key === 'daily') return { daily: null };
  if (key === 'monthly') return { monthly: null };
  return { shares: { [key]: null } };
}

/** Beside a field: what was spent against it, and whose value is in force. */
function beside(b: MasiBudget | undefined, spentWhen: string): string {
  if (!b) return '';
  return `${formatUsd(b.spent)} spent ${spentWhen} · ${b.set ? 'set here' : "the deployment's"}`;
}

/** The closed box's one line, short enough for a phone's: the day and the month in force (what was spent: inside). */
function summaryOf(b: MasiAiBudget | null): string {
  if (!b) return 'Budget';
  return `Budget: day ${formatUsd(b.daily.value)} · month ${formatUsd(b.monthly.value)}`;
}

/**
 * The AI budgets, set here over the deployment's: the day's and the month's USD, and the share of the day each capped
 * purpose may take. A field's own button hands it back to the deployment's value; a field that holds no number is
 * refused, never sent as one cleared. Saved, masi holds them from its next call
 * on every pod; a lane paused on a budget raised here runs at its next tick. Closed, the box is its one line: the list
 * stays on the page's first screen.
 */
export default function AiBudget() {
  const [budget, setBudget] = useState<MasiAiBudget | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  /** The fields the browser could not read as a number (validity.badInput): their text is empty, their input is not. */
  const [unreadable, setUnreadable] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [saving, setSaving] = useState(false);
  const ids = useId();

  useEffect(() => {
    const controller = new AbortController();
    fetchMasiAiBudget(controller.signal)
      .then((b) => {
        setBudget(b);
        setDraft(draftOf(b));
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(e, 'Failed to load the AI budget'));
      });
    return () => controller.abort();
  }, []);

  /** The change the fields make, or what is wrong with them: a field with no number refuses the whole save. */
  function changeOf(b: MasiAiBudget): { change: MasiAiBudgetChange; wrong: string | null } {
    const change: MasiAiBudgetChange = {};
    const shares: Record<string, number | null> = {};
    const wrong: string[] = [];
    for (const { key, label, of } of FIELDS) {
      const v = amountOf(draft[key] ?? '', unreadable[key]);
      if (v === null) {
        wrong.push(`${label}: not a number`);
      } else if (v !== of(b)?.value) {
        if (key === 'daily') change.daily = v;
        else if (key === 'monthly') change.monthly = v;
        else shares[key] = v;
      }
    }
    if (wrong.length > 0) {
      return {
        change: {},
        wrong: `${wrong.join('; ')} - nothing saved (a field goes back to the deployment's value by its own button)`,
      };
    }
    if (Object.keys(shares).length > 0) change.shares = shares;
    return { change, wrong: null };
  }

  async function save() {
    if (!budget || saving) return;
    const { change, wrong } = changeOf(budget);
    if (wrong) {
      setSaid('');
      setError(wrong);
      return;
    }
    if (Object.keys(change).length === 0) {
      setError(null);
      setSaid('Nothing changed');
      return;
    }
    await send(change);
  }

  async function send(change: MasiAiBudgetChange) {
    setSaving(true);
    setError(null);
    setSaid('');
    try {
      const next = await patchMasiAiBudget(change);
      setBudget(next);
      setDraft(draftOf(next));
      setUnreadable({});
      setSaid('Saved');
    } catch (err: unknown) {
      setError(errorMessage(err, 'the budget was not saved'));
    } finally {
      setSaving(false);
    }
  }

  const field = (
    key: string,
    label: string,
    b: MasiBudget | undefined,
    spentWhen: string,
    money: boolean,
  ) => {
    const id = `${ids}-${key}`;
    const note = beside(b, spentWhen);
    return (
      <div className="masi-budget-row" key={key}>
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step={0.01}
          max={money ? undefined : 1}
          value={draft[key] ?? ''}
          disabled={!budget}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(e) => {
            setDraft({ ...draft, [key]: e.target.value });
            setUnreadable({ ...unreadable, [key]: e.target.validity.badInput });
          }}
        />
        {note && (
          <span className="muted" id={`${id}-note`}>
            {note}
          </span>
        )}
        {b?.set && (
          <button
            type="button"
            className="btn-small"
            aria-label={`${label}: use the deployment's value (${b.configured})`}
            disabled={saving}
            onClick={() => void send(clearOf(key))}
          >
            Use the deployment&apos;s value ({b.configured})
          </button>
        )}
      </div>
    );
  };

  return (
    <details className="masi-budget">
      <summary>{summaryOf(budget)}</summary>
      <form
        aria-label="AI budget"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset>
          <legend>Budget</legend>
          {field('daily', DAY_LABEL, budget?.daily, 'today', true)}
          {field('monthly', MONTH_LABEL, budget?.monthly, 'this month', true)}
          {SHARES.map(({ purpose, label }) =>
            field(purpose, label, budget?.shares[purpose], 'today', false),
          )}
          <div className="masi-budget-actions">
            <button type="submit" className="btn-small" disabled={!budget}>
              Save
            </button>
            {error && (
              <span className={noteClass('ERROR')} role="alert">
                {error}
              </span>
            )}
            <output className="muted">{said}</output>
          </div>
          <div className="lane-hint muted">
            A field set here goes back to the deployment&apos;s value by its own button. A lane
            paused on a budget raised here runs at its next tick.
          </div>
        </fieldset>
      </form>
    </details>
  );
}
