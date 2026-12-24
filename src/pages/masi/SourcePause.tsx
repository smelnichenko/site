import { useId, useState } from 'react';

/** A pause as the page says it, in seconds: 1200 ms is "1.2"; '' for none, and for one masi cannot read. */
function pauseText(ms: number | null): string {
  return ms ? String(ms / 1000) : '';
}

/**
 * A pause typed in seconds, "1.2" or "1,2", in milliseconds; an empty field is none. What is no number goes to masi as it
 * was typed, which answers it in its own words.
 */
function pauseMs(typed: string): number | string {
  const ms = Number(typed.replace(',', '.')) * 1000;
  // 2.01 s is 2010 ms, not the 2009.9999999999998 the multiplication gives
  return Number.isFinite(ms) ? Number(ms.toFixed(6)) : typed;
}

/** A pause saved, in words. */
function pauseWords(ms: number | string): string {
  if (ms === 0) return 'no pause between requests';
  return `${typeof ms === 'number' ? pauseText(ms) : ms} s between requests`;
}

/** Whether what is typed is the pause masi has: "3.0" is its 3. */
function isPause(typed: string, ms: number | null): boolean {
  const asked = pauseMs(typed);
  return typed === pauseText(ms) || (typeof asked === 'number' && asked === ms);
}

/**
 * The pause between a source's requests, in seconds, saved when the field is left with another one, as its cron and its
 * cap are. A text box: a number box drops the comma many write ("1,2" would be 12). `after`: what stands after the pause.
 */
export default function SourcePause({
  sourceKey,
  ms,
  after,
  onSave,
}: Readonly<{
  sourceKey: string;
  /** Null: the source's settings cannot be read. */
  ms: number | null;
  after?: string;
  /** The new pause, and what is said once masi has it. */
  onSave: (ms: number | string, done: string) => void;
}>) {
  const unread = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [seen, setSeen] = useState(ms);
  if (ms !== seen) {
    // masi has the typed one: the field is masi's again, in its writing; an edit still being typed stays
    setSeen(ms);
    if (draft !== null && isPause(draft.trim(), ms)) setDraft(null);
  }
  const text = draft ?? pauseText(ms);

  function save() {
    const typed = text.trim();
    if (isPause(typed, ms)) {
      setDraft(null);
      return;
    }
    const next = pauseMs(typed);
    onSave(next, `${sourceKey}: ${pauseWords(next)}`);
  }

  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={`Pause between requests for ${sourceKey}, in seconds`}
        aria-describedby={ms === null ? unread : undefined}
        placeholder={ms === null ? undefined : 'none'}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        style={{ width: '4.5em' }}
      />
      {/* the unit beside a number alone: "none s" says nothing */}
      {text.trim() && <span>s</span>}
      {after && <span>{after}</span>}
      {ms === null && (
        <span id={unread} className="muted">
          cannot be read
        </span>
      )}
    </>
  );
}
