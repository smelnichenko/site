import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import MasiReportDetail from './MasiReportDetail';
import { renderAt } from './testUtils';
import { report } from './statsFixture';
import { assistant, periodReport } from './assistantFixture';
import type { MasiReport } from '../../services/api';

vi.mock('../../services/api', () => ({ fetchMasiReport: vi.fn(), mailMasiReportDigest: vi.fn() }));
const api = await import('../../services/api');

// recharts measures a container jsdom never lays out: each chart stands in as the series it draws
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

beforeEach(() => {
  vi.mocked(api.fetchMasiReport).mockReset();
});

async function open(r: MasiReport = periodReport) {
  vi.mocked(api.fetchMasiReport).mockResolvedValue(r);
  renderAt('/masi/reports/7', '/masi/reports/:id', <MasiReportDetail />);
  await screen.findByText(/period report|weekly report/);
}

const region = (name: string) => screen.getByRole('region', { name });
/** Read as words: the no-break space that ties a "·" to the part before it is a space. */
const words = (text: string | null) => (text ?? '').replace(/\s+/g, ' ');
/** A row of a table, read as its cells' words. */
const cells = (row: HTMLElement) =>
  [
    ...within(row).queryAllByRole('columnheader'),
    ...within(row).queryAllByRole('rowheader'),
    ...within(row).queryAllByRole('cell'),
  ].map((c) => words(c.textContent));
const rowOf = (inside: HTMLElement, name: string | RegExp) =>
  cells(within(inside).getByRole('row', { name }));

describe("the assistant's report of a period", () => {
  it('reads top to bottom as the approved layout, under the period it covers', async () => {
    await open();
    expect(screen.getByTestId('report-period')).toHaveTextContent(
      'Tue, 1 Sept 2026 – Sat, 31 Oct 2026 (61 days) · generated Sun 1 Nov, 08:00 · CV v11 (en) · times in Europe/Tallinn',
    );
    const sections = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(sections.slice(0, 8)).toEqual([
      'At a glance',
      'Dynamics',
      'Funnel',
      'Coming up',
      'Calls held in the period',
      'The market: this period against the one before',
      'Cost and your time',
      'Each application’s timeline, by month',
    ]);
  });

  it('shows a report stored before the assistant as it was', async () => {
    await open(report);
    expect(screen.queryByRole('heading', { name: 'At a glance' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-period')).not.toBeInTheDocument();
  });

  it('gives the period at a glance, and says what masi has no record of and why', async () => {
    await open();
    const glance = region('At a glance');
    expect(rowOf(glance, /Applications sent/)).toEqual(['Applications sent', '7']);
    expect(rowOf(glance, /Calls coming up/)).toEqual(['Calls coming up', '2']);
    expect(rowOf(glance, /Posting to application/)).toEqual([
      'Posting to application (median)',
      '21 h',
    ]);
    expect(within(glance).getByTestId('report-empty')).toHaveTextContent(
      'Applications through forms: masi keeps no record of this' +
        'Take-home tasks: masi keeps no record of this',
    );
  });

  it('goes month by month with the change, figures grouped by thousands', async () => {
    await open();
    const table = within(region('Dynamics')).getAllByRole('table')[0];
    expect(cells(within(table).getAllByRole('row')[0])).toEqual([
      '',
      '1 Sept – 30 Sept',
      '1 Oct – 31 Oct',
      'Change',
    ]);
    expect(rowOf(table, /^Calls held/)).toEqual(['Calls held', '2', '4', '+2']);
    expect(rowOf(table, /^Packages prepared/)).toEqual(['Packages prepared', '9', '6', '−3']);
    expect(rowOf(table, /^New jobs/)).toEqual(['New jobs', '1,240', '1,050', '−15%']);
    expect(rowOf(table, /^Jobs closed/)).toEqual(['Jobs closed', '980', '1,010', '+3%']);
    expect(rowOf(table, /^AI spend/)).toEqual(['AI spend', '$21.40', '$14.85', '']);
  });

  it('goes week by week, and charts the weeks', async () => {
    await open();
    const table = within(region('Dynamics')).getAllByRole('table')[1];
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(1 + 9);
    expect(cells(rows[1])).toEqual(['1 Sept – 6 Sept (part)', '1', '1', '0', '140', '6']);
    expect(cells(rows[9])).toEqual(['26 Oct – 31 Oct (part)', '0', '0', '1', '160', '2']);
    const activity = region('Your applications week by week');
    expect(activity).toHaveTextContent('series sent');
    expect(activity).toHaveTextContent('series replies');
    expect(activity).toHaveTextContent('series calls held');
    expect(region('Good matches week by week')).toHaveTextContent('series good matches');
  });

  it('says why a long period has no weeks, and draws none', async () => {
    await open({
      ...periodReport,
      assistant: {
        ...assistant,
        weeks: [],
        weeksLeftOut: 'LONGER_THAN_13_WEEKS',
        mine: { ...assistant.mine, weeks: [] },
      },
    });
    expect(screen.getByTestId('weeks-left-out')).toHaveTextContent(
      'By week is shown for a period of up to 13 weeks; this one is longer, so it has months only.',
    );
    expect(within(region('Dynamics')).getAllByRole('table')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Good matches week by week' })).toBeNull();
  });

  it('counts the funnel by month and in all', async () => {
    await open();
    const funnel = region('Funnel');
    expect(rowOf(funnel, /^Good matches/)).toEqual(['Good matches (70+)', '41', '23', '64']);
    expect(rowOf(funnel, /^New jobs found/)).toEqual(['New jobs found', '1,240', '1,050', '2,290']);
  });

  it('lists the calls to come and the calls held, each at its hour, in time order', async () => {
    await open();
    const coming = within(region('Coming up')).getAllByRole('row').slice(1).map(cells);
    // in time order, not the applications': the later application's call comes first
    expect(coming).toEqual([
      [
        'Thu 5 Nov, 10:00',
        'Saare Energy',
        'Platform Engineer (Kubernetes)',
        'interview, 120 min, Google Meet · Final round: system design',
      ],
      [
        'Fri 6 Nov, 11:00',
        'Northwind Systems',
        'Backend Engineer (Kotlin)',
        'call, 30 min, Microsoft Teams · Offer call',
      ],
    ]);
    const held = within(region('Calls held in the period')).getAllByRole('row').slice(1);
    expect(held.map((r) => cells(r)[0])).toEqual([
      'Tue 8 Sept, 11:00',
      'Wed 16 Sept, 10:00',
      'Thu 1 Oct, 13:00',
      'Tue 6 Oct, 14:00',
      'Wed 21 Oct, 10:00',
      'Tue 27 Oct, 10:30',
    ]);
  });

  it('sets the market against the period before, every board and like for like', async () => {
    await open();
    const market = region('The market: this period against the one before');
    const [all, like] = within(market).getAllByRole('table');
    expect(rowOf(all, /^Boards watched/)).toEqual(['Boards watched', '210', '615', '+193%']);
    expect(rowOf(all, /^Remote/)).toEqual([
      'Remote / hybrid / on-site, where stated',
      '28% / 26% / 47%',
      '32% / 18% / 50%',
      '',
    ]);
    expect(rowOf(all, /^Busiest/)[2]).toBe('CV Board 640, JobHub 410, Northwind careers 55');
    expect(rowOf(all, /^Stated salaries/)[1]).toBe('2,900–3,900 €/month (85 stated)');
    // a close is the job's, not a board's: like for like has none
    expect(within(like).queryByRole('row', { name: /^Jobs closed/ })).toBeNull();
    expect(rowOf(like, /^New jobs/)).toEqual(['New jobs', '1,010', '780', '−23%']);
    expect(within(market).getByTestId('runs-left-out')).toHaveTextContent(
      'The earlier window starts before masi’s run history (kept from Thu 16 Jul)',
    );
  });

  it('costs the period by purpose, the empty ones left out, and your calls by the hour', async () => {
    await open();
    const cost = region('Cost and your time');
    expect(rowOf(cost, /^AI, everything/)[1]).toBe('$36.25');
    expect(rowOf(cost, /score/)).toEqual(['… score', '$12.40']);
    expect(within(cost).queryByRole('row', { name: /translate/ })).toBeNull();
    expect(rowOf(cost, /^Calls and interviews/)).toEqual([
      'Calls and interviews you held',
      '6, 4 h 45 min',
    ]);
  });

  it("lists each application's months, its status as of each month's end", async () => {
    await open();
    const timelines = region('Each application’s timeline, by month');
    const sept = within(timelines).getByRole('region', { name: '1 Sept – 30 Sept' });
    const oct = within(timelines).getByRole('region', { name: '1 Oct – 31 Oct' });
    const names = (month: HTMLElement) =>
      within(month)
        .getAllByRole('article')
        .map((a) => a.getAttribute('aria-label')?.split('.')[0]);
    expect(names(sept)).toEqual(['1', '2', '3', '4', '5']);
    expect(names(oct)).toEqual(['2', '4', '5', '6', '7', '8']);

    const northwindSept = within(sept).getByRole('article', { name: /^2\. Northwind/ });
    expect(within(northwindSept).getByRole('heading')).toHaveTextContent(
      '2. Northwind Systems — Backend Engineer (Kotlin) · match 91 · Interview booked (Thu 1 Oct, 13:00)',
    );
    expect(northwindSept).toHaveTextContent('Continues next month.');
    expect(northwindSept).not.toHaveTextContent('Continued from');
    expect(northwindSept).toHaveTextContent('How sent: e-mail to anna.example@northwind.example');
    expect(northwindSept).toHaveTextContent(
      'Contact: Anna Example, anna.example@northwind.example',
    );
    // a booking made is dated when it was made, and says for when
    expect(northwindSept).toHaveTextContent(
      'Wed 23 Sept, 10:30 — Booked for Thu 1 Oct, 13:00: interview, 90 min, Google Meet · Technical interview',
    );

    const northwindOct = within(oct).getByRole('article', { name: /^2\. Northwind/ });
    expect(within(northwindOct).getByRole('heading')).toHaveTextContent('Offer (Tue 20 Oct)');
    expect(northwindOct).toHaveTextContent('Continued from last month.');
    expect(northwindOct).not.toHaveTextContent('Continues next month.');
    expect(northwindOct).toHaveTextContent(
      'Tue 20 Oct, 16:00 — Offer — Written offer, an answer by 9 Nov',
    );

    const harbor = within(sept).getByRole('article', { name: /^1\. Harbor/ });
    expect(harbor).toHaveTextContent('Continued from before the period.');
    expect(harbor).toHaveTextContent('Contact: none named on the posting');
    expect(within(harbor).getByRole('link')).toHaveAttribute(
      'href',
      'https://careers.harbor.example/jobs/1042',
    );
    expect(harbor).toHaveTextContent(
      'How sent: by you, the form at https://careers.harbor.example',
    );

    const kalev = within(sept).getByRole('article', { name: /^3\. Kalev/ });
    expect(within(kalev).getByRole('heading')).toHaveTextContent(
      'Sent (Tue 8 Sept), posting closed Fri 25 Sept',
    );
    expect(kalev).toHaveTextContent(
      'How sent: by you, the posting at https://www.cv.example/job/55120',
    );

    const tartu = within(oct).getByRole('article', { name: /^6\. Tartu/ });
    expect(within(tartu).getByRole('heading')).toHaveTextContent('· not scored ·');
    expect(tartu).toHaveTextContent('Contact: jobs@tartu-robotics.example');
  });

  it('sets the steps still to come in italics, and only those', async () => {
    await open();
    const saare = screen.getByRole('article', { name: /^7\. Saare/ });
    const italic = within(saare)
      .getAllByRole('emphasis')
      .map((e) => words(e.textContent));
    expect(italic).toEqual([
      'Thu 5 Nov, 10:00 — Planned: interview, 120 min, Google Meet · Final round: system design',
    ]);
  });

  it('says which applications a long timeline leaves out', async () => {
    await open({
      ...periodReport,
      assistant: {
        ...assistant,
        mine: {
          ...assistant.mine,
          timeline: { most: 200, leftOut: 12, applications: assistant.mine.timeline!.applications },
        },
      },
    });
    expect(screen.getByTestId('timeline-left-out')).toHaveTextContent(
      'The newest 8 are listed: applications 1–12, the first sent, are not.',
    );
  });

  it('draws no timeline for a report stored before the timelines', async () => {
    await open({
      ...periodReport,
      assistant: { ...assistant, mine: { ...assistant.mine, timeline: null } },
    });
    expect(
      screen.queryByRole('heading', { name: 'Each application’s timeline, by month' }),
    ).toBeNull();
    expect(screen.getByRole('heading', { name: 'Cost and your time' })).toBeInTheDocument();
  });
});
