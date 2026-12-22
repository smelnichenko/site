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

/** Which countries one of the lists shows: those it follows (`follow`), or those picked. */
interface Choice {
  follow: boolean;
  picked: string[];
}

/** What the form holds until it is saved. */
interface Draft {
  jobs: Choice;
  remote: MasiRemoteChoice;
  companies: Choice;
  people: Choice;
}

function draftOf(s: MasiScope): Draft {
  return {
    jobs: { follow: s.jobsFollowList, picked: s.jobCountries },
    remote: s.remote,
    companies: { follow: s.companiesSameAsJobs, picked: s.companyCountries },
    people: { follow: s.peopleSameAsJobs, picked: s.personCountries },
  };
}

/** The countries a choice saves: none for one that follows. */
function saved({ follow, picked }: Choice): string[] | null {
  return follow ? null : picked;
}

/** The countries on in the order of their names: masi answers them in code order, where Germany (DE) is before Estonia. */
function byName(countries: MasiScope['available']): MasiScope['available'] {
  return [...countries].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * One list's countries: the ones it follows, named by `followed`, or those picked. `shown`: the countries it follows are
 * shown too, ticked.
 */
function Countries({
  legend,
  followed,
  shown = false,
  choice,
  available,
  disabled,
  onChange,
}: Readonly<{
  legend: string;
  followed: string;
  shown?: boolean;
  choice: Choice;
  available: MasiScope['available'];
  disabled: boolean;
  onChange: (next: Choice) => void;
}>) {
  const name = useId();
  const { follow, picked } = choice;
  return (
    <fieldset disabled={disabled}>
      <legend>{legend}</legend>
      <label>
        <input
          type="radio"
          name={name}
          checked={follow}
          onChange={() => onChange({ follow: true, picked })}
        />
        <span>{followed}</span>
      </label>
      <label>
        <input
          type="radio"
          name={name}
          checked={!follow}
          onChange={() => onChange({ follow: false, picked })}
        />
        <span>Only these</span>
      </label>
      {(shown || !follow) && (
        <div className="masi-settings-countries">
          {byName(available).map((country) => (
            <label key={country.code}>
              <input
                type="checkbox"
                disabled={follow}
                checked={follow || picked.includes(country.code)}
                onChange={(e) =>
                  onChange({
                    follow,
                    picked: e.target.checked
                      ? [...picked, country.code]
                      : picked.filter((c) => c !== country.code),
                  })
                }
              />
              {country.name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

/**
 * The user's own countries: which jobs, companies and people their lists show, and which jobs the AI matches to their CV.
 * For jobs, every country masi collects for, one turned on later included, or those they pick, and whether jobs done
 * remotely count; for companies and for people the same countries, or others.
 */
export default function MasiSettings() {
  const [scope, setScope] = useState<MasiScope | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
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

  function change(next: Draft) {
    setDraft(next);
    setSaid('');
    setError(null);
  }

  async function save({ jobs, remote, companies, people }: Draft) {
    if (saving) return;
    const none = Object.entries({ jobs, companies, people }).find(
      ([, choice]) => !choice.follow && choice.picked.length === 0,
    );
    if (none) {
      setError(`Pick at least one country for ${none[0]}.`);
      return;
    }
    setSaving(true);
    setError(null);
    setSaid('');
    try {
      const now = await saveMasiScope({
        jobCountries: saved(jobs),
        remote,
        companyCountries: saved(companies),
        personCountries: saved(people),
      });
      setScope(now);
      setDraft(draftOf(now));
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
          <h2 className="card-title">What you see</h2>
        </div>
        {scope && draft && (
          <form
            aria-label="What you see"
            onSubmit={(e) => {
              e.preventDefault();
              void save(draft);
            }}
          >
            <Countries
              legend="Jobs"
              followed="Every country masi collects for"
              shown
              choice={draft.jobs}
              available={scope.available}
              disabled={saving}
              onChange={(jobs) => change({ ...draft, jobs })}
            />
            <fieldset disabled={saving}>
              <legend>Remote jobs open to these countries</legend>
              {REMOTE.map(({ value, label }) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={`${ids}-remote`}
                    checked={draft.remote === value}
                    onChange={() => change({ ...draft, remote: value })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <Countries
              legend="Companies"
              followed="The same countries as jobs"
              choice={draft.companies}
              available={scope.available}
              disabled={saving}
              onChange={(companies) => change({ ...draft, companies })}
            />
            <Countries
              legend="People"
              followed="The same countries as jobs"
              choice={draft.people}
              available={scope.available}
              disabled={saving}
              onChange={(people) => change({ ...draft, people })}
            />
            <p className="muted">
              Your lists of jobs, companies and people follow this, and so does the AI matching to
              your CV. Jobs you have a package for stay in your review queue.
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
