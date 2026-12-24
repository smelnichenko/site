import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MasiCompanies from './MasiCompanies';
import { renderAt } from './testUtils';

vi.mock('../../services/api', () => ({ fetchMasiCompanies: vi.fn(), fetchMasiAddresses: vi.fn() }));
const api = await import('../../services/api');

const saale = {
  name: 'Halle (Saale)',
  what: 'town',
  where: 'Saxony-Anhalt, Germany',
  place: '15',
  postal: null,
  street: null,
  near: '51.482,11.970',
};
const belgian = {
  ...saale,
  name: 'Halle',
  where: 'Flemish Brabant, Belgium',
  place: '23',
  near: '50.736,4.237',
};
const house = {
  ...saale,
  name: 'Václavské náměstí 846/1',
  what: null,
  where: 'Prague, Czechia',
  place: '55',
  street: 'Václavské náměstí 846/1',
};
const row = {
  id: 3,
  name: 'Kivilaev OÜ',
  status: 'ACTIVE',
  places: [{ town: 'Halle (Saale)', country: 'Germany', km: 3.14 }],
};

/** What the list was last asked for. */
const asked = () => vi.mocked(api.fetchMasiCompanies).mock.lastCall?.[0];
const field = () => screen.getByRole('combobox', { name: 'Place' });

function open(path = '/masi/companies') {
  renderAt(path, '/masi/companies', <MasiCompanies />);
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
  vi.mocked(api.fetchMasiCompanies).mockReset();
  vi.mocked(api.fetchMasiCompanies).mockResolvedValue({
    content: [row],
    page: 0,
    size: 50,
    totalElements: 1,
  } as unknown as Awaited<ReturnType<typeof api.fetchMasiCompanies>>);
  vi.mocked(api.fetchMasiAddresses).mockReset();
  vi.mocked(api.fetchMasiAddresses).mockResolvedValue({
    content: [saale, belgian],
    page: 0,
    size: 2,
    totalElements: 2,
  });
});

describe('AddressFilter', () => {
  it('says of each suggestion what it is and where, two of one name both there to choose from', async () => {
    vi.mocked(api.fetchMasiAddresses).mockResolvedValue({
      content: [saale, belgian, house],
      page: 0,
      size: 3,
      totalElements: 3,
    });
    open();
    await userEvent.type(field(), 'Halle');
    const list = await screen.findByRole('listbox', { name: 'Places' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Halle (Saale) - town, Saxony-Anhalt, Germany',
      'Halle - town, Flemish Brabant, Belgium',
      'Václavské náměstí 846/1 - Prague, Czechia',
    ]);
  });

  it('asks for the place chosen, then for a distance of it, then for every company again', async () => {
    open('/masi/companies?page=3');
    await userEvent.type(field(), 'Halle');
    await userEvent.click(await screen.findByRole('option', { name: /Belgium/ }));
    await waitFor(() => expect(asked()).toMatchObject({ place: '23', page: 0 }));
    expect(asked()?.near).toBeUndefined();

    await userEvent.selectOptions(screen.getByLabelText('How far'), 'within');
    await userEvent.type(screen.getByLabelText('Distance in km'), '25');
    await waitFor(() => expect(asked()).toMatchObject({ near: '50.736,4.237', km: '25' }));
    expect(asked()?.place).toBeUndefined();

    await userEvent.selectOptions(screen.getByLabelText('How far'), 'in this place');
    await waitFor(() => expect(asked()).toMatchObject({ place: '23' }));
    expect(asked()?.km).toBeUndefined();

    await userEvent.click(
      screen.getByRole('button', { name: 'Halle, Flemish Brabant, Belgium ×' }),
    );
    await waitFor(() => expect(asked()?.place).toBeUndefined());
    expect(field()).toHaveFocus();
  });

  it('is in the page address: a link opens with the place and the distance, and says how far each one is', async () => {
    open('/masi/companies?address=Halle,+Belgium&place=23&near=50.7,4.2&km=25&sort=location,asc');
    expect(await screen.findByRole('button', { name: 'Halle, Belgium ×' })).toBeInTheDocument();
    expect(screen.getByLabelText('Distance in km')).toHaveValue(25);
    expect(asked()).toMatchObject({ near: '50.7,4.2', km: '25', sort: 'distance,asc' });
    expect(await screen.findByText('3.1 km')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Location' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('sorts the Location column by town while no distance is chosen', async () => {
    open('/masi/companies?sort=location,asc');
    await screen.findByText('Kivilaev OÜ');
    expect(asked()).toMatchObject({ sort: 'location,asc' });
  });

  it('is worked from the keyboard: down to the second, Enter takes it, Escape closes the list', async () => {
    open();
    await userEvent.type(field(), 'Halle');
    await screen.findByRole('option', { name: /Belgium/ });
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('option', { name: /Halle/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { name: /Belgium/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(asked()).toMatchObject({ place: '23' }));
  });

  it('reads the suggestions a page at a time', async () => {
    vi.mocked(api.fetchMasiAddresses).mockImplementation((_, page) =>
      Promise.resolve({
        content: page === 0 ? [saale] : [belgian],
        page,
        size: 1,
        totalElements: 2,
      }),
    );
    open();
    await userEvent.type(field(), 'Halle');
    await userEvent.click(await screen.findByRole('option', { name: 'more…' }));
    expect(await screen.findByRole('option', { name: /Belgium/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Saxony/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'more…' })).not.toBeInTheDocument();
  });

  it('says when nothing matches, and when the search is down', async () => {
    vi.mocked(api.fetchMasiAddresses).mockResolvedValue({
      content: [],
      page: 0,
      size: 7,
      totalElements: 0,
    });
    open();
    await userEvent.type(field(), 'x');
    expect(await screen.findByText('No place matches.')).toBeInTheDocument();
    vi.mocked(api.fetchMasiAddresses).mockRejectedValue(new Error('The address search is down'));
    await userEvent.type(field(), 'y');
    expect(await screen.findByRole('alert')).toHaveTextContent('The address search is down');
  });
});
