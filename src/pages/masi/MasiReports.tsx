import { useCallback, useEffect, useState } from 'react';
import { SortableHeader } from '../../components/SortableHeader';
import { sortRows, useUrlSort, type SortValue } from '../../components/sorting';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  fetchMasiReports,
  fetchMasiStats,
  fetchMasiStatsDaily,
  generateMasiPeriodReport,
  generateMasiReport,
  MasiReportSummary,
  MasiStats,
  MasiStatsDay,
} from '../../services/api';
import MasiNav from '../../components/MasiNav';
import LoadingButton from '../../components/LoadingButton';
import StatsPanel from './StatsPanel';
import { defaultRange, errorMessage, formatDateTime, lastMonth, periodLabel } from './format';
import MasiTable from '../../components/MasiTable';

/** Stored weekly, monthly and period reports, a period's asked for here, and live stats over any range of days. */
/** What each column of the reports list sorts by (ops plan 112): the period by where it starts. */
const REPORT_SORTS: Record<string, (r: MasiReportSummary) => SortValue> = {
  kind: (r) => r.kind,
  period: (r) => r.periodStart,
  generatedAt: (r) => r.generatedAt,
};

/**
 * A report of any period: its first and last day. masi decides what it takes (a week to half a year, ended 6 hours
 * before) and says why it refuses; the page shows its words, or opens the report (a period asked before returns the
 * one stored then).
 */
function PeriodForm() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState(lastMonth);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setRefused(null);
    try {
      const r = await generateMasiPeriodReport(period.from, period.to);
      void navigate(`/masi/reports/${r.id}`);
    } catch (e: unknown) {
      setRefused(errorMessage(e, 'The report could not be generated'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="masi-filters"
      aria-label="A report for a period"
      onSubmit={(e) => {
        e.preventDefault();
        void generate();
      }}
    >
      <label>
        First day{' '}
        <input
          type="date"
          required
          value={period.from}
          max={period.to}
          onChange={(e) => setPeriod({ ...period, from: e.target.value })}
        />
      </label>
      <label>
        Last day{' '}
        <input
          type="date"
          required
          value={period.to}
          min={period.from}
          onChange={(e) => setPeriod({ ...period, to: e.target.value })}
        />
      </label>
      <LoadingButton
        type="submit"
        className="status-badge action"
        loading={busy}
        label="Generate for this period"
      />
      {refused && (
        <div className="error" role="alert">
          {refused}
        </div>
      )}
    </form>
  );
}

export default function MasiReports() {
  const { sort, setSort } = useUrlSort('generatedAt,desc');
  const [params, setParams] = useSearchParams();
  const initial = defaultRange();
  const from = params.get('from') ?? initial.from;
  const to = params.get('to') ?? initial.to;
  const [reports, setReports] = useState<MasiReportSummary[] | null>(null);
  // the stats carry the range they answer: a range change shows "loading" without a reset in the effect
  const [loaded, setLoaded] = useState<{
    range: string;
    stats?: MasiStats;
    days?: MasiStatsDay[];
    error?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState({ from, to });

  const reload = useCallback(async (signal?: AbortSignal) => {
    setReports(await fetchMasiReports(undefined, signal));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        await reload(controller.signal);
      } catch (e: unknown) {
        if (!controller.signal.aborted) setError(errorMessage(e, 'Failed to load reports'));
      }
    })();
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const controller = new AbortController();
    const range = `${from}..${to}`;
    void (async () => {
      try {
        const [stats, days] = await Promise.all([
          fetchMasiStats(from, to, controller.signal),
          fetchMasiStatsDaily(from, to, controller.signal),
        ]);
        setLoaded({ range, stats, days });
      } catch (e: unknown) {
        if (!controller.signal.aborted)
          setLoaded({ range, error: errorMessage(e, 'Failed to load stats') });
      }
    })();
    return () => controller.abort();
  }, [from, to]);
  const current = loaded?.range === `${from}..${to}` ? loaded : null;

  async function generate(kind: 'WEEKLY' | 'MONTHLY') {
    setBusy(kind);
    setMessage(null);
    try {
      const r = await generateMasiReport(kind);
      await reload();
      setMessage(
        `${kind.toLowerCase()} report for ${periodLabel(r.periodStart, r.periodEnd)} ready`,
      );
    } catch (e: unknown) {
      setMessage(errorMessage(e, 'The report could not be generated'));
    } finally {
      setBusy(null);
    }
  }

  function apply() {
    const next = new URLSearchParams(params);
    next.set('from', draft.from);
    next.set('to', draft.to);
    setParams(next);
  }

  return (
    <div className="masi">
      <MasiNav />
      <div className="card">
        <div className="card-header">
          <span className="card-title">Reports</span>
          <span className="badge-group">
            <LoadingButton
              className="status-badge action"
              onClick={() => void generate('WEEKLY')}
              loading={busy === 'WEEKLY'}
              label="Generate last week"
            />
            <LoadingButton
              className="status-badge action"
              onClick={() => void generate('MONTHLY')}
              loading={busy === 'MONTHLY'}
              label="Generate last month"
            />
          </span>
        </div>
        <PeriodForm />
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {message && <div className="muted">{message}</div>}
        {!reports && !error && <div className="loading">Loading reports...</div>}
        {reports?.length === 0 && (
          <div className="empty-state">
            No reports yet: the first weekly one is written Monday 06:00.
          </div>
        )}
        {reports !== null && reports.length > 0 && (
          <MasiTable label="Reports" columns={['20%', '50%', '30%']} minWidth={520}>
            <thead>
              <tr>
                <SortableHeader column="kind" label="Kind" sort={sort} onSort={setSort} />
                <SortableHeader column="period" label="Period" sort={sort} onSort={setSort} />
                <SortableHeader
                  column="generatedAt"
                  label="Generated"
                  sort={sort}
                  onSort={setSort}
                />
              </tr>
            </thead>
            <tbody>
              {sortRows(reports, sort, REPORT_SORTS).map((r) => (
                <tr key={r.id}>
                  <td>{r.kind.toLowerCase()}</td>
                  <td>
                    <Link to={`/masi/reports/${r.id}`}>
                      {periodLabel(r.periodStart, r.periodEnd)}
                    </Link>
                  </td>
                  <td>{formatDateTime(r.generatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </MasiTable>
        )}
      </div>
      <div className="card">
        <div className="card-header">
          <span className="card-title">Live stats</span>
        </div>
        <form
          className="masi-filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <label>
            From{' '}
            <input
              type="date"
              value={draft.from}
              max={draft.to}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            To{' '}
            <input
              type="date"
              value={draft.to}
              min={draft.from}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <button type="submit" className="status-badge action">
            Show
          </button>
        </form>
        {current?.error && (
          <div className="error" role="alert">
            {current.error}
          </div>
        )}
        {!current && <div className="loading">Loading stats...</div>}
        {current?.stats && <StatsPanel stats={current.stats} days={current.days} />}
      </div>
    </div>
  );
}
