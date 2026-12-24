import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MasiAddressSuggestion } from '../../services/api';
import MasiCompanies from './MasiCompanies';
import MasiJobs from './MasiJobs';
import MasiPersons from './MasiPersons';
import { renderAt } from './testUtils';

vi.mock('../../services/api', () => ({
  fetchMasiCompanies: vi.fn(),
  fetchMasiJobs: vi.fn(),
  fetchMasiPersons: vi.fn(),
  fetchMasiAddresses: vi.fn(),
}));
const api = await import('../../services/api');

/** Suggestions as masi answers them (its docs/search.md). */
const saale: MasiAddressSuggestion = {
  name: 'Halle (Saale)',
  what: 'town',
  where: 'Germany',
  formerName: null,
  place: '15',
  postal: null,
  street: null,
  house: null,
  near: '51.482,11.970',
};
const holzminden = {
  ...saale,
  name: 'Halle',
  where: 'Holzminden, Germany',
  place: '23',
  near: '51.995,9.560',
};
const postcode = {
  ...saale,
  name: '10115',
  what: 'postcode',
  where: 'Berlin, Germany',
  place: '1',
  postal: '10115',
  near: '52.532,13.384',
};
const street = {
  ...saale,
  name: 'Václavské náměstí',
  what: 'street',
  where: 'Praha, Czechia',
  place: '55',
  street: 'Václavské náměstí',
  near: '50.081,14.428',
};
const house = {
  ...street,
  name: 'Václavské náměstí 846/1',
  what: null,
  postal: '11000',
  house: '846/1',
  near: '50.084,14.423',
};
const row = {
  id: 3,
  name: 'Kivilaev OÜ',
  status: 'ACTIVE',
  places: [{ town: 'Halle (Saale)', country: 'Germany', km: 3.1 }],
};

/** What the list was last asked for by address. */
function asked() {
  const { place, postal, street, house, near, km } =
    vi.mocked(api.fetchMasiCompanies).mock.lastCall?.[0] ?? {};
  return { place, postal, street, house, near, km };
}
const field = () => screen.getByRole('combobox', { name: 'Place' });

function open(path = '/masi/companies') {
  renderAt(path, '/masi/companies', <MasiCompanies />);
}

function offers(...content: MasiAddressSuggestion[]) {
  vi.mocked(api.fetchMasiAddresses).mockResolvedValue({
    content,
    page: 0,
    size: 7,
    totalElements: content.length,
  });
}

/** Types into the field and takes the one suggestion there is. */
async function choose(suggestion: MasiAddressSuggestion) {
  offers(suggestion);
  await userEvent.type(field(), 'x');
  const list = await screen.findByRole('listbox', { name: 'Places' });
  await userEvent.click(within(list).getByRole('option'));
  await screen.findByRole('button', { name: /×$/ });
}

async function within25() {
  await userEvent.selectOptions(screen.getByLabelText('How far'), 'within');
  await userEvent.type(screen.getByLabelText('Distance in km'), '25');
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
  const answer = { content: [row], page: 0, size: 50, totalElements: 1 };
  vi.mocked(api.fetchMasiCompanies).mockReset();
  vi.mocked(api.fetchMasiCompanies).mockResolvedValue(
    answer as unknown as Awaited<ReturnType<typeof api.fetchMasiCompanies>>,
  );
  vi.mocked(api.fetchMasiAddresses).mockReset();
  offers(saale, holzminden);
});

describe('AddressFilter', () => {
  it('says of each suggestion what it is and where, and the former name that was typed', async () => {
    offers(
      saale,
      holzminden,
      house,
      { ...saale, place: '7', formerName: 'Old Halle' },
      {
        ...saale,
        name: 'Germany',
        what: 'country',
        where: '',
      },
    );
    open();
    await userEvent.type(field(), 'Halle');
    const list = await screen.findByRole('listbox', { name: 'Places' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Halle (Saale) - town, Germany',
      'Halle - town, Holzminden, Germany',
      'Václavské náměstí 846/1 - Praha, Czechia',
      'Halle (Saale) (formerly Old Halle) - town, Germany',
      'Germany - country',
    ]);
  });

  it('asks for the place chosen, then for a distance of it, then for every company again', async () => {
    open('/masi/companies?page=3');
    await choose(holzminden);
    await waitFor(() => expect(asked()).toEqual({ place: '23' }));
    expect(vi.mocked(api.fetchMasiCompanies).mock.lastCall?.[0].page).toBe(0);

    await userEvent.selectOptions(screen.getByLabelText('How far'), 'within');
    expect(asked()).toEqual({ place: '23' }); // no number yet: still the place itself
    await userEvent.type(screen.getByLabelText('Distance in km'), '25');
    await waitFor(() => expect(asked()).toEqual({ place: '23', km: '25' })); // from its edge

    await userEvent.selectOptions(screen.getByLabelText('How far'), 'in this place');
    await waitFor(() => expect(asked()).toEqual({ place: '23' }));

    await userEvent.click(screen.getByRole('button', { name: 'Halle, Holzminden, Germany ×' }));
    await waitFor(() => expect(asked()).toEqual({}));
    expect(field()).toHaveFocus();
  });

  it.each([
    ['a postcode', postcode, { place: '1', postal: '10115' }],
    ['a street', street, { place: '55', street: 'Václavské náměstí' }],
    // without the register's postcode: a posting may carry an older one
    ['an address', house, { place: '55', street: 'Václavské náměstí', house: '846/1' }],
  ])('asks for %s in its place, or by its point within a distance', async (_, chosen, itself) => {
    open();
    await choose(chosen);
    await waitFor(() => expect(asked()).toEqual(itself));
    await within25();
    await waitFor(() => expect(asked()).toEqual({ near: chosen.near, km: '25' }));
  });

  it('offers no distance of a place masi holds no point of', async () => {
    open();
    await choose({ ...holzminden, near: null });
    await waitFor(() => expect(asked()).toEqual({ place: '23' }));
    expect(screen.queryByLabelText('How far')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Halle, Holzminden, Germany ×' })).toHaveFocus();
  });

  it('is in the page address: a link opens with the place and the distance, and says how far each one is', async () => {
    open('/masi/companies?address=Halle,+Germany&place=23&near=50.7,4.2&km=25&sort=location,asc');
    expect(await screen.findByRole('button', { name: 'Halle, Germany ×' })).toBeInTheDocument();
    expect(screen.getByLabelText('Distance in km')).toHaveValue(25);
    expect(asked()).toEqual({ place: '23', km: '25' });
    expect(vi.mocked(api.fetchMasiCompanies).mock.lastCall?.[0].sort).toBe('distance,asc');
    expect(await screen.findByText('3.1 km')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Location' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('shows a place of a link without its words: the filter is on', async () => {
    open('/masi/companies?place=Prague&km=25');
    expect(await screen.findByRole('button', { name: 'Prague ×' })).toBeInTheDocument();
    expect(screen.getByLabelText('Distance in km')).toHaveValue(25);
    expect(asked()).toEqual({ place: 'Prague', km: '25' });
  });

  it('sorts the Location column by town while no distance is chosen', async () => {
    open('/masi/companies?sort=location,asc');
    await screen.findByText('Kivilaev OÜ');
    expect(vi.mocked(api.fetchMasiCompanies).mock.lastCall?.[0].sort).toBe('location,asc');
  });

  it('is worked from the keyboard: down to the second, Enter takes it, Escape closes the list', async () => {
    open();
    await userEvent.type(field(), 'Halle');
    await screen.findByRole('option', { name: /Holzminden/ });
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('option', { name: /Halle/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { name: /Holzminden/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(asked()).toEqual({ place: '23' }));
  });

  it('reads the suggestions a page at a time', async () => {
    vi.mocked(api.fetchMasiAddresses).mockImplementation((_, page) =>
      Promise.resolve({
        content: page === 0 ? [saale] : [holzminden],
        page,
        size: 1,
        totalElements: 2,
      }),
    );
    open();
    await userEvent.type(field(), 'Halle');
    await userEvent.click(await screen.findByRole('option', { name: 'more…' }));
    expect(await screen.findByRole('option', { name: /Holzminden/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Saale/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'more…' })).not.toBeInTheDocument();
  });

  it('says when nothing matches, and when the search is down, in the place of the suggestions', async () => {
    offers();
    open();
    await userEvent.type(field(), 'x');
    expect(await screen.findByText('No place matches.')).toBeInTheDocument();
    vi.mocked(api.fetchMasiAddresses).mockRejectedValue(
      Object.assign(new Error('the search by address is not available now'), { status: 503 }),
    );
    await userEvent.type(field(), 'y');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Search by place is not available now.',
    );
    expect(screen.queryByText('No place matches.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kivilaev OÜ' })).toBeInTheDocument(); // the list stands
  });
});

describe('a list asked by place while the search is down', () => {
  const down = Object.assign(new Error('the search by address is not available now'), {
    status: 503,
  });
  const answer = (content: object[]) => ({
    content,
    page: 0,
    size: 50,
    totalElements: content.length,
  });
  const job = { id: 7, title: 'Tarkvaraarendaja', status: 'OPEN', sources: [], reopenedCount: 0 };
  const person = { id: 9, name: 'Maarika Tammesalu', ties: [] };

  it.each<
    [
      string,
      ReactElement,
      'fetchMasiJobs' | 'fetchMasiCompanies' | 'fetchMasiPersons',
      object,
      string,
    ]
  >([
    ['jobs', <MasiJobs key="j" />, 'fetchMasiJobs', job, 'Tarkvaraarendaja'],
    ['companies', <MasiCompanies key="c" />, 'fetchMasiCompanies', row, 'Kivilaev OÜ'],
    ['persons', <MasiPersons key="p" />, 'fetchMasiPersons', person, 'Maarika Tammesalu'],
  ])(
    '%s: one line where the rows would be, and the whole list again without the place',
    async (list, page, fetch, one, name) => {
      const read = (asked: { place?: string }) =>
        asked.place ? Promise.reject(down) : Promise.resolve(answer([one]));
      vi.mocked(api[fetch]).mockImplementation(read as never);
      renderAt(`/masi/${list}`, `/masi/${list}`, page);
      await screen.findByRole('link', { name });
      await choose(holzminden);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /^Search by place is not available now\.$/,
      );
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Loading/)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Halle, Holzminden, Germany ×' }));
      expect(await screen.findByRole('link', { name })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('a 503 of a list not asked by place is that list’s own error', async () => {
    vi.mocked(api.fetchMasiCompanies).mockRejectedValue(
      Object.assign(new Error('masi is starting'), { status: 503 }),
    );
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('masi is starting');
  });
});
