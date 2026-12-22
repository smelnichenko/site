import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MasiScope } from '../../services/api';
import { renderAt } from './testUtils';

vi.mock('../../components/MasiNav', () => ({ default: () => null }));
vi.mock('../../services/api', () => ({ fetchMasiScope: vi.fn(), saveMasiScope: vi.fn() }));
const api = await import('../../services/api');
const { default: MasiSettings } = await import('./MasiSettings');

function scope(over: Partial<MasiScope> = {}): MasiScope {
  return {
    jobCountries: ['EE', 'LV'],
    jobsFollowList: true,
    remote: 'ALSO',
    companyCountries: ['EE', 'LV'],
    companiesSameAsJobs: true,
    personCountries: ['EE', 'LV'],
    peopleSameAsJobs: true,
    saved: false,
    available: [
      { code: 'EE', name: 'Estonia' },
      { code: 'LV', name: 'Latvia' },
    ],
    ...over,
  };
}

const EVERY = 'Every country masi collects for';
const THESE = 'Only these';

function open() {
  renderAt('/masi/settings', '/masi/settings', <MasiSettings />);
}

describe('MasiSettings', () => {
  beforeEach(() => {
    vi.mocked(api.fetchMasiScope).mockReset().mockResolvedValue(scope());
    vi.mocked(api.saveMasiScope).mockReset();
  });

  it('shows a user with nothing saved every country and remote jobs too', async () => {
    open();
    expect(await screen.findByRole('radio', { name: EVERY })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Latvia' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Latvia' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Yes, together with on-site jobs' })).toBeChecked();
  });

  it('lists the countries by name, not by code', async () => {
    vi.mocked(api.fetchMasiScope).mockResolvedValue(
      scope({
        available: [
          { code: 'DE', name: 'Germany' },
          { code: 'EE', name: 'Estonia' },
        ],
      }),
    );
    open();
    await screen.findByRole('checkbox', { name: 'Germany' });
    const [first, second] = screen.getAllByRole('checkbox');
    expect(first).toHaveAccessibleName('Estonia');
    expect(second).toHaveAccessibleName('Germany');
  });

  it('saves the countries picked and the remote choice, and shows what masi answers', async () => {
    vi.mocked(api.saveMasiScope).mockResolvedValue(
      scope({ jobCountries: ['LV'], jobsFollowList: false, remote: 'ONLY', saved: true }),
    );
    open();
    await userEvent.click(await screen.findByRole('radio', { name: THESE }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Estonia' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Only remote jobs' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(api.saveMasiScope).toHaveBeenCalledWith({
      jobCountries: ['LV'],
      remote: 'ONLY',
      companyCountries: null,
      personCountries: null,
    });
    expect(screen.getByRole('checkbox', { name: 'Estonia' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Latvia' })).toBeChecked();
    // a change after it is not saved yet
    await userEvent.click(screen.getByRole('checkbox', { name: 'Estonia' }));
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('goes back to every country, and leaves the countries of companies and people as they are', async () => {
    vi.mocked(api.fetchMasiScope).mockResolvedValue(
      scope({
        jobCountries: ['LV'],
        jobsFollowList: false,
        saved: true,
        companyCountries: ['EE'],
        companiesSameAsJobs: false,
        personCountries: ['LV'],
        peopleSameAsJobs: false,
      }),
    );
    vi.mocked(api.saveMasiScope).mockResolvedValue(scope({ saved: true }));
    open();
    await userEvent.click(await screen.findByRole('radio', { name: EVERY }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    expect(api.saveMasiScope).toHaveBeenCalledWith({
      jobCountries: null,
      remote: 'ALSO',
      companyCountries: ['EE'],
      personCountries: ['LV'],
    });
  });

  it('refuses no country at all without asking masi', async () => {
    open();
    await userEvent.click(await screen.findByRole('radio', { name: THESE }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Estonia' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Latvia' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick at least one country.');
    expect(api.saveMasiScope).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Latvia' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("says masi's words when a save is refused, and keeps what was picked", async () => {
    vi.mocked(api.saveMasiScope).mockRejectedValue(new Error('Latvia (LV) is off'));
    open();
    await userEvent.click(await screen.findByRole('radio', { name: 'No remote jobs' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Latvia (LV) is off');
    expect(screen.getByRole('radio', { name: 'No remote jobs' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('takes no change while a save runs, and saves once', async () => {
    let answer!: (s: MasiScope) => void;
    vi.mocked(api.saveMasiScope).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    open();
    const save = await screen.findByRole('button', { name: 'Save' });
    await userEvent.click(save);
    await userEvent.click(save);
    expect(screen.getByRole('radio', { name: 'No remote jobs' })).toBeDisabled();
    expect(save).toHaveFocus();
    answer(scope({ saved: true }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'No remote jobs' })).toBeEnabled();
    expect(api.saveMasiScope).toHaveBeenCalledTimes(1);
    // a save that fails after one that did not: the refusal alone
    vi.mocked(api.saveMasiScope).mockRejectedValue(new Error('masi is away'));
    await userEvent.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('masi is away');
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('says why there is no form when the countries could not be read', async () => {
    vi.mocked(api.fetchMasiScope).mockRejectedValue(new Error('masi is away'));
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('masi is away');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
