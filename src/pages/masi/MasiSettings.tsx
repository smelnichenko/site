import { useEffect, useId, useState } from 'react';
import {
  fetchMasiScope,
  saveMasiScope,
  type MasiRemoteChoice,
  type MasiScope,
} from '../../services/api';
import MasiNav from '../../components/MasiNav';
import { errorMessage, noteClass } from './format';

const REMOTE: ReadonlyArray<{ value: MasiRemoteChoice; label: string }> = [
  { value: 'ALSO', label: 'Yes, together with on-site jobs' },
  { value: 'ONLY', label: 'Only remote jobs' },
  { value: 'OFF', label: 'No remote jobs' },
];

/** What the form holds until it is saved: whether every country counts, those picked, and the remote choice. */
interface Draft {
  every: boolean;
  picked: string[];
  remote: MasiRemoteChoice;
}

function draftOf(s: MasiScope): Draft {
  return { every: s.jobsFollowList, picked: s.jobCountries, remote: s.remote };
}

/** The countries on in the order of their names: masi answers them in code order, where Germany (DE) is before Estonia. */
function byName(countries: MasiScope['available']): MasiScope['available'] {
  return [...countries].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The user's own countries: which jobs their list shows and the AI matches to their CV. Every country masi collects for,
 * one turned on later included, or those they pick; and whether jobs done remotely count. The lists of companies and
 * people have countries of their own in masi: this page leaves those as they are.
 */
export default function MasiSettings() {
  const [scope, setScope] = useState<MasiScope | null>(null);
  const [draft, setDraft] = useState<Draft>({ every: true, picked: [], remote: 'ALSO' });
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [saving, setSaving] = useState(false);
  const ids = useId();

  useEffect(() => {
    const controller = new AbortController();
    fetchMasiScope(controller.signal)
      .then((s) => {
        setScope(s);
        setDraft(draftOf(s));
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(e, 'Failed to load your countries'));
      });
    return () => controller.abort();
  }, []);

  function change(next: Partial<Draft>) {
    setDraft({ ...draft, ...next });
    setSaid('');
    setError(null);
  }

  async function save(s: MasiScope) {
    if (saving) return;
    if (!draft.every && draft.picked.length === 0) {
      setError('Pick at least one country.');
      return;
    }
    setSaving(true);
    setError(null);
    setSaid('');
    try {
      const saved = await saveMasiScope({
        jobCountries: draft.every ? null : draft.picked,
        remote: draft.remote,
        companyCountries: s.companiesSameAsJobs ? null : s.companyCountries,
        personCountries: s.peopleSameAsJobs ? null : s.personCountries,
      });
      setScope(saved);
      setDraft(draftOf(saved));
      setSaid('Saved');
    } catch (e: unknown) {
      setError(errorMessage(e, 'Your countries were not saved'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <MasiNav />
      <div className="card masi-settings">
        <div className="card-header">
          <h2 className="card-title">Which jobs you see</h2>
        </div>
        {scope && (
          <form
            aria-label="Which jobs you see"
            onSubmit={(e) => {
              e.preventDefault();
              void save(scope);
            }}
          >
            <fieldset disabled={saving}>
              <legend>Countries</legend>
              <label>
                <input
                  type="radio"
                  name={`${ids}-countries`}
                  checked={draft.every}
                  onChange={() => change({ every: true })}
                />
                <span>Every country masi collects for</span>
              </label>
              <label>
                <input
                  type="radio"
                  name={`${ids}-countries`}
                  checked={!draft.every}
                  onChange={() => change({ every: false })}
                />
                <span>Only these</span>
              </label>
              <div className="masi-settings-countries">
                {byName(scope.available).map(({ code, name }) => (
                  <label key={code}>
                    <input
                      type="checkbox"
                      disabled={draft.every}
                      checked={draft.every || draft.picked.includes(code)}
                      onChange={(e) =>
                        change({
                          picked: e.target.checked
                            ? [...draft.picked, code]
                            : draft.picked.filter((c) => c !== code),
                        })
                      }
                    />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset disabled={saving}>
              <legend>Remote jobs open to these countries</legend>
              {REMOTE.map(({ value, label }) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={`${ids}-remote`}
                    checked={draft.remote === value}
                    onChange={() => change({ remote: value })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <p className="muted">
              Your job list and the AI matching to your CV follow this. Jobs you have a package for
              stay in your review queue.
            </p>
            <div className="masi-budget-actions">
              <button type="submit" className="btn-small btn-primary" aria-disabled={saving}>
                Save
              </button>
              <output className="muted">{said}</output>
            </div>
          </form>
        )}
        {error && (
          <p className={noteClass('ERROR')} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
