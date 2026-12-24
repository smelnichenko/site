import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchMasiCompanies, MasiCompany, Paged } from '../../services/api';
import MasiNav from '../../components/MasiNav';
import { badgeClass, errorMessage, formatDate, pageParam } from './format';
import MasiTable from '../../components/MasiTable';
import { SortableHeader } from '../../components/SortableHeader';
import { useUrlSort } from '../../components/sorting';
import { isListDown, SEARCH_DOWN, useAddress } from './address';
import AddressFilter from './AddressFilter';
import RowPlaces from './RowPlaces';

const PAGE_SIZE = 50;

/** The company registry: name or registry-code search, status, and "hiring now" (an OPEN job exists). */
export default function MasiCompanies() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const { sort, setSort } = useUrlSort('lastSeenAt,desc');
  const status = params.get('status') ?? '';
  const address = useAddress();
  const hiring = params.get('hiring') === 'true';
  const pageNo = pageParam(params.get('page'));
  const [page, setPage] = useState<Paged<MasiCompany> | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Asked by place while masi's search by place is down: its line stands where the rows would. */
  const [down, setDown] = useState(false);

  const order = address.order(sort);
  const where = address.query;
  useEffect(() => {
    const controller = new AbortController();
    fetchMasiCompanies(
      {
        q: q || undefined,
        status: status || undefined,
        hiring,
        page: pageNo,
        size: PAGE_SIZE,
        sort: order,
        ...where,
      },
      controller.signal,
    )
      .then((p) => {
        setPage(p);
        setError(null);
        setDown(false);
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        const noSearch = isListDown(e, where);
        setDown(noSearch);
        if (noSearch) setPage(null);
        setError(noSearch ? null : errorMessage(e, 'Failed to load companies'));
      });
    return () => controller.abort();
  }, [q, status, hiring, pageNo, order, where]);

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page'); // a new filter starts at the first page; a page change keeps it
    setParams(next);
  }

  const total = page?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="masi">
      <MasiNav />
      <div className="card">
        <div className="card-header">
          <span className="card-title">Companies</span>
          <span className="muted">{page ? `${total} matching` : ''}</span>
        </div>
        <form
          className="form-row masi-filters"
          onSubmit={(e) => {
            e.preventDefault();
            const typed = new FormData(e.currentTarget).get('q');
            set('q', typeof typed === 'string' ? typed.trim() : '');
          }}
        >
          <input
            key={q}
            type="search"
            name="q"
            aria-label="Search name or registry code"
            placeholder="name or registry code…"
            defaultValue={q}
          />
          <AddressFilter address={address} />
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => set('status', e.target.value)}
          >
            <option value="">any status</option>
            <option value="ACTIVE">active</option>
            <option value="DORMANT">dormant</option>
          </select>
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={hiring}
              onChange={(e) => set('hiring', e.target.checked ? 'true' : '')}
            />{' '}
            hiring now
          </label>
          <button type="submit" className="btn-small">
            Search
          </button>
        </form>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {down && (
          <div className="empty-state" role="alert">
            {SEARCH_DOWN}
          </div>
        )}
        {!page && !error && !down && <div className="loading">Loading companies...</div>}
        {page?.content.length === 0 && <div className="empty-state">No companies match.</div>}
        {page && page.content.length > 0 && (
          <MasiTable
            label="Companies"
            columns={['28%', '12%', '24%', '12%', '12%', '12%']}
            minWidth={900}
          >
            <thead>
              <tr>
                <SortableHeader column="name" label="Name" sort={sort} onSort={setSort} />
                <SortableHeader
                  column="registryCode"
                  label="Registry code"
                  sort={sort}
                  onSort={setSort}
                />
                <SortableHeader column="location" label="Location" sort={sort} onSort={setSort} />
                <SortableHeader column="atsVendor" label="ATS" sort={sort} onSort={setSort} />
                <SortableHeader column="status" label="Status" sort={sort} onSort={setSort} />
                <SortableHeader
                  column="lastSeenAt"
                  label="Last seen"
                  sort={sort}
                  onSort={setSort}
                />
              </tr>
            </thead>
            <tbody>
              {page.content.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/masi/companies/${c.id}`}>{c.name}</Link>
                    {c.blacklisted && <span className="status-badge error"> blacklisted</span>}
                  </td>
                  <td>{c.registryCode ?? ''}</td>
                  <td>
                    <RowPlaces places={c.places} otherwise={c.hqCity} />
                  </td>
                  <td>{c.atsVendor ?? ''}</td>
                  <td>
                    <span className={badgeClass(c.status)}>{c.status.toLowerCase()}</span>
                  </td>
                  <td>{formatDate(c.lastSeenAt)}</td>
                </tr>
              ))}
            </tbody>
          </MasiTable>
        )}
        {pages > 1 && (
          <div className="pagination">
            <button
              type="button"
              className="btn-small"
              disabled={pageNo <= 0}
              onClick={() => set('page', String(pageNo - 1))}
            >
              Previous
            </button>
            <span className="pagination-info">
              page {pageNo + 1} of {pages}
            </span>
            <button
              type="button"
              className="btn-small"
              disabled={pageNo + 1 >= pages}
              onClick={() => set('page', String(pageNo + 1))}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
