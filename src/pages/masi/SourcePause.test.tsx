import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MasiSource } from '../../services/api';
import MasiSources from './MasiSources';
import MasiSourceDetail from './MasiSourceDetail';
import { renderAt } from './testUtils';

vi.mock('../../services/api', () => ({
  fetchMasiSourceList: vi.fn(),
  fetchMasiSource: vi.fn(),
  fetchMasiSourceRuns: vi.fn(() => Promise.resolve({ content: [] })),
  patchMasiSource: vi.fn(),
  fetchMasiAssistant: vi.fn(() => new Promise(() => {})),
  fetchMasiLanes: vi.fn(() => new Promise(() => {})),
  fetchMasiAiBudget: vi.fn(() => new Promise(() => {})),
  fetchMasiPictureStatus: vi.fn(() => new Promise(() => {})),
  fetchMasiSwitches: vi.fn(() => Promise.resolve({})),
  fetchMasiSourceHistory: vi.fn(() => Promise.resolve([])),
}));
const api = await import('../../services/api');

const base: MasiSource = {
  id: 1,
  key: 'cvee',
  name: 'cv.ee',
  kind: 'DETERMINISTIC',
  scope: 'JOBS',
  baseUrl: null,
  cron: '0 0 * * * *',
  nextRunAt: null,
  enabled: true,
  configJson: '{"minIntervalMs":3000}',
  minIntervalMs: 3000,
  termsNote: null,
  health: 'OK',
  consecutiveFailures: 0,
  lastRunAt: null,
  lastSuccessAt: null,
  lastError: null,
  running: false,
  staleSince: null,
  notClosingSince: null,
  refusedHosts: 0,
  refusedHostNames: null,
};

/** masi's registry: what its list answers, and what a PATCH changes. */
let held: MasiSource[];

const field = (key = 'cvee') =>
  screen.findByRole('textbox', { name: `Pause between requests for ${key}, in seconds` });

/** The words of a source's cell in the list, beside its two fields. */
async function said(key: string) {
  const row = await screen.findByRole('row', { name: new RegExp(` ${key} `) });
  return within(row).getAllByRole('cell')[3].textContent;
}

function list(...sources: MasiSource[]) {
  held = sources;
  renderAt('/masi/sources', '/masi/sources', <MasiSources />);
}

/** Types into cvee's field in place of what it holds, and leaves it. */
async function type(text: string) {
  await userEvent.clear(await field());
  if (text) await userEvent.type(await field(), text);
  await userEvent.tab();
}

beforeEach(() => {
  vi.mocked(api.fetchMasiSourceList).mockImplementation(() =>
    Promise.resolve({
      page: { content: held, page: 0, size: 50, totalElements: held.length },
      counts: { ALL: held.length, ENABLED: held.length },
    } as unknown as Awaited<ReturnType<typeof api.fetchMasiSourceList>>),
  );
  vi.mocked(api.fetchMasiSource).mockImplementation((id) =>
    Promise.resolve(held.find((s) => s.id === id)!),
  );
  vi.mocked(api.patchMasiSource).mockReset();
  vi.mocked(api.patchMasiSource).mockImplementation((id, patch) => {
    held = held.map((s) =>
      s.id === id ? { ...s, minIntervalMs: patch.minIntervalMs as number } : s,
    );
    return Promise.resolve(held.find((s) => s.id === id)!);
  });
});

describe('the pause between a source’s requests', () => {
  it('is shown for every source, in seconds: a number, none, or that it cannot be read', async () => {
    list(
      base,
      { ...base, id: 2, key: 'himalayas', minIntervalMs: 700 },
      { ...base, id: 3, key: 'itl', minIntervalMs: 0 },
      { ...base, id: 4, key: 'manual', minIntervalMs: null },
    );
    expect(await field()).toHaveValue('3');
    expect(await said('cvee')).toBe('pauses');
    expect(await field('himalayas')).toHaveValue('0.7');

    expect(await field('itl')).toHaveValue('');
    expect(await field('itl')).toHaveAttribute('placeholder', 'none');
    expect(await said('itl')).toBe('pause'); // no unit beside "none"

    expect(await field('manual')).toHaveValue('');
    expect(await field('manual')).not.toHaveAttribute('placeholder'); // unread is not none
    expect(await field('manual')).toHaveAccessibleDescription('cannot be read');
    expect(await said('manual')).toBe('pausecannot be read');
  });

  it('is not there for a masi that does not send it, and the rest of the page is', async () => {
    list({ ...base, minIntervalMs: undefined });
    expect(
      await screen.findByRole('spinbutton', { name: 'Requests per day for cvee' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Pause/ })).not.toBeInTheDocument();
    expect(screen.queryByText('pause')).not.toBeInTheDocument();
  });

  it.each([
    ['1.2', 1200, 'cvee: 1.2 s between requests', '1.2'],
    ['1,2', 1200, 'cvee: 1.2 s between requests', '1.2'], // a comma is the decimal point
    ['2.01', 2010, 'cvee: 2.01 s between requests', '2.01'], // not 2009.9999999999998
    [' 7 ', 7000, 'cvee: 7 s between requests', '7'],
    ['', 0, 'cvee: no pause between requests', ''],
    ['0', 0, 'cvee: no pause between requests', ''],
  ])('typed as "%s" and left, is saved as %d ms', async (typed, ms, done, shown) => {
    list(base);
    await type(typed);
    expect(await screen.findByText(done)).toBeInTheDocument();
    expect(vi.mocked(api.patchMasiSource).mock.calls).toEqual([[1, { minIntervalMs: ms }]]);
    await waitFor(async () => expect(await field()).toHaveValue(shown)); // as masi has it now
  });

  it.each(['3', '3.0', '3,0'])('left as it was ("%s"), is not saved', async (typed) => {
    list(base);
    await type(typed);
    expect(await field()).toHaveValue('3');
    expect(api.patchMasiSource).not.toHaveBeenCalled();
  });

  it('that cannot be read is not saved by passing through its field', async () => {
    list({ ...base, minIntervalMs: null });
    await userEvent.click(await field());
    await userEvent.tab();
    expect(api.patchMasiSource).not.toHaveBeenCalled();
    await type('0'); // but it can be set, to none too
    expect(vi.mocked(api.patchMasiSource).mock.calls).toEqual([[1, { minIntervalMs: 0 }]]);
  });

  it.each([
    ['soon', 'soon'], // no number: as typed
    ['-1', -1000],
    ['0.0005', 0.5],
  ])(
    'masi refuses ("%s") is said in its own words, and stays to be mended',
    async (typed, sent) => {
      const refusal = `minIntervalMs, the pause between requests, must be a whole number of milliseconds, 0 or more (0 or empty: no pause), not ${JSON.stringify(sent)}`;
      vi.mocked(api.patchMasiSource).mockRejectedValue(new Error(refusal));
      list(base);
      await type(typed);
      expect(await screen.findByText(refusal)).toBeInTheDocument();
      expect(vi.mocked(api.patchMasiSource).mock.calls).toEqual([[1, { minIntervalMs: sent }]]);
      expect(await field()).toHaveValue(typed);
    },
  );

  it('typed on while a saved one is on its way back is not lost', async () => {
    list(base);
    await field();
    let arrive = () => {};
    const answer = vi.mocked(api.fetchMasiSourceList).getMockImplementation()!;
    vi.mocked(api.fetchMasiSourceList).mockImplementation(async (filter, signal) => {
      await new Promise<void>((done) => {
        arrive = done;
      });
      return answer(filter, signal);
    });
    await type('5');
    await screen.findByText('cvee: 5 s between requests');
    await userEvent.clear(await field());
    await userEvent.type(await field(), '6');
    await act(async () => {
      arrive();
      await Promise.resolve();
    });
    expect(await field()).toHaveValue('6');
    await userEvent.tab();
    await waitFor(() =>
      expect(vi.mocked(api.patchMasiSource).mock.lastCall).toEqual([1, { minIntervalMs: 6000 }]),
    );
  });

  it('is on a source’s own page too', async () => {
    held = [base];
    renderAt('/masi/sources/1', '/masi/sources/:id', <MasiSourceDetail />);
    expect(await field()).toHaveValue('3');
    expect(screen.getByText('Pause')).toBeInTheDocument();
    expect(screen.getByText('s')).toBeInTheDocument();
    expect(screen.getByText('between requests')).toBeInTheDocument();
    await type('');
    expect(await screen.findByText('cvee: no pause between requests')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('s')).not.toBeInTheDocument()); // "none between requests"
  });
});
