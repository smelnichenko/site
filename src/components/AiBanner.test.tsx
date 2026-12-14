import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MasiLane, MasiLanes } from '../services/api';

vi.mock('../services/api', () => ({ fetchMasiLanes: vi.fn() }));
const api = await import('../services/api');
const { default: AiBanner } = await import('./AiBanner');
const { formatDateTime } = await import('../pages/masi/format');

const lane: MasiLane = { on: true, deployed: true, set: null, pausedUntil: null, pause: null };
const SINCE = '2026-11-21T14:05:00Z';

function lanes(over: Partial<MasiLanes> = {}): MasiLanes {
  return {
    analysis: lane,
    matching: lane,
    aiReady: true,
    ai: { on: true },
    account: null,
    ...over,
  };
}

function show(state: MasiLanes) {
  vi.mocked(api.fetchMasiLanes).mockResolvedValue(state);
  return render(
    <MemoryRouter>
      <AiBanner />
    </MemoryRouter>,
  );
}

describe('AiBanner', () => {
  beforeEach(() => {
    vi.mocked(api.fetchMasiLanes).mockReset(); // a body, not an expression: a returned mock would run as the cleanup
  });

  it('says in red an account with no credit, since when, and that no AI runs', async () => {
    show(lanes({ account: { reason: 'NO_CREDIT', since: SINCE, last: SINCE } }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      `Out of funds: the Anthropic account has no credit (since ${formatDateTime(SINCE)}). No AI runs.`,
    );
    expect(alert).toHaveClass('masi-note-error');
  });

  it('says in red a refused key and a refused access, each in its own words', async () => {
    const { unmount } = show(
      lanes({ account: { reason: 'KEY_REFUSED', since: SINCE, last: SINCE } }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "API key refused: Anthropic does not accept masi's key",
    );
    unmount();
    show(lanes({ account: { reason: 'NOT_PERMITTED', since: SINCE, last: SINCE } }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Access refused: Anthropic does not let masi's key use the API",
    );
  });

  it('says in amber the AI switched off, with the way to its switch', async () => {
    show(lanes({ ai: { on: false }, aiReady: false }));
    const off = await screen.findByRole('status');
    expect(off).toHaveTextContent('AI switched off: no call to Anthropic.');
    expect(off).toHaveClass('masi-note-warning');
    expect(screen.getByRole('link', { name: 'Switch it on' })).toHaveAttribute(
      'href',
      '/masi/sources',
    );
  });

  it('says nothing when the AI can run', async () => {
    show(lanes());
    await waitFor(() => expect(api.fetchMasiLanes).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says nothing when masi cannot be read: the page says that', async () => {
    const down = new Error('masi is down');
    vi.mocked(api.fetchMasiLanes).mockRejectedValue(down);
    render(
      <MemoryRouter>
        <AiBanner />
      </MemoryRouter>,
    );
    await waitFor(() => expect(api.fetchMasiLanes).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
