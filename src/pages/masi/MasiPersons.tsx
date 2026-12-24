import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchMasiPersons, MasiPerson, Paged, patchMasiPerson } from '../../services/api';
import MasiNav from '../../components/MasiNav';
import LoadingButton from '../../components/LoadingButton';
import MasiTable from '../../components/MasiTable';
import PictureLightbox, { ViewerPicture } from './PictureLightbox';
import { errorMessage, formatDateTime, pageParam } from './format';
import { firstPictures } from './firstPictures';
import { byCompany, rolesText } from './people';
import { SortableHeader } from '../../components/SortableHeader';
import { useUrlSort } from '../../components/sorting';
import { isListDown, SEARCH_DOWN, useAddress } from './address';
import AddressFilter from './AddressFilter';
import RowPlaces from './RowPlaces';

const PAGE_SIZE = 50;

/**
 * The people behind the postings, across companies: who posted, who represents, who the operator spoke to. Search
 * finds a name or an address; the agency filter keeps those tied to a company that places people at others.
 */
export default function MasiPersons() {
  const [params, setParams] = useSearchParams();
  const pageNo = pageParam(params.get('page'));
  const q = params.get('q') ?? '';
  const { sort, setSort } = useUrlSort('id,desc');
  const address = useAddress();
  const agencyOnly = params.get('agency') === 'true';
  const companyParam = params.get('company');
  const company = companyParam ? Number(companyParam) : undefined;
  const [typed, setTyped] = useState(q);
  const [page, setPage] = useState<Paged<MasiPerson> | null>(null);
  const [pictures, setPictures] = useState<Map<number, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  /** Asked by place while masi's search by place is down: its line stands where the rows would. */
  const [down, setDown] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{ pictures: ViewerPicture[]; index: number } | null>(null);

  const order = address.order(sort);
  const where = address.query;
  useEffect(() => {
    const controller = new AbortController();
    fetchMasiPersons(
      {
        q: q || undefined,
        company,
        agency: agencyOnly ? true : undefined,
        page: pageNo,
        size: PAGE_SIZE,
        sort: order,
        ...where,
      },
      controller.signal,
    )
      .then(async (p) => {
        setPage(p);
        setError(null);
        setDown(false);
        const contactIds = p.content
          .map((person) => person.ties.find((t) => t.contactId != null)?.contactId)
          .filter((id): id is number => id != null);
        setPictures(await firstPictures(contactIds, controller.signal));
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        const noSearch = isListDown(e, where);
        setDown(noSearch);
        if (noSearch) setPage(null);
        setError(noSearch ? null : errorMessage(e, 'Failed to load people'));
      });
    return () => controller.abort();
  }, [q, company, agencyOnly, pageNo, order, where]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    next.delete('page'); // a new question starts on its first page
    setParams(next);
  }

  function goTo(n: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(n));
    setParams(next);
  }

  async function toggle(p: MasiPerson) {
    setBusyId(p.id);
    try {
      const next = await patchMasiPerson(p.id, { doNotContact: !p.doNotContact });
      setPage((cur) =>
        cur ? { ...cur, content: cur.content.map((x) => (x.id === next.id ? next : x)) } : cur,
      );
    } catch (e: unknown) {
      setError(errorMessage(e, 'Saving the person failed'));
    } finally {
      setBusyId(null);
    }
  }

  const total = page?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="masi">
      <MasiNav />
      <div className="card">
        <div className="card-header">
          <span className="card-title">People</span>
          <span className="muted">{page ? `${total}` : ''}</span>
        </div>
        <form
          className="masi-filters"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParam('q', typed.trim());
          }}
        >
          <label htmlFor="person-q">Name or address</label>
          <input
            id="person-q"
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button type="submit" className="btn-small">
            Search
          </button>
          <label htmlFor="person-place">Place</label>
          <AddressFilter address={address} id="person-place" />
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={agencyOnly}
              onChange={(e) => setParam('agency', e.target.checked ? 'true' : null)}
            />{' '}
            at agencies only
          </label>
          {company !== undefined && (
            <button type="button" className="btn-small" onClick={() => setParam('company', null)}>
              All companies
            </button>
          )}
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
        {!page && !error && !down && <div className="loading">Loading people...</div>}
        {page?.content.length === 0 && <div className="empty-state">Nobody matches.</div>}
        {page && page.content.length > 0 && (
          <MasiTable
            label="People"
            columns={['20%', '18%', '18%', '18%', '12%', '14%']}
            minWidth={1000}
          >
            <thead>
              <tr>
                <SortableHeader column="nameNorm" label="Name" sort={sort} onSort={setSort} />
                <SortableHeader column="emailNorm" label="Address" sort={sort} onSort={setSort} />
                <SortableHeader column="companies" label="Companies" sort={sort} onSort={setSort} />
                <SortableHeader column="location" label="Location" sort={sort} onSort={setSort} />
                <SortableHeader column="lastSeenAt" label="Seen" sort={sort} onSort={setSort} />
                <SortableHeader
                  column="doNotContact"
                  label="Contact?"
                  sort={sort}
                  onSort={setSort}
                />
              </tr>
            </thead>
            <tbody>
              {page.content.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="picture-thumb">
                        {(() => {
                          const url = p.ties
                            .map((t) => t.contactId)
                            .filter((id): id is number => id != null)
                            .map((id) => pictures.get(id))
                            .find((x) => x != null);
                          const all = p.ties
                            .map((t) =>
                              t.contactId != null && pictures.get(t.contactId)
                                ? {
                                    url: pictures.get(t.contactId) as string,
                                    alt: p.name ?? 'person',
                                  }
                                : null,
                            )
                            .filter((x): x is ViewerPicture => x != null);
                          return url ? (
                            <button
                              type="button"
                              className="picture-thumb"
                              aria-label={`Open the picture of ${p.name ?? 'this person'}`}
                              onClick={() => {
                                const index = Math.max(
                                  0,
                                  all.findIndex((x) => x.url === url),
                                );
                                setViewer({ pictures: all, index });
                              }}
                            >
                              <img
                                src={url}
                                alt=""
                                data-testid={`avatar-${p.id}`}
                                style={{
                                  width: 32,
                                  height: 32,
                                  objectFit: 'cover',
                                  borderRadius: '50%',
                                  cursor: 'zoom-in',
                                }}
                              />
                            </button>
                          ) : (
                            // a name with no face keeps the same indent, so the names stay in one line
                            <span style={{ display: 'inline-block', width: 32, height: 32 }} />
                          );
                        })()}
                      </span>
                      <span>
                        <Link to={`/masi/persons/${p.id}`}>{p.name ?? 'unnamed'}</Link>
                        {p.title && <div className="muted">{p.title}</div>}
                      </span>
                    </span>
                  </td>
                  <td>{p.email ?? ''}</td>
                  <td>
                    {byCompany(p.ties)
                      // A to Z, as the Companies column sorts by the first of them
                      .sort((a, b) =>
                        a.companyName.localeCompare(b.companyName, undefined, {
                          sensitivity: 'base',
                        }),
                      )
                      .map((c) => (
                        <div key={c.companyId}>
                          <Link to={`/masi/companies/${c.companyId}`}>{c.companyName}</Link>
                          {c.agency && <span className="masi-tag">agency</span>}{' '}
                          <span className="muted">{rolesText(c.roles)}</span>
                        </div>
                      ))}
                  </td>
                  <td>
                    <RowPlaces places={p.places} />
                  </td>
                  <td>{formatDateTime(p.lastSeenAt)}</td>
                  <td>
                    <LoadingButton
                      className={p.doNotContact ? 'status-badge error' : 'status-badge success'}
                      onClick={() => void toggle(p)}
                      loading={busyId === p.id}
                      label={p.doNotContact ? 'do not contact' : 'ok to contact'}
                    />
                  </td>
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
              onClick={() => goTo(pageNo - 1)}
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
              onClick={() => goTo(pageNo + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
      {viewer && (
        <PictureLightbox
          pictures={viewer.pictures}
          index={viewer.index}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}
