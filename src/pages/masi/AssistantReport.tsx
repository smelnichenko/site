import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  MasiApplicationStage,
  MasiAssistantReport,
  MasiMarketSide,
  MasiReportBucket,
  MasiReportSteps,
  MasiTimelineApplication,
  MasiTimelineEvent,
  MasiTimelineGroup,
  MasiTimelineKind,
} from '../../services/api';
import MasiTable from '../../components/MasiTable';
import { KIND_WORDS } from './calendarWords';
import { formatUsd } from './format';
import { SEPARATOR } from './figureLinks';

/**
 * The assistant's report of a period, the caller's own part with everyone's figures, laid out as the approved prototype
 * (2026-12): at a glance, month by month and week by week, the funnel, the calls to come and held, the market, the cost,
 * then each application's timeline month by month. Every figure is masi's own; dates are absolute, in the report's zone.
 */

const FIRST = '#2a78d6';
const SECOND = '#eb6834';
const THIRD = '#1d9e75';
const INK = '#666';
const GRID = '#eee';

/** "Sun 18 Oct" (or "Sun 18 Oct 2026") for a calendar day YYYY-MM-DD: read at noon UTC, so no zone moves it. */
function day(d: string, year = false): string {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
  });
}

/** "18 Oct" for a calendar day. */
function short(d: string): string {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
}

/** "18 Oct – 16 Nov" for two calendar days, both inclusive. */
function span(from: string, to: string): string {
  return `${short(from)} – ${short(to)}`;
}

/** "Mon 19 Oct, 09:01" for an instant, on the report zone's wall clock. */
function when(iso: string, zone: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: zone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** "Mon 19 Oct" for an instant's day in the report's zone. */
function dateIn(iso: string, zone: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    timeZone: zone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** "14 h" under two days, "2.5 days" from there. */
function hours(h: number): string {
  return h < 48 ? `${Math.round(h)} h` : `${(h / 24).toFixed(1)} days`;
}

/** "+2", "−3", "0": the later minus the earlier. */
function change(later: number, earlier: number): string {
  const d = later - earlier;
  if (d > 0) return `+${d}`;
  return d < 0 ? `−${-d}` : '0';
}

/** "−37%" against the earlier window; "new" when there was none before. */
function percent(later: number, earlier: number): string {
  if (earlier === 0) return later === 0 ? '0%' : 'new';
  const p = Math.round(((later - earlier) / earlier) * 100);
  if (p > 0) return `+${p}%`;
  return p < 0 ? `−${-p}%` : '0%';
}

const EMPTY_FIGURES: Record<string, string> = {
  scored: 'Scored against your CV',
  prepared: 'Packages prepared',
  applied: 'Applications',
  sentByMail: 'Sent by masi’s mail',
  responses: 'Replies and other answers',
  callsHeld: 'Calls held',
  appliedThroughForms: 'Applications through forms',
  takeHomeTasks: 'Take-home tasks',
};

const EMPTY_REASONS: Record<string, string> = {
  NO_ACTIVE_CV: 'no active CV, so nothing was scored for you',
  NO_PACKAGES_PREPARED: 'masi prepared no package for you in the period',
  NO_APPLICATIONS_RECORDED: 'you recorded no application in the period',
  ASSISTANT_NOT_SENDING: 'sending is switched off here: masi mailed nothing, and could not',
  NO_PACKAGES_SENT: 'no package was mailed in the period',
  NO_RESPONSES_LOGGED: 'no reply, invitation, offer or rejection is in your log for the period',
  NO_CALLS_HELD: 'no call or interview of your calendar was held in the period',
  NOT_RECORDED_BY_MASI: 'masi keeps no record of this',
};

const STAGE_WORDS: Record<MasiApplicationStage, string> = {
  SENT: 'Sent',
  REPLIED: 'Replied',
  INVITED: 'Invited',
  CALL_BOOKED: 'Call booked',
  INTERVIEW_BOOKED: 'Interview booked',
  CALL_HELD: 'Call held',
  INTERVIEW_HELD: 'Interview held',
  OFFER: 'Offer',
  REJECTED: 'Rejected',
};

const EVENT_WORDS: Record<MasiTimelineKind, string> = {
  POSTING_APPEARED: 'Posting appeared',
  APPLIED: 'Applied',
  MESSAGE_RECEIVED: 'Message from the employer',
  MESSAGE_SENT: 'Message to the employer',
  INVITED: 'Invited to an interview',
  CALL_LOGGED: 'Call',
  BOOKED: 'Booked',
  HELD: 'Held',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
  NOT_MARKED: 'Not marked as held',
  PLANNED: 'Planned',
  OFFER: 'Offer',
  REJECTED: 'Rejection',
  NOTE: 'Note',
  POSTING_CLOSED: 'Posting closed',
  POSTING_REOPENED: 'Posting back up',
};

const MEDIUM_WORDS: Record<string, string> = {
  GOOGLE_MEET: 'Google Meet',
  MICROSOFT_TEAMS: 'Microsoft Teams',
  ZOOM: 'Zoom',
  PHONE: 'phone',
  OTHER: 'elsewhere',
};

/** "interview, 45 min, Microsoft Teams · Final round": what a booking was, never where (its location stays masi's). */
function bookingWords(b: NonNullable<MasiTimelineEvent['booking']>): string {
  const parts = [KIND_WORDS[b.kind]];
  if (b.minutes !== null) parts.push(`${b.minutes} min`);
  if (b.medium) parts.push(MEDIUM_WORDS[b.medium]);
  return parts.join(', ') + (b.title ? `${SEPARATOR}${b.title}` : '');
}

/** "1. Northwind — Backend Developer", or "a company not known" for a job of none. */
function jobName(a: MasiTimelineApplication): string {
  return `${a.company ?? 'a company not known'} — ${a.role ?? 'a role not known'}`;
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className="card masi-report" aria-label={title}>
      <div className="card-header">
        <h2 className="card-title">{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** A two-or-more-column table of figures: a label, then one cell per column, right-aligned. */
function Figures({
  label,
  head,
  rows,
}: Readonly<{ label: string; head: string[]; rows: Array<[string, ...ReactNode[]] | string> }>) {
  return (
    <MasiTable label={label} className="masi-report-figures">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={h || i} className={i === 0 ? undefined : 'masi-num'}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) =>
          // a string alone is a row naming the group of rows under it
          typeof r === 'string' ? (
            <tr key={r} className="masi-report-group">
              <th colSpan={head.length} scope="colgroup">
                {r}
              </th>
            </tr>
          ) : (
            <tr key={r[0]}>
              <th scope="row">{r[0]}</th>
              {r.slice(1).map((cell, i) => (
                // positional: the columns are the header's
                <td key={i} className="masi-num">
                  {typeof cell === 'number' ? cell.toLocaleString('en-GB') : cell}
                </td>
              ))}
            </tr>
          ),
        )}
      </tbody>
    </MasiTable>
  );
}

function Glance({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const g = a.mine.glance;
  const empty = Object.entries(a.mine.empty);
  return (
    <Section title="At a glance">
      <Figures
        label="At a glance"
        head={['', 'This period']}
        rows={[
          ['Applications sent', g.applied],
          ['… sent by masi’s mail', g.sentByMail],
          ['Replies', g.replies],
          ['Interview invitations', g.interviewInvitations],
          ['Calls held', g.callsHeld],
          ['Calls coming up', g.callsComingUp],
          ['Rejections', g.rejections],
          ['Offers', g.offers],
          [
            'Posting to application (median)',
            g.postingToApplicationMedianHours === null
              ? '—'
              : hours(g.postingToApplicationMedianHours),
          ],
        ]}
      />
      {empty.length > 0 && (
        <ul className="muted masi-report-notes" data-testid="report-empty">
          {empty.map(([figure, reason]) => (
            <li key={figure}>
              {EMPTY_FIGURES[figure] ?? figure}: {EMPTY_REASONS[reason] ?? reason}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** The bucket's column header: its days, "(part)" when the period's ends cut it. */
function bucketHead(b: MasiReportBucket): string {
  return `${span(b.from, b.to)}${b.partial ? ' (part)' : ''}`;
}

function ByMonth({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const months = a.months;
  const mine = a.mine.months;
  const two = months.length >= 2;
  /** a row of the caller's steps, with the last month's change against the one before */
  const steps = (
    label: string,
    key: keyof Omit<MasiReportSteps, 'from'>,
  ): [string, ...ReactNode[]] => [
    label,
    ...mine.map((m) => m[key]),
    ...(two ? [change(mine[mine.length - 1][key], mine[mine.length - 2][key])] : []),
  ];
  const market = (
    label: string,
    key: 'newJobs' | 'newListings' | 'closedJobs' | 'repostedJobs',
  ): [string, ...ReactNode[]] => [
    label,
    ...months.map((m) => m[key]),
    ...(two ? [percent(months[months.length - 1][key], months[months.length - 2][key])] : []),
  ];
  return (
    <>
      <Figures
        label="By month"
        head={['', ...months.map(bucketHead), ...(two ? ['Change'] : [])]}
        rows={[
          'Your applications',
          steps('Packages prepared', 'prepared'),
          steps('Applications sent', 'applied'),
          steps('… sent by masi’s mail', 'sentByMail'),
          steps('Replies', 'replies'),
          steps('Interview invitations', 'interviewInvitations'),
          steps('Calls held', 'callsHeld'),
          steps('Rejections', 'rejections'),
          steps('Offers', 'offers'),
          'The market, every board watched',
          market('New jobs', 'newJobs'),
          market('New listings', 'newListings'),
          market('Jobs closed', 'closedJobs'),
          market('Jobs that came back after closing', 'repostedJobs'),
          steps('Scored against your CV', 'scored'),
          steps(`Good matches (${a.goodMatchFrom}+)`, 'goodMatches'),
          ['AI spend', ...months.map((m) => formatUsd(m.aiUsd)), ...(two ? [''] : [])],
        ]}
      />
      <ul className="muted masi-report-notes">
        <li>Each event counts in the month it happened.</li>
        {two && <li>Change: the last month against the one before.</li>}
        {months.some((m) => m.partial) && (
          <li>A month marked “part” is cut by the period’s first or last day.</li>
        )}
      </ul>
    </>
  );
}

/** A week's tick: its first day, and the new jobs found in it on a second line. */
function weekTick(weeks: MasiReportBucket[]) {
  return function WeekTick(props: { x?: number | string; y?: number | string; index?: number }) {
    const w = props.index === undefined ? undefined : weeks[props.index];
    if (!w || props.x === undefined || props.y === undefined) return null;
    return (
      <text
        x={Number(props.x)}
        y={Number(props.y) + 12}
        textAnchor="middle"
        fill={INK}
        fontSize={12}
      >
        {short(w.from)}
        <tspan x={Number(props.x)} dy={15}>
          {w.newJobs} new
        </tspan>
      </text>
    );
  };
}

/** A legend's name in ink, the mark beside it in the series' colour (as DailyCharts). */
function legendName(value: string) {
  return <span style={{ color: INK }}>{value}</span>;
}

function WeekCharts({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const rows = a.weeks.map((w, i) => ({
    week: w.from,
    applied: a.mine.weeks[i]?.applied ?? 0,
    replies: a.mine.weeks[i]?.replies ?? 0,
    callsHeld: a.mine.weeks[i]?.callsHeld ?? 0,
    goodMatches: a.mine.weeks[i]?.goodMatches ?? 0,
  }));
  const axis = (
    <YAxis
      allowDecimals={false}
      tick={{ fontSize: 12, fill: INK }}
      width={40}
      domain={[0, 'auto']}
    />
  );
  return (
    // one under the other, each the card's width: every week's tick, and its new jobs, has room
    <div className="grid masi-report-charts">
      <section className="masi-daily" aria-label="Your applications week by week">
        <div className="card-title">Your applications week by week</div>
        <div className="masi-daily-chart" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis
                dataKey="week"
                tick={weekTick(a.weeks)}
                height={36}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              {axis}
              <Tooltip />
              {/* eslint-disable-next-line sonarjs/deprecation -- as DailyCharts: `position` moves the legend */}
              <Legend verticalAlign="top" height={28} itemSorter={null} formatter={legendName} />
              <Bar dataKey="applied" name="sent" fill={FIRST} isAnimationActive={false} />
              <Bar dataKey="replies" name="replies" fill={SECOND} isAnimationActive={false} />
              <Bar dataKey="callsHeld" name="calls held" fill={THIRD} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="masi-daily" aria-label="Good matches week by week">
        <div className="card-title">
          Good matches ({a.goodMatchFrom}+) week by week, new jobs under each week
        </div>
        <div className="masi-daily-chart" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis
                dataKey="week"
                tick={weekTick(a.weeks)}
                height={36}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              {axis}
              <Tooltip />
              <Bar
                dataKey="goodMatches"
                name="good matches"
                fill={FIRST}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

function ByWeek({ a }: Readonly<{ a: MasiAssistantReport }>) {
  if (a.weeks.length === 0) {
    return (
      <p className="muted" data-testid="weeks-left-out">
        {a.weeksLeftOut === 'LONGER_THAN_13_WEEKS'
          ? 'By week is shown for a period of up to 13 weeks; this one is longer, so it has months only.'
          : 'No weeks in this report.'}
      </p>
    );
  }
  return (
    <>
      <Figures
        label="By week"
        head={[
          'Week',
          'Sent',
          'Replies',
          'Calls held',
          'New jobs',
          `Good matches (${a.goodMatchFrom}+)`,
        ]}
        rows={a.weeks.map((w, i) => {
          const m = a.mine.weeks[i];
          return [
            `${span(w.from, w.to)}${w.partial ? ' (part)' : ''}`,
            m?.applied ?? 0,
            m?.replies ?? 0,
            m?.callsHeld ?? 0,
            w.newJobs,
            m?.goodMatches ?? 0,
          ];
        })}
      />
      <WeekCharts a={a} />
    </>
  );
}

function Funnel({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const f = a.mine.funnel;
  const m = a.mine.months;
  const row = (
    label: string,
    each: (i: number) => number,
    total: number,
  ): [string, ...ReactNode[]] => [label, ...a.months.map((_, i) => each(i)), total];
  return (
    <Section title="Funnel">
      <Figures
        label="Funnel"
        head={['Step', ...a.months.map(bucketHead), 'Total']}
        rows={[
          row('New jobs found', (i) => a.months[i].newJobs, f.newJobs),
          row('Scored against your CV', (i) => m[i]?.scored ?? 0, f.scored),
          row(`Good matches (${a.goodMatchFrom}+)`, (i) => m[i]?.goodMatches ?? 0, f.goodMatches),
          row('Applied', (i) => m[i]?.applied ?? 0, f.applied),
          row('Replies', (i) => m[i]?.replies ?? 0, f.replies),
          row(
            'Invited to interview',
            (i) => m[i]?.interviewInvitations ?? 0,
            f.interviewInvitations,
          ),
          row('Offers', (i) => m[i]?.offers ?? 0, f.offers),
        ]}
      />
    </Section>
  );
}

/** Every event of the timeline with its application, in time order, the ones `keep` picks. */
function eventsOf(a: MasiAssistantReport, keep: (e: MasiTimelineEvent) => boolean) {
  const out: Array<{ app: MasiTimelineApplication; event: MasiTimelineEvent }> = [];
  for (const app of a.mine.timeline?.applications ?? []) {
    for (const g of app.groups) {
      for (const event of g.events) if (keep(event)) out.push({ app, event });
    }
  }
  return out.sort((x, y) => eventTime(x.event).localeCompare(eventTime(y.event)));
}

/** A call's or interview's event is when it starts; any other, when it happened. */
function eventTime(e: MasiTimelineEvent): string {
  return e.booking?.startsAt ?? e.at;
}

function Calls({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const coming = eventsOf(a, (e) => e.planned);
  const held = eventsOf(a, (e) => e.kind === 'HELD');
  const table = (label: string, rows: typeof coming) => (
    <MasiTable label={label}>
      <thead>
        <tr>
          <th>When</th>
          <th>Company</th>
          <th>Role</th>
          <th>What</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ app, event }) => (
          <tr key={`${app.number}-${eventTime(event)}-${event.kind}`}>
            <td>{when(eventTime(event), a.zone)}</td>
            <td>{app.company ?? 'a company not known'}</td>
            <td>{app.role ?? '—'}</td>
            <td>{event.booking ? bookingWords(event.booking) : EVENT_WORDS[event.kind]}</td>
          </tr>
        ))}
      </tbody>
    </MasiTable>
  );
  return (
    <>
      <Section title="Coming up">
        {coming.length === 0 ? (
          <p className="muted">Nothing booked to come.</p>
        ) : (
          table('Coming up', coming)
        )}
      </Section>
      <Section title="Calls held in the period">
        {held.length === 0 ? (
          <p className="muted">No call or interview was held in the period.</p>
        ) : (
          table('Calls held in the period', held)
        )}
      </Section>
    </>
  );
}

/** "54% / 21% / 25%" of the jobs stating remote, hybrid or on-site. */
function remoteMix(s: MasiMarketSide): string {
  const r = s.remote.REMOTE ?? 0;
  const h = s.remote.HYBRID ?? 0;
  const o = s.remote.ON_SITE ?? 0;
  const all = r + h + o;
  if (all === 0) return '—';
  const p = (n: number) => `${Math.round((n / all) * 100)}%`;
  return `${p(r)} / ${p(h)} / ${p(o)}`;
}

function marketRows(prev: MasiMarketSide, cur: MasiMarketSide): Array<[string, ...ReactNode[]]> {
  const rows: Array<[string, ...ReactNode[]]> = [
    ['Boards watched', prev.boards, cur.boards, percent(cur.boards, prev.boards)],
    ['New jobs', prev.newJobs, cur.newJobs, percent(cur.newJobs, prev.newJobs)],
    ['New listings', prev.newListings, cur.newListings, percent(cur.newListings, prev.newListings)],
  ];
  if (prev.closedJobs !== null && cur.closedJobs !== null) {
    rows.push([
      'Jobs closed',
      prev.closedJobs,
      cur.closedJobs,
      percent(cur.closedJobs, prev.closedJobs),
    ]);
  }
  if (prev.repostedJobs !== null && cur.repostedJobs !== null) {
    rows.push([
      'Jobs that came back after closing',
      prev.repostedJobs,
      cur.repostedJobs,
      percent(cur.repostedJobs, prev.repostedJobs),
    ]);
  }
  const life = (s: MasiMarketSide) =>
    s.medianListingLifetimeHours === null ? '—' : hours(s.medianListingLifetimeHours);
  const senior = (s: MasiMarketSide) =>
    s.seniorityStated === 0 ? '—' : `${Math.round((s.seniorAndAbove / s.seniorityStated) * 100)}%`;
  const salary = (s: MasiMarketSide) =>
    s.salaryMedianLow === null || s.salaryMedianHigh === null
      ? '—'
      : `${s.salaryMedianLow.toLocaleString('en-GB')}–${s.salaryMedianHigh.toLocaleString('en-GB')} €/month (${s.salaryPosted} stated)`;
  const busiest = (s: MasiMarketSide) =>
    s.busiest.map((b) => `${b.name} ${b.newListings}`).join(', ') || '—';
  const skills = (s: MasiMarketSide) => s.topSkills.join(', ') || '—';
  rows.push(
    ['How long a listing stays up (median)', life(prev), life(cur), ''],
    ['Remote / hybrid / on-site, where stated', remoteMix(prev), remoteMix(cur), ''],
    ['Senior and above, where stated', senior(prev), senior(cur), ''],
    ['Stated salaries (medians of the ends)', salary(prev), salary(cur), ''],
    ['Busiest boards', busiest(prev), busiest(cur), ''],
    ['Most asked-for skills', skills(prev), skills(cur), ''],
  );
  return rows;
}

function Market({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const m = a.market;
  return (
    <Section title="The market: this period against the one before">
      <h3 className="masi-subtitle">Every board watched</h3>
      <Figures
        label="The market, every board"
        head={[
          '',
          span(m.previous.from, m.previous.to),
          span(m.current.from, m.current.to),
          'Change',
        ]}
        rows={marketRows(m.previous, m.current)}
      />
      <h3 className="masi-subtitle">
        The same {m.likeBoards} boards, like for like (
        {span(m.likePrevious.from, m.likePrevious.to)} against{' '}
        {span(m.likeCurrent.from, m.likeCurrent.to)})
      </h3>
      <Figures
        label="The market, like for like"
        head={[
          '',
          span(m.likePrevious.from, m.likePrevious.to),
          span(m.likeCurrent.from, m.likeCurrent.to),
          'Change',
        ]}
        rows={marketRows(m.likePrevious, m.likeCurrent)}
      />
      <ul className="muted masi-report-notes">
        <li>
          Like for like: only the boards watched in both periods, each board’s first day left out
          (its first sweep finds what was already posted).
        </li>
        {m.runsLeftOut === 'A_WINDOW_BEFORE_RUN_HISTORY' && (
          <li data-testid="runs-left-out">
            The earlier window starts before masi’s run history
            {m.runHistoryFrom ? ` (kept from ${dateIn(m.runHistoryFrom, a.zone)})` : ''}: a board
            counts as watched in either window only by a new listing.
          </li>
        )}
      </ul>
    </Section>
  );
}

/** "4 h 30 min". */
function duration(minutes: number): string {
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function Cost({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const held = eventsOf(a, (e) => e.kind === 'HELD');
  const minutes = held.reduce((n, { event }) => n + (event.booking?.minutes ?? 0), 0);
  const purposes = Object.entries(a.aiCost.byPurpose).filter(([, usd]) => usd > 0);
  return (
    <Section title="Cost and your time">
      <Figures
        label="Cost and your time"
        head={['', 'This period']}
        rows={[
          ['AI, everything masi did in the period', formatUsd(a.aiCost.totalUsd)],
          ...purposes.map(([p, usd]): [string, ReactNode] => [
            `… ${p.toLowerCase()}`,
            formatUsd(usd),
          ]),
          ['Applications you sent', a.mine.glance.applied],
          [
            'Calls and interviews you held',
            minutes > 0 ? `${held.length}, ${duration(minutes)}` : held.length,
          ],
        ]}
      />
    </Section>
  );
}

/** "How sent": masi's mail to the address the posting published, or applied by hand where the posting said to. */
function howSent(app: MasiTimelineApplication): ReactNode {
  const h = app.how;
  if (h.kind === 'EMAIL') return <>e-mail to {h.address ?? 'the address the posting published'}</>;
  const url = h.applyUrl ?? h.postingUrl;
  return url ? (
    <>
      by you, {h.applyUrl ? 'the form at' : 'the posting at'}{' '}
      <a href={url} target="_blank" rel="noopener noreferrer">
        {url}
      </a>
    </>
  ) : (
    <>by you; the posting gave no link</>
  );
}

function contactWords(app: MasiTimelineApplication): string {
  const c = app.contact;
  if (!c.named) return 'none named on the posting';
  return [c.name, c.email].filter(Boolean).join(', ') || 'named on the posting, no name given';
}

function statusWords(g: MasiTimelineGroup, zone: string): string {
  const s = g.status;
  // a booked call or interview is said with its hour, anything else by its day
  const booked = s.stage.endsWith('_BOOKED');
  let at = '';
  if (s.at) at = ` (${booked ? when(s.at, zone) : dateIn(s.at, zone)})`;
  const closed = s.postingClosedAt ? `, posting closed ${dateIn(s.postingClosedAt, zone)}` : '';
  return `${STAGE_WORDS[s.stage]}${at}${closed}`;
}

function eventWords(e: MasiTimelineEvent, zone: string): string {
  let what = EVENT_WORDS[e.kind];
  // a booking made is dated when it was made, and says for when; any other booking's event is at its hour
  if (e.booking && e.kind === 'BOOKED') {
    what = `${what} for ${when(e.booking.startsAt, zone)}: ${bookingWords(e.booking)}`;
  } else if (e.booking) {
    what = `${what}: ${bookingWords(e.booking)}`;
  }
  return e.note ? `${what} — ${e.note}` : what;
}

function ApplicationMonth({
  app,
  group,
  zone,
}: Readonly<{ app: MasiTimelineApplication; group: MasiTimelineGroup; zone: string }>) {
  return (
    <article className="masi-report-application" aria-label={`${app.number}. ${jobName(app)}`}>
      <h4 className="masi-report-application-head">
        <strong>
          {app.number}. {jobName(app)}
        </strong>
        {SEPARATOR}
        {app.matchScore === null ? 'not scored' : `match ${app.matchScore}`}
        {SEPARATOR}
        <strong>{statusWords(group, zone)}</strong>
      </h4>
      {group.continuedFromPrevious && (
        <p className="muted">
          {group.month === 0 ? 'Continued from before the period.' : 'Continued from last month.'}
        </p>
      )}
      <ul className="masi-report-events">
        <li>How sent: {howSent(app)}</li>
        <li>Contact: {contactWords(app)}</li>
        {group.events.map((e) => (
          <li key={`${e.at}-${e.kind}`}>
            {e.planned ? (
              <em>
                {when(e.at, zone)} — {eventWords(e, zone)}
              </em>
            ) : (
              <>
                {when(e.at, zone)} — {eventWords(e, zone)}
              </>
            )}
          </li>
        ))}
      </ul>
      {app.eventsLeftOut > 0 && group === app.groups[0] && (
        <p className="muted">{app.eventsLeftOut} earlier events are not listed.</p>
      )}
      {group.continuesNext && <p className="muted">Continues next month.</p>}
    </article>
  );
}

function Timelines({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const t = a.mine.timeline;
  if (!t) return null;
  return (
    <Section title="Each application’s timeline, by month">
      {t.applications.length === 0 && (
        <p className="muted">No application of yours has anything in this period.</p>
      )}
      {t.leftOut > 0 && (
        <p className="muted" data-testid="timeline-left-out">
          The newest {t.applications.length} are listed: applications 1–{t.leftOut}, the first sent,
          are not.
        </p>
      )}
      {a.months.map((month, i) => {
        const here = t.applications.flatMap((app) =>
          app.groups.filter((g) => g.month === i).map((group) => ({ app, group })),
        );
        if (here.length === 0) return null;
        return (
          <section
            key={month.from}
            className="masi-report-month"
            aria-label={span(month.from, month.to)}
          >
            <h3 className="masi-subtitle">
              {span(month.from, month.to)} {month.to.slice(0, 4)}
            </h3>
            {here.map(({ app, group }) => (
              <ApplicationMonth key={app.packageId} app={app} group={group} zone={a.zone} />
            ))}
          </section>
        );
      })}
    </Section>
  );
}

/** The period's header line: its days, when it was written, the CV it was scored against, the zone its times are in. */
export function ReportPeriod({ a }: Readonly<{ a: MasiAssistantReport }>) {
  const cv = a.mine.cv;
  return (
    <p className="muted" data-testid="report-period">
      {day(a.from, true)} – {day(a.to, true)} ({a.days} days){SEPARATOR}generated{' '}
      {when(a.generatedAt, a.zone)}
      {SEPARATOR}
      {cv ? `CV v${cv.version} (${cv.language})` : 'no active CV'}
      {SEPARATOR}times in {a.zone}
    </p>
  );
}

export default function AssistantReport({ a }: Readonly<{ a: MasiAssistantReport }>) {
  return (
    <>
      <Glance a={a} />
      <Section title="Dynamics">
        <h3 className="masi-subtitle">By month</h3>
        <ByMonth a={a} />
        <h3 className="masi-subtitle">By week</h3>
        <ByWeek a={a} />
      </Section>
      <Funnel a={a} />
      <Calls a={a} />
      <Market a={a} />
      <Cost a={a} />
      <Timelines a={a} />
    </>
  );
}
