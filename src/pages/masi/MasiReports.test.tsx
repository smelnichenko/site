import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import MasiReports from './MasiReports';
import { defaultRange, lastMonth } from './format';
import { periodReport } from './assistantFixture';
import { renderAt } from './testUtils';
import { report, stats } from './statsFixture';

vi.mock('../../services/api', () => ({
  fetchMasiReports: vi.fn(),
  fetchMasiStats: vi.fn(),
  fetchMasiStatsDaily: vi.fn(),
  generateMasiReport: vi.fn(),
  generateMasiPeriodReport: vi.fn(),
}));
const api = await import('../../services/api');

// recharts measures a container jsdom never lays out ("The width(-1) and height(-1) of chart should be greater than 0"):
// each chart stands in as the series it draws
vi.mock('recharts', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Series = ({ name }: { name: string }) => <span>series {name}</span>;
  return {
    ResponsiveContainer: Box,
    LineChart: Box,
    BarChart: Box,
    Line: Series,
    Bar: Series,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => <span>legend</span>,
  };
});

/** The fixture week day by day: two new jobs on its Wednesday, one closed on its Friday, one application. */
const week = ['23', '24', '25', '26', '27', '28', '29'].map((d) => ({
  day: `2026-03-${d}`,
  newJobs: d === '25' ? 2 : 0,
  closedJobs: d === '27' ? 1 : 0,
  repostedJobs: 0,
  newListings: d === '25' ? 3 : 0,
  closedListings: 0,
  applied: d === '27' ? 1 : 0,
  llmUsd: d === '25' ? 0.42 : 0,
  llmCalls: {},
}));

beforeEach(() => {
  vi.mocked(api.fetchMasiReports).mockReset();
  vi.mocked(api.fetchMasiStats).mockReset();
  vi.mocked(api.generateMasiReport).mockReset();
  vi.mocked(api.generateMasiPeriodReport).mockReset();
  vi.mocked(api.fetchMasiStatsDaily).mockReset().mockResolvedValue(week);
});

describe('MasiReports', () => {
  it('lists the stored reports, shows live stats for the range in the URL, and re-queries on Show', async () => {
    vi.mocked(api.fetchMasiReports).mockResolvedValue([report]);
    vi.mocked(api.fetchMasiStats).mockResolvedValue(stats);
    renderAt('/masi/reports?from=2026-03-23&to=2026-03-29', '/masi/reports', <MasiReports />);
    expect(await screen.findByRole('link', { name: '23 Mar 2026 – 29 Mar 2026' })).toHaveAttribute(
      'href',
      '/masi/reports/5',
    );
    expect(screen.getByText('weekly')).toBeInTheDocument();
    expect(await screen.findByTestId('funnel-tile')).toHaveTextContent('2 packages requested');
    expect(vi.mocked(api.fetchMasiStats).mock.calls[0].slice(0, 2)).toEqual([
      '2026-03-23',
      '2026-03-29',
    ]);
    const user = userEvent.setup();
    const from = screen.getByLabelText('From');
    await user.clear(from);
    await user.type(from, '2026-03-01');
    await user.click(screen.getByRole('button', { name: 'Show' }));
    await waitFor(() =>
      expect(
        vi
          .mocked(api.fetchMasiStats)
          .mock.calls[vi.mocked(api.fetchMasiStats).mock.calls.length - 1].slice(0, 2),
      ).toEqual(['2026-03-01', '2026-03-29']),
    );
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveClass('active');
  });

  it('charts the range day by day, its days also a table', async () => {
    vi.mocked(api.fetchMasiReports).mockResolvedValue([report]);
    vi.mocked(api.fetchMasiStats).mockResolvedValue(stats);
    renderAt('/masi/reports?from=2026-03-23&to=2026-03-29', '/masi/reports', <MasiReports />);
    for (const chart of ['Jobs', 'Listings', 'Your applications', 'LLM spend']) {
      expect(await screen.findByRole('region', { name: `${chart} per day` })).toBeInTheDocument();
    }
    expect(vi.mocked(api.fetchMasiStatsDaily).mock.calls[0].slice(0, 2)).toEqual([
      '2026-03-23',
      '2026-03-29',
    ]);
    const user = userEvent.setup();
    await user.click(screen.getByText('The days as a table'));
    const wednesday = screen.getByRole('row', { name: /25 Mar/ });
    expect(wednesday).toHaveTextContent('25 Mar' + '2' + '0' + '0' + '3' + '0' + '0' + '$0.42');
    const table = screen.getByRole('table', { name: 'The live stats day by day' });
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 7); // its header and the seven days
  });

  it('generates last week on request, reloads the list and reports the period', async () => {
    vi.mocked(api.fetchMasiReports).mockResolvedValueOnce([]).mockResolvedValue([report]);
    vi.mocked(api.fetchMasiStats).mockResolvedValue(stats);
    vi.mocked(api.generateMasiReport).mockResolvedValue(report);
    renderAt('/masi/reports', '/masi/reports', <MasiReports />);
    expect(await screen.findByText(/No reports yet/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Generate last week' }));
    expect(
      await screen.findByText('weekly report for 23 Mar 2026 – 29 Mar 2026 ready'),
    ).toBeInTheDocument();
    expect(api.generateMasiReport).toHaveBeenCalledWith('WEEKLY');
    expect(screen.getByRole('link', { name: '23 Mar 2026 – 29 Mar 2026' })).toBeInTheDocument();
  });

  it('shows the errors of the list and of the stats separately', async () => {
    vi.mocked(api.fetchMasiReports).mockRejectedValue(new Error('reports down'));
    vi.mocked(api.fetchMasiStats).mockRejectedValue(
      new Error('a stats window covers at most 366 days'),
    );
    renderAt('/masi/reports', '/masi/reports', <MasiReports />);
    expect(await screen.findByText('reports down')).toBeInTheDocument();
    expect(await screen.findByText('a stats window covers at most 366 days')).toBeInTheDocument();
  });

  /** The list with the report page beside it: a page that names the report it was opened on. */
  function renderList() {
    function Opened() {
      return <div data-testid="opened">report {useParams().id}</div>;
    }
    return render(
      <MemoryRouter initialEntries={['/masi/reports']}>
        <Routes>
          <Route path="/masi/reports" element={<MasiReports />} />
          <Route path="/masi/reports/:id" element={<Opened />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('generates the report of the days asked, and opens it', async () => {
    vi.mocked(api.fetchMasiReports).mockResolvedValue([report]);
    vi.mocked(api.fetchMasiStats).mockResolvedValue(stats);
    vi.mocked(api.generateMasiPeriodReport).mockResolvedValue(periodReport);
    renderList();
    const form = await screen.findByRole('form', { name: 'A report for a period' });
    const user = userEvent.setup();
    const first = within(form).getByLabelText('First day');
    await user.clear(first);
    await user.type(first, '2026-09-01');
    const last = within(form).getByLabelText('Last day');
    await user.clear(last);
    await user.type(last, '2026-10-31');
    await user.click(within(form).getByRole('button', { name: 'Generate for this period' }));
    expect(api.generateMasiPeriodReport).toHaveBeenCalledWith('2026-09-01', '2026-10-31');
    expect(await screen.findByTestId('opened')).toHaveTextContent('report 7');
  });

  it("shows masi's refusal of a period in its own words, and stays", async () => {
    vi.mocked(api.fetchMasiReports).mockResolvedValue([report]);
    vi.mocked(api.fetchMasiStats).mockResolvedValue(stats);
    vi.mocked(api.generateMasiPeriodReport).mockRejectedValue(
      new Error(
        'a report covers 7 to 184 days, both ends inclusive; 2026-10-01 .. 2026-10-03 is 3',
      ),
    );
    renderList();
    const form = await screen.findByRole('form', { name: 'A report for a period' });
    await userEvent
      .setup()
      .click(within(form).getByRole('button', { name: 'Generate for this period' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'a report covers 7 to 184 days, both ends inclusive; 2026-10-01 .. 2026-10-03 is 3',
    );
    expect(screen.queryByTestId('opened')).not.toBeInTheDocument();
  });

  it('starts the period form at the last whole month, across a year end', () => {
    expect(lastMonth(new Date(2026, 11, 15, 12))).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(lastMonth(new Date(2027, 0, 3, 12))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('defaults to the last seven days', () => {
    expect(defaultRange(new Date('2026-09-19T01:00:00Z'))).toEqual({
      from: '2026-09-13',
      to: '2026-09-19',
    });
  });
});
