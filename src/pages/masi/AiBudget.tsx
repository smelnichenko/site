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

/** A field's change: its new value, null when emptied (the deployment's again), undefined when left as it was. */
function changed(text: string, was: MasiBudget | undefined): number | null | undefined {
  if (text.trim() === '') return was?.set ? null : undefined;
  const v = Number(text);
  return v === was?.value ? undefined : v;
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
 * purpose may take. A field emptied hands it back to the deployment's value. Saved, masi holds them from its next call
 * on every pod; a lane paused on a budget raised here runs at its next tick. Closed, the box is its one line: the list
 * stays on the page's first screen.
 */
export default function AiBudget() {
  const [budget, setBudget] = useState<MasiAiBudget | null>(null);
  const [draft, setDraft] = useState<Draft>({});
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

  async function save() {
    if (!budget || saving) return;
    const change: MasiAiBudgetChange = {};
    const daily = changed(draft.daily ?? '', budget.daily);
    const monthly = changed(draft.monthly ?? '', budget.monthly);
    if (daily !== undefined) change.daily = daily;
    if (monthly !== undefined) change.monthly = monthly;
    const shares: Record<string, number | null> = {};
    for (const { purpose } of SHARES) {
      const v = changed(draft[purpose] ?? '', budget.shares[purpose]);
      if (v !== undefined) shares[purpose] = v;
    }
    if (Object.keys(shares).length > 0) change.shares = shares;
    if (Object.keys(change).length === 0) {
      setSaid('Nothing changed');
      return;
    }
    setSaving(true);
    setError(null);
    setSaid('');
    try {
      const next = await patchMasiAiBudget(change);
      setBudget(next);
      setDraft(draftOf(next));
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
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        />
        {note && (
          <span className="muted" id={`${id}-note`}>
            {note}
          </span>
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
          {field('daily', 'Day (USD, UTC day)', budget?.daily, 'today', true)}
          {field('monthly', 'Month (USD, UTC month)', budget?.monthly, 'this month', true)}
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
            An emptied field goes back to the deployment&apos;s value. A lane paused on a budget
            raised here runs at its next tick.
          </div>
        </fieldset>
      </form>
    </details>
  );
}
