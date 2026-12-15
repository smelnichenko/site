import { useEffect, useId, useRef, useState } from 'react';
import {
  fetchMasiLanes,
  patchMasiLanes,
  type MasiLaneName,
  type MasiLanes,
} from '../../services/api';
import { errorMessage, laneStatus, noteClass } from './format';

/** The lanes the web UI switches, in the order shown: what each spends on, and its name in a failure. */
const LANES: ReadonlyArray<{ name: MasiLaneName; label: string; short: string }> = [
  {
    name: 'analysis',
    label: 'Analysis lane (ranks new postings)',
    short: 'Analysis lane',
  },
  {
    name: 'matching',
    label: 'Matching lane (matches postings to your CV)',
    short: 'Matching lane',
  },
];

/** The AI's own switch's label, and what it says of itself when off. */
export const AI_LABEL = 'AI: every call to Anthropic';
export const AI_OFF_WORDS = 'off: no AI call at all; the lanes and every manual AI action stop';

/** What a screen reader is told after the AI's own switch. */
function aiSaid(on: boolean | undefined): string {
  return on ? 'AI on' : `AI ${AI_OFF_WORDS}`;
}

/** A switch the page sets: a lane's, or the AI's own. */
type SwitchName = MasiLaneName | 'ai';

/** How often the lanes are read again while the page is open: a pause that starts, or passes, shows without a reload. */
export const LANES_REFRESH_MS = 30_000;

/**
 * The AI's own switch, then the AI lanes': the AI switched off here, masi makes no call to Anthropic at all - the lanes
 * and every action asked for by hand stop; a lane switched off starts no further call, on every pod; switched on, it
 * starts at its next tick - no restart. Until a lane is first switched here, masi runs it as its deployment says (not
 * shown).
 */
export default function LaneSwitches() {
  const [lanes, setLanes] = useState<MasiLanes | null>(null);
  /** A failure: a switch's own (shown in its row), or the lanes' read (no row's: shown under them all). */
  const [error, setError] = useState<{ lane: SwitchName | null; text: string } | null>(null);
  /** What a screen reader is told after the operator's own switch: why the lane does not run, if it does not. */
  const [said, setSaid] = useState('');
  // a switch in flight: a second one is ignored, never the boxes disabled - a disabled box drops the keyboard's focus
  // (the lanes' boxes ARE disabled while the AI is off: that leaves the focus on the AI's own box, which stays enabled)
  const busy = useRef(false);
  const ids = useId();

  useEffect(() => {
    const controller = new AbortController();
    const read = async (first: boolean) => {
      try {
        setLanes(await fetchMasiLanes(controller.signal));
      } catch (e: unknown) {
        // a later read that fails keeps what the page shows; a dropped one (a remount) says nothing
        if (first && !controller.signal.aborted) {
          setError({ lane: null, text: errorMessage(e, 'Failed to load the AI lanes') });
        }
      }
    };
    void read(true);
    const timer = setInterval(() => void read(false), LANES_REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);

  async function flip(name: SwitchName, on: boolean) {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setError(null);
    try {
      const next = await patchMasiLanes({ [name]: on });
      setLanes(next);
      setSaid(
        name === 'ai' ? aiSaid(next.ai?.on) : laneStatus(next[name], next.aiReady, next.ai?.on),
      );
    } catch (e: unknown) {
      setError({ lane: name, text: errorMessage(e, 'the switch failed') });
    } finally {
      busy.current = false;
    }
  }

  const ai = lanes?.ai;
  // the AI switched off, no lane runs: each lane's box shown off and not to be switched, whatever the lane itself is
  // set to - masi keeps that setting, and the box shows it again once the AI is on
  const aiOff = ai?.on === false;
  // a masi from before the switch answers none: no AI box, the lanes on their own as before it
  const aiShown = !!ai || !lanes;
  const aiFailed = error?.lane === 'ai' ? error.text : null;
  const aiNameId = `${ids}-ai-name`;
  const aiStatusId = `${ids}-ai-status`;
  const aiErrorId = `${ids}-ai-error`;
  const laneRows = LANES.map(({ name, label, short }) => {
    const lane = lanes?.[name];
    const status = lanes ? laneStatus(lanes[name], lanes.aiReady, lanes.ai?.on) : '';
    const statusId = `${ids}-${name}-status`;
    const failed = error?.lane === name ? error.text : null;
    const errorId = `${ids}-${name}-error`;
    return (
      <div className="masi-switch-row" key={name}>
        <label>
          <input
            type="checkbox"
            // not read (yet, or it failed): no state to switch from - shown neither on nor off
            ref={(box) => {
              if (box) {
                box.indeterminate = !lane;
              }
            }}
            disabled={!lane || aiOff}
            checked={!aiOff && (lane?.on ?? false)}
            // why it does not run: what the lane says of itself, or else - a lane set off, the AI off - the AI's own words
            aria-describedby={
              [failed && errorId, status && statusId, aiOff && !status && aiStatusId]
                .filter(Boolean)
                .join(' ') || undefined
            }
            onChange={(e) => void flip(name, e.target.checked)}
          />
          {label}
        </label>
        {/* the switch's failure in its own row, before what the lane says of itself: the row names the lane, a
            screen reader is told it */}
        {failed && (
          <span className={noteClass('ERROR')} role="alert" id={errorId}>
            {/* the space outside the hidden name: inside, a screen reader ran the two together */}
            <span className="sr-only">{short}:</span> {failed}
          </span>
        )}
        {status && (
          <span className="muted" id={statusId} data-testid={`lane-status-${name}`}>
            {status}
          </span>
        )}
      </div>
    );
  });
  return (
    <div className="lane-switches">
      {aiShown && (
        <div className="masi-switch-row masi-ai-switch">
          <label>
            <input
              type="checkbox"
              ref={(box) => {
                if (box) {
                  box.indeterminate = !ai;
                }
              }}
              disabled={!ai}
              checked={ai?.on ?? false}
              aria-describedby={
                [aiFailed && aiErrorId, aiOff && aiStatusId].filter(Boolean).join(' ') || undefined
              }
              onChange={(e) => void flip('ai', e.target.checked)}
            />
            <span id={aiNameId}>{AI_LABEL}</span>
          </label>
          {aiFailed && (
            <span className={noteClass('ERROR')} role="alert" id={aiErrorId}>
              <span className="sr-only">AI:</span> {aiFailed}
            </span>
          )}
          {aiOff && (
            <span className={noteClass(null)} id={aiStatusId} data-testid="ai-status">
              {AI_OFF_WORDS}
            </span>
          )}
        </div>
      )}
      {/* the lanes hang under the AI's switch, a group named by it: a screen reader on a lane's box hears whose it is */}
      {aiShown ? (
        <div className="masi-ai-lanes" role="group" aria-labelledby={aiNameId}>
          {laneRows}
        </div>
      ) : (
        laneRows
      )}
      {/* the lanes not read: no one switch's failure - under them all, above the hint, from their left edge */}
      {error?.lane === null && (
        <div>
          <span className={noteClass('ERROR')} role="alert">
            {error.text}
          </span>
        </div>
      )}
      <div className="lane-hint muted">
        Switched off, a lane stops before its next call; switched on, it starts within five minutes.
      </div>
      {/* an <output>: the status role and its polite live region by the element itself */}
      <output className="sr-only">{said}</output>
    </div>
  );
}
