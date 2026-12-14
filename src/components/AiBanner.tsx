import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchMasiLanes, type MasiLanes } from '../services/api';
import { accountWords } from '../pages/masi/format';

/** How often the banner reads masi's AI state again while a masi page is open. */
export const AI_BANNER_REFRESH_MS = 60_000;

/**
 * At the top of every masi page, what stops every AI call, seen from anywhere in masi: the Anthropic account refused
 * (red: no credit, the key, access), or the AI switched off (amber). Nothing when the AI can run, or when masi cannot be
 * read (the page's own error says that).
 */
export default function AiBanner() {
  const [state, setState] = useState<MasiLanes | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const read = async () => {
      try {
        setState(await fetchMasiLanes(controller.signal));
      } catch {
        // the banner is a note on the page, never its error: a failed read keeps what it showed
      }
    };
    void read();
    const timer = setInterval(() => void read(), AI_BANNER_REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);

  const refused = accountWords(state?.account);
  if (refused) {
    return (
      <div className="masi-ai-banner masi-note masi-note-error" role="alert">
        {refused}
      </div>
    );
  }
  if (state?.ai?.on === false) {
    return (
      <div className="masi-ai-banner masi-note masi-note-warning" role="status">
        AI switched off: no call to Anthropic. <Link to="/masi/sources">Switch it on</Link>
      </div>
    );
  }
  return null;
}
