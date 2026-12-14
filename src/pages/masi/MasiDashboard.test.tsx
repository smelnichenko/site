import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import MasiDashboard from './MasiDashboard';
import { looseSeparators, renderAt } from './testUtils';
import { formatDateTime } from './format';
import type { MasiDashboard as Dashboard, MasiSource } from '../../services/api';

vi.mock('../../services/api', () => ({ fetchMasiDashboard: vi.fn() }));
const api = await import('../../services/api');

/** A source wanting a look, as masi lists it under sourcesAttention. */
function unwell(id: number, key: string, over: Partial<MasiSource>): MasiSource {
  return {
    id,
    key,
    name: key,
    kind: 'ATS',
    scope: 'JOBS',
    baseUrl: null,
    cron: '0 0 * * * *',
    nextRunAt: null,
    enabled: true,
    configJson: null,
    termsNote: null,
    health: 'DEGRADED',
    consecutiveFailures: 1,
    lastRunAt: '2026-09-18T09:00:00Z',
    lastSuccessAt: '2026-09-17T09:00:00Z',
    lastError: null,
    running: false,
    staleSince: null,
    notClosingSince: null,
    refusedHosts: 0,
    refusedHostNames: null,
    ...over,
  };
}

/** The caller's packages as masi sends them: every status, at 0 when none. */
const noPackages = {
  NEW: 0,
  PREPARING: 0,
  PREPARED: 0,
  REVIEWED: 0,
  APPLIED: 0,
  SKIPPED: 0,
  FAILED: 0,
};

/** The rest of a dashboard: the tiles' figures, none of them about sources. */
const tiles = {
  openJobs: 1,
  newJobs7d: 0,
  closedJobs7d: 0,
  companiesHiring: 1,
  packages: noPackages,
  llm: {
    today: 0,
    dailyBudget: 1,
    month: 0,
    monthlyBudget: 20,
    enabled: true,
    monthByPurpose: {},
    averagePackageCostMonth: null,
  },
  cv: { activeVersion: 2, completeness: 86, gaps: [] },
  tuningPausedUntil: null,
};

const counts = {
  ALL: 225,
  ENABLED: 200,
  RUNNING: 2,
  ATTENTION: 5,
  OK: 196,
  DEGRADED: 3,
  FAILING: 1,
  DISABLED_AUTO: 1,
  OFF: 24,
};

/** Where a link leads, as the router wrote it. */
function href(name: string): string | null {
  return screen.getByRole('link', { name }).getAttribute('href');
}

async function sourcesCard(data: Dashboard) {
  vi.mocked(api.fetchMasiDashboard).mockResolvedValue(data);
  renderAt('/masi', '/masi', <MasiDashboard />);
  return screen.findByRole('region', { name: 'Sources' });
}

beforeEach(() => {
  vi.mocked(api.fetchMasiDashboard).mockReset(); // a body, not an expression: a returned mock would run as the test's cleanup
});

describe('MasiDashboard', () => {
  it('shows the week, the funnel, the cost tile against its budgets, the CV and the sources', async () => {
    vi.mocked(api.fetchMasiDashboard).mockResolvedValue({
      openJobs: 254,
      newJobs7d: 12,
      closedJobs7d: 3,
      companiesHiring: 41,
      packages: { ...noPackages, NEW: 1, PREPARED: 4, APPLIED: 2, SKIPPED: 1, FAILED: 1 },
      llm: {
        today: 0.25,
        dailyBudget: 1,
        month: 3.5,
        monthlyBudget: 20,
        enabled: false,
        monthByPurpose: { EXTRACT: 0.5, TUNE: 3, LETTER: 0, SCORE: 0, ENRICH: 0 },
        averagePackageCostMonth: 0.75,
      },
      cv: {
        activeVersion: 2,
        completeness: 86,
        gaps: ['role 1 has no metric'],
        actives: [
          { language: 'en', version: 2 },
          { language: 'et', version: 5 },
        ],
      },
      sourceCounts: counts,
      sourcesAttention: [
        unwell(2, 'ats:bolt', { name: 'Bolt careers', health: 'FAILING', running: true }),
      ],
      tuningPausedUntil: '2026-09-19T00:00:00Z',
    });
    renderAt('/masi', '/masi', <MasiDashboard />);
    expect(await screen.findByText('254')).toBeInTheDocument();
    expect(screen.getByText('+12 new, 3 closed this week')).toBeInTheDocument();
    expect(screen.getByText('41')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('2 applied · 1 skipped · 1 failed')).toBeInTheDocument();
    const cost = screen.getByTestId('cost-tile');
    expect(cost).toHaveTextContent('$0.25');
    expect(cost).toHaveTextContent('25 % of $1.00 · month $3.50 (18 % of $20.00)');
    expect(screen.getByTestId('cost-breakdown')).toHaveTextContent(
      'extract $0.50 · tune $3.00 · $0.75 per package',
    );
    // switched off (a masi from before the key's flag says nothing of the key): the amber word, not the red one
    expect(within(cost).getByRole('status')).toHaveTextContent(
      'AI switched off: no call to Anthropic.',
    );
    expect(cost).toHaveTextContent('tuning paused until');
    expect(screen.getByText('86 %')).toBeInTheDocument();
    expect(screen.getByText('CV master v2 completeness')).toBeInTheDocument();
    expect(screen.getByText('1 gap(s)')).toBeInTheDocument();
    expect(screen.getByTestId('cv-actives')).toHaveTextContent('active: en v2 · et v5');
    expect(screen.getByRole('link', { name: 'Bolt careers' })).toHaveAttribute(
      'href',
      '/masi/sources/2',
    );
    expect(screen.getByText('running')).toBeInTheDocument(); // a running one says so beside its state
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveClass('active');
    expect(screen.getByRole('link', { name: 'CV master' })).not.toHaveClass('active');
  });

  it('names no per-language CVs while there is one active CV', async () => {
    vi.mocked(api.fetchMasiDashboard).mockResolvedValue({
      openJobs: 1,
      newJobs7d: 0,
      closedJobs7d: 0,
      companiesHiring: 1,
      packages: noPackages,
      llm: {
        today: 0,
        dailyBudget: 1,
        month: 0,
        monthlyBudget: 20,
        enabled: true,
        monthByPurpose: {},
        averagePackageCostMonth: null,
      },
      cv: {
        activeVersion: 2,
        completeness: 86,
        gaps: [],
        actives: [{ language: 'en', version: 2 }],
      },
      sourceCounts: { ...counts, ATTENTION: 0 },
      sourcesAttention: [],
      tuningPausedUntil: null,
    });
    renderAt('/masi', '/masi', <MasiDashboard />);
    expect(await screen.findByText('CV master v2 completeness')).toBeInTheDocument();
    expect(screen.queryByTestId('cv-actives')).not.toBeInTheDocument();
  });

  it('shows the error when the overview cannot load', async () => {
    // rejected at call time, when the page's own catch is already attached (an eager rejection is an unhandled one)
    vi.mocked(api.fetchMasiDashboard).mockRejectedValue(new Error('Failed to load the dashboard'));
    renderAt('/masi', '/masi', <MasiDashboard />);
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Failed to load the dashboard'),
    );
  });
  it('counts the sources, each count a link to the Sources page showing them, and lists the ones wanting a look', async () => {
    const card = await sourcesCard({
      ...tiles,
      sourceCounts: counts,
      sourcesAttention: [
        unwell(9, 'ats:wise', {
          name: 'Wise (Greenhouse)',
          health: 'DISABLED_AUTO',
          enabled: false,
          consecutiveFailures: 12,
          lastError: 'returned 404',
        }),
        unwell(3, 'cvkeskus', { name: 'CV Keskus', health: 'FAILING', consecutiveFailures: 4 }),
        unwell(4, 'ats:bolt', { name: 'Bolt (Greenhouse)', lastError: 'guard aborted 1 request' }),
      ],
    });
    expect(within(card).getByTestId('source-counts')).toHaveTextContent(
      '225 sources · 200 enabled · 2 running · 5 need a look',
    );
    expect(looseSeparators(within(card).getByTestId('source-counts').textContent)).toEqual([]);
    expect(href('225 sources')).toBe('/masi/sources');
    expect(href('200 enabled')).toBe('/masi/sources?state=ENABLED');
    expect(href('2 running')).toBe('/masi/sources?state=RUNNING');
    expect(href('5 need a look')).toBe('/masi/sources?state=ATTENTION&sort=health,desc');
    // the rows in masi's order, worst first; each source a link to it alone
    const table = within(card).getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('link').textContent)).toEqual([
      'Wise (Greenhouse)',
      'CV Keskus',
      'Bolt (Greenhouse)',
    ]);
    expect(href('Wise (Greenhouse)')).toBe('/masi/sources/9');
    expect(within(rows[0]).getByText('auto-disabled')).toHaveClass('status-badge', 'error');
    expect(within(rows[0]).getByRole('cell', { name: '12' })).toBeInTheDocument();
    expect(within(rows[0]).getByText('returned 404')).toHaveClass('masi-note-error');
    expect(within(rows[1]).getByText('failing')).toHaveClass('status-badge', 'error');
    expect(within(rows[2]).getByText('degraded')).toHaveClass('status-badge', 'action');
    expect(within(rows[2]).getByText('guard aborted 1 request')).toHaveClass('masi-note-warning');
    // five want a look, three are listed: the way to all of them
    expect(href('See all 5')).toBe('/masi/sources?state=ATTENTION&sort=health,desc');
  });

  /** A source a fact degrades wants a look as degraded, its note where its runs' error would be. */
  it('lists a source a fact degrades as degraded, the fact where its error would be', async () => {
    const card = await sourcesCard({
      ...tiles,
      sourceCounts: { ...counts, ATTENTION: 1 },
      sourcesAttention: [
        unwell(5, 'cvpro', {
          name: 'CV Pro',
          consecutiveFailures: 0,
          staleSince: '2026-11-20T04:05:00Z',
        }),
      ],
    });
    const row = within(within(card).getByRole('table')).getAllByRole('row')[1];
    expect(within(row).getByText('degraded')).toHaveClass('status-badge', 'action');
    expect(within(row).getByText(/^no run has succeeded for too long, since /)).toHaveClass(
      'masi-note-warning',
    );
  });

  /** Its runs' error and every fact beside it, each its own line; a source with no fact has no such line. */
  it("shows a run's error and every fact of a source together, and no fact line for a source without one", async () => {
    const card = await sourcesCard({
      ...tiles,
      sourceCounts: { ...counts, ATTENTION: 2 },
      sourcesAttention: [
        unwell(5, 'cvpro', {
          name: 'CV Pro',
          lastError: 'boom',
          staleSince: '2026-11-20T04:05:00Z',
          refusedHosts: 2,
          refusedHostNames: 'a.example.invalid, b.example.invalid',
        }),
        unwell(6, 'ats:veriff', { name: 'Veriff', lastError: '3 postings had no title' }),
      ],
    });
    const rows = within(within(card).getByRole('table')).getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('boom')).toBeInTheDocument();
    expect(
      within(rows[0]).getByText(/^no run has succeeded for too long, since /),
    ).toBeInTheDocument();
    expect(
      within(rows[0]).getByText(
        'its last run was refused 2 hosts the allow-list does not name: a.example.invalid, b.example.invalid',
      ),
    ).toBeInTheDocument();
    expect(within(rows[1]).queryByText(/too long|refused/)).not.toBeInTheDocument();
  });

  it('offers no "see all" when every source wanting a look is listed, and no link for a count of none', async () => {
    const card = await sourcesCard({
      ...tiles,
      sourceCounts: { ...counts, RUNNING: 0, ATTENTION: 1 },
      sourcesAttention: [unwell(4, 'ats:bolt', {})],
    });
    expect(within(card).getByTestId('source-counts')).toHaveTextContent(
      '225 sources · 200 enabled · 0 running · 1 needs a look',
    );
    expect(within(card).queryByRole('link', { name: /running/ })).not.toBeInTheDocument();
    expect(within(card).queryByRole('link', { name: /See all/ })).not.toBeInTheDocument();
  });

  it('says in the cost tile the AI switched off, in amber with the way to its switch', async () => {
    vi.mocked(api.fetchMasiDashboard).mockResolvedValue({
      ...tiles,
      llm: { ...tiles.llm, enabled: false, keyed: true },
      sourceCounts: counts,
      sourcesAttention: [],
    });
    renderAt('/masi', '/masi', <MasiDashboard />);
    const cost = await screen.findByTestId('cost-tile');
    const off = within(cost).getByRole('status');
    expect(off).toHaveTextContent('AI switched off: no call to Anthropic. Switch it on');
    expect(off).toHaveClass('masi-note-warning');
    expect(within(off).getByRole('link', { name: 'Switch it on' })).toHaveAttribute(
      'href',
      '/masi/sources',
    );
    expect(within(cost).queryByText('no API key')).not.toBeInTheDocument();
  });

  it('says in the cost tile when there is no API key, and nothing of the switch then', async () => {
    vi.mocked(api.fetchMasiDashboard).mockResolvedValue({
      ...tiles,
      llm: { ...tiles.llm, enabled: false, keyed: false },
      sourceCounts: counts,
      sourcesAttention: [],
    });
    renderAt('/masi', '/masi', <MasiDashboard />);
    const cost = await screen.findByTestId('cost-tile');
    expect(within(cost).getByText('no API key')).toHaveClass('status-badge', 'error');
    expect(within(cost).queryByRole('status')).not.toBeInTheDocument();
  });

  it('says nothing of the switch when the AI is on and keyed', async () => {
    vi.mocked(api.fetchMasiDashboard).mockResolvedValue({
      ...tiles,
      llm: { ...tiles.llm, enabled: true, keyed: true },
      sourceCounts: counts,
      sourcesAttention: [],
    });
    renderAt('/masi', '/masi', <MasiDashboard />);
    const cost = await screen.findByTestId('cost-tile');
    expect(within(cost).queryByRole('status')).not.toBeInTheDocument();
    expect(within(cost).queryByText('no API key')).not.toBeInTheDocument();
  });

  /** The cost tile for one state of the AI: the tiles' figures, nothing spent this month. */
  async function costTile(llm: Partial<Dashboard['llm']>) {
    vi.mocked(api.fetchMasiDashboard).mockResolvedValue({
      ...tiles,
      llm: { ...tiles.llm, keyed: true, analysisOn: true, matchingOn: true, account: null, ...llm },
      sourceCounts: counts,
      sourcesAttention: [],
    });
    const { unmount } = renderAt('/masi', '/masi', <MasiDashboard />);
    return { cost: await screen.findByTestId('cost-tile'), unmount };
  }

  it('says in red, above the spend, an account with no credit: no "nothing spent" that reads as well', async () => {
    const since = '2026-11-21T14:05:00Z';
    const { cost } = await costTile({ account: { reason: 'NO_CREDIT', since, last: since } });
    const alert = within(cost).getByRole('alert');
    expect(alert).toHaveTextContent(
      `Out of funds: the Anthropic account has no credit (since ${formatDateTime(since)}). No AI runs.`,
    );
    expect(alert).toHaveClass('masi-note-error');
    const words = cost.textContent ?? '';
    expect(words.indexOf('Out of funds')).toBeLessThan(words.indexOf('LLM cost today')); // above the figures
    expect(cost).not.toHaveTextContent('nothing spent this month');
  });

  it('says a refused key and a refused access in their own words', async () => {
    const since = '2026-12-01T08:00:00Z';
    const key = await costTile({ account: { reason: 'KEY_REFUSED', since, last: since } });
    expect(within(key.cost).getByRole('alert')).toHaveTextContent('API key refused');
    key.unmount();
    const { cost } = await costTile({ account: { reason: 'NOT_PERMITTED', since, last: since } });
    expect(within(cost).getByRole('alert')).toHaveTextContent('Access refused');
  });

  it('says in amber both lanes off, with the way to their switches', async () => {
    const { cost } = await costTile({ analysisOn: false, matchingOn: false });
    const off = within(cost).getByRole('status');
    expect(off).toHaveTextContent('AI lanes off: nothing runs automatically.');
    expect(within(off).getByRole('link', { name: 'Lane switches' })).toHaveAttribute(
      'href',
      '/masi/sources',
    );
    expect(cost).not.toHaveTextContent('nothing spent this month');
    expect(within(cost).queryByRole('alert')).toBeNull();
  });

  it('says nothing spent this month only when the account is fine and a lane is on', async () => {
    const { cost } = await costTile({ analysisOn: false, matchingOn: true });
    expect(within(cost).getByTestId('cost-breakdown')).toHaveTextContent(
      'nothing spent this month',
    );
    expect(within(cost).queryByRole('status')).toBeNull();
    expect(within(cost).queryByRole('alert')).toBeNull();
  });

  it('says all enabled sources are well when none wants a look', async () => {
    const card = await sourcesCard({
      ...tiles,
      sourceCounts: { ...counts, ATTENTION: 0, DEGRADED: 0, FAILING: 0, DISABLED_AUTO: 0 },
      sourcesAttention: [],
    });
    expect(within(card).getByText('All enabled sources are well.')).toBeInTheDocument();
    expect(within(card).queryByRole('table')).not.toBeInTheDocument();
    expect(within(card).getByTestId('source-counts')).toHaveTextContent('0 need a look');
  });
});
