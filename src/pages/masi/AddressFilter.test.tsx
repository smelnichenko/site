import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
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
/** A house of a village without streets: its number is the village's. */
const lhota = {
  ...house,
  name: 'Lhota 12',
  where: 'Letovice, okres Blansko, Czechia',
  place: '80',
  postal: '67961',
  street: null,
  house: '12',
  near: '49.536325,16.562395',
};
/** A street typed without its town: its place is the country, and it has no point. */
const luise = {
  ...street,
  name: 'Luise tn',
  where: 'Estonia',
  place: '102',
  street: 'Luise tn',
  near: null,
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

const named = (name: string): MasiAddressSuggestion => ({ ...saale, name, place: name });

/**
 * masi answering when the test says so: each time it was asked - the text, the page, whether it was called off - and
 * `answer` with the lines of that page and how many there are in all.
 */
function answeredByHand() {
  const asks: Array<{
    q: string;
    page: number;
    signal?: AbortSignal;
    answer: (names: string[], total?: number) => Promise<void>;
  }> = [];
  vi.mocked(api.fetchMasiAddresses).mockImplementation(
    (q, page, size, signal) =>
      new Promise((resolve) => {
        asks.push({
          q,
          page,
          signal,
          answer: (names, total = names.length) =>
            act(async () => {
              resolve({
                content: names.map(named),
                page,
                size,
                totalElements: total,
              });
              await Promise.resolve();
            }),
        });
      }),
  );
  return asks;
}
const lines = () => screen.queryAllByRole('option', { name: /Germany|more/ });
const names = () => lines().map((o) => o.textContent.replace(' - town, Germany', ''));

/** Types into the field and takes the one suggestion there is. */
async function choose(suggestion: MasiAddressSuggestion) {
  offers(suggestion);
  await userEvent.type(field(), 'x');
  const list = await screen.findByRole('listbox', { name: 'Places' });
  await userEvent.click(within(list).getByRole('option'));
  await screen.findByRole('button', { name: /^remove / });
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

    await userEvent.click(
      screen.getByRole('button', { name: 'remove Halle, Holzminden, Germany' }),
    );
    await waitFor(() => expect(asked()).toEqual({}));
    expect(field()).toHaveFocus();
  });

  it.each([
    ['a postcode', postcode, { place: '1', postal: '10115' }],
    ['a street', street, { place: '55', street: 'Václavské náměstí' }],
    // without the register's postcode: a posting may carry an older one
    ['an address', house, { place: '55', street: 'Václavské náměstí', house: '846/1' }],
    ['a house of a village without streets', lhota, { place: '80', house: '12' }],
  ])('asks for %s in its place, or by its point within a distance', async (_, chosen, itself) => {
    open();
    await choose(chosen);
    await waitFor(() => expect(asked()).toEqual(itself));
    await within25();
    await waitFor(() => expect(asked()).toEqual({ near: chosen.near, km: '25' }));
  });

  it.each([
    ['a town', { ...holzminden, near: null }, { place: '23' }, 'remove Halle, Holzminden, Germany'],
    [
      'a street without its town',
      luise,
      { place: '102', street: 'Luise tn' },
      'remove Luise tn, Estonia',
    ],
  ])(
    'offers no distance of %s masi holds no point of: the list is asked in it alone',
    async (_, chosen, itself, chip) => {
      open();
      await choose(chosen);
      await waitFor(() => expect(asked()).toEqual(itself));
      expect(screen.queryByLabelText('How far')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: chip })).toHaveFocus();
    },
  );

  it('is in the page address: a link opens with the place and the distance, and says how far each one is', async () => {
    open('/masi/companies?address=Halle,+Germany&place=23&near=50.7,4.2&km=25&sort=location,asc');
    expect(
      await screen.findByRole('button', { name: 'remove Halle, Germany' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Distance in km')).toHaveValue('25');
    expect(asked()).toEqual({ place: '23', km: '25' });
    expect(vi.mocked(api.fetchMasiCompanies).mock.lastCall?.[0].sort).toBe('distance,asc');
    expect(await screen.findByText('3.1 km')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Location' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it.each([
    ['place=Prague&km=25', 'Prague', { place: 'Prague', km: '25' }],
    ['near=Luise+1,+Tallinn&km=5', 'Luise 1, Tallinn', { near: 'Luise 1, Tallinn', km: '5' }],
    ['near=Luise+1,+Tallinn', 'Luise 1, Tallinn', { near: 'Luise 1, Tallinn' }], // masi says what it lacks
    ['street=Luise&house=1', 'Luise 1', { street: 'Luise', house: '1' }],
  ])('a link written by hand, %s: the filter is on, so it shows', async (link, words, itself) => {
    open(`/masi/companies?${link}`);
    expect(await screen.findByRole('button', { name: `remove ${words}` })).toBeInTheDocument();
    expect(asked()).toEqual(itself);
  });

  it('says how far an address is as masi does, more than was asked too', async () => {
    vi.mocked(api.fetchMasiCompanies).mockResolvedValue({
      content: [{ ...row, places: [{ town: 'Tallinn', country: 'Estonia', km: 14.2 }] }],
      page: 0,
      size: 50,
      totalElements: 1,
    } as unknown as Awaited<ReturnType<typeof api.fetchMasiCompanies>>);
    open('/masi/companies?address=Viimsi&place=23&near=59.5,24.8&km=5'); // Tallinn by its edge, its middle farther off
    expect(await screen.findByText('14 km')).toBeInTheDocument();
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

  it('never shows, nor takes, an older text’s suggestions under a newer one', async () => {
    const asks = answeredByHand();
    open();
    await userEvent.type(field(), 'Tar');
    await asks[2].answer(['Tarvastu', 'Tarnów']);
    expect(names()).toEqual(['Tarvastu', 'Tarnów']);

    await userEvent.type(field(), 'tu');
    expect(names()).toEqual([]);
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{Enter}');
    expect(field()).toHaveValue('Tartu'); // nothing taken
    expect(asked()).toEqual({});
    await asks[3].answer(['Tartas']); // "Tart", late
    expect(names()).toEqual([]);
    await asks[4].answer(['Tartu linn']);
    expect(names()).toEqual(['Tartu linn']);

    await userEvent.clear(field());
    await userEvent.type(field(), 'X');
    expect(names()).toEqual([]);
  });

  it('calls off the question a newer text overtook, and the last one when the page is left', async () => {
    const asks = answeredByHand();
    const { unmount } = render(
      <MemoryRouter initialEntries={['/masi/companies']}>
        <MasiCompanies />
      </MemoryRouter>,
    );
    await userEvent.type(field(), 'Ta');
    expect(asks.map(({ q, signal }) => [q, signal?.aborted])).toEqual([
      ['T', true],
      ['Ta', false],
    ]);
    unmount();
    expect(asks[1].signal?.aborted).toBe(true);
  });

  it('"more…" pressed twice before the answer asks for the next page once, and skips none', async () => {
    const page = (n: number) => Array.from({ length: 10 }, (_, i) => `Halle ${n * 10 + i}`);
    const asks = answeredByHand();
    open();
    await userEvent.type(field(), 'H');
    await asks[0].answer(page(0), 25);
    const more = screen.getByRole('option', { name: 'more…' });
    await userEvent.dblClick(more);
    expect(asks.map((a) => a.page)).toEqual([0, 1]);
    await asks[1].answer(page(1), 25);
    expect(names()).toEqual([...page(0), ...page(1), 'more…']);
    await userEvent.click(screen.getByRole('option', { name: 'more…' }));
    expect(asks.map((a) => a.page)).toEqual([0, 1, 2]);
    await asks[2].answer(page(2).slice(0, 5), 25);
    expect(names()).toEqual([...page(0), ...page(1), ...page(2).slice(0, 5)]);
  });

  it('goes up as well as down, and says to a screen reader where it is', async () => {
    open();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    await userEvent.type(field(), 'Halle');
    const [first, second] = [
      await screen.findByRole('option', { name: /Saale/ }),
      screen.getByRole('option', { name: /Holzminden/ }),
    ];
    const at = (option: HTMLElement) => {
      expect(option).toHaveAttribute('aria-selected', 'true');
      expect(field()).toHaveAttribute('aria-activedescendant', option.id);
    };
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
    expect(field()).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    at(first);
    await userEvent.keyboard('{ArrowDown}');
    at(second);
    expect(first).toHaveAttribute('aria-selected', 'false');
    await userEvent.keyboard('{ArrowUp}');
    at(first);
    await userEvent.keyboard('{ArrowUp}'); // nothing above the first
    at(first);
  });

  it('Enter takes the line, "more…" too, and does not press the form’s Search', async () => {
    const asks = answeredByHand();
    open();
    await userEvent.type(screen.getByLabelText('Search name or registry code'), 'kivi');
    await userEvent.type(field(), 'H');
    await asks[0].answer(['Halle'], 2);
    await userEvent.keyboard('{ArrowDown}{Enter}'); // "more…": the field stays, and the form with it
    await asks[1].answer(['Hallein'], 2);
    await userEvent.keyboard('{ArrowUp}{Enter}');
    await waitFor(() => expect(asked()).toEqual({ place: 'Halle' }));
    const searched = vi.mocked(api.fetchMasiCompanies).mock.calls.map(([filter]) => filter.q);
    expect(new Set(searched)).toEqual(new Set([undefined]));
  });

  it('one step back takes the whole distance off, not its last digit', async () => {
    function Back() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => void navigate(-1)}>
          back
        </button>
      );
    }
    render(
      <MemoryRouter initialEntries={['/masi/companies']}>
        <Back />
        <Routes>
          <Route path="/masi/companies" element={<MasiCompanies />} />
        </Routes>
      </MemoryRouter>,
    );
    await choose(holzminden);
    await userEvent.selectOptions(screen.getByLabelText('How far'), 'within');
    await userEvent.type(screen.getByLabelText('Distance in km'), '125');
    await waitFor(() => expect(asked()).toEqual({ place: '23', km: '125' }));
    await userEvent.click(screen.getByRole('button', { name: 'back' }));
    await waitFor(() => expect(asked()).toEqual({ place: '23' }));
    expect(screen.getByLabelText('Distance in km')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'back' }));
    await waitFor(() => expect(asked()).toEqual({}));
  });

  it.each([
    ['12,5', '12.5'], // a comma is the decimal point
    ['12.5', '12.5'],
    // the rest is masi's to answer, as it was typed
    ['0', '0'],
    ['-5', '-5'],
    ['abc', 'abc'],
  ])('a distance typed "%s" asks for km=%s', async (typed, km) => {
    open();
    await choose(holzminden);
    await userEvent.selectOptions(screen.getByLabelText('How far'), 'within');
    await userEvent.type(screen.getByLabelText('Distance in km'), typed);
    await waitFor(() => expect(asked()).toEqual({ place: '23', km }));
    expect(screen.getByLabelText('Distance in km')).toHaveValue(typed);
  });

  it('says when nothing matches, and when the search is down, in the place of the suggestions', async () => {
    offers();
    open();
    await userEvent.type(field(), 'x');
    expect(await screen.findByRole('status')).toHaveTextContent('No place matches.');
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

type Read = 'fetchMasiJobs' | 'fetchMasiCompanies' | 'fetchMasiPersons';
const job = { id: 7, title: 'Tarkvaraarendaja', status: 'OPEN', sources: [], reopenedCount: 0 };
const person = { id: 9, name: 'Maarika Tammesalu', ties: [] };

describe.each<[string, ReactElement, Read, object, string]>([
  ['jobs', <MasiJobs key="j" />, 'fetchMasiJobs', job, 'Tarkvaraarendaja'],
  ['companies', <MasiCompanies key="c" />, 'fetchMasiCompanies', row, 'Kivilaev OÜ'],
  ['persons', <MasiPersons key="p" />, 'fetchMasiPersons', person, 'Maarika Tammesalu'],
])('the list of %s', (list, page, fetch, one, name) => {
  const down = Object.assign(new Error('masi is starting'), { status: 503 });

  /** masi answers the list, but for what `refused` says: that with `error`. */
  function answers(refused: (asked: { place?: string; near?: string }) => boolean, error = down) {
    const read = (asked: { place?: string; near?: string }) =>
      refused(asked)
        ? Promise.reject(error)
        : Promise.resolve({ content: [one], page: 0, size: 50, totalElements: 1 });
    vi.mocked(api[fetch]).mockReset();
    vi.mocked(api[fetch]).mockImplementation(read as never);
  }

  it('asked by place while the search is down: one line where the rows would be, and the whole list again without the place', async () => {
    answers((asked) => asked.place !== undefined);
    renderAt(`/masi/${list}`, `/masi/${list}`, page);
    await screen.findByRole('link', { name });
    await choose(holzminden);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^Search by place is not available now\.$/,
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Loading/)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'remove Halle, Holzminden, Germany' }),
    );
    expect(await screen.findByRole('link', { name })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [
      'a house chosen',
      'address=Dlouhá+717/12&place=5&street=Dlouhá&house=717/12&near=50.9,14.5&km=5',
    ],
    ['an address in a link', 'near=Dlouhá+717/12,+Rumburk&km=5'],
  ])('asked near %s masi cannot look up now: the same line', async (_, link) => {
    answers((asked) => asked.near !== undefined);
    renderAt(`/masi/${list}?${link}`, `/masi/${list}`, page);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^Search by place is not available now\.$/,
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it.each(['place=Halle', 'near=Halle&km=5'])(
    'a name two places answer to (%s): masi’s own sentence',
    async (link) => {
      const sentence =
        '\'Halle\' is more than one place - Halle (Westf.), Germany; Halle (Saale), Germany - : say more of it, or give a point "lat,lon"';
      answers(
        (asked) => (asked.place ?? asked.near) !== undefined,
        Object.assign(new Error(sentence), { status: 400 }),
      );
      renderAt(`/masi/${list}?${link}`, `/masi/${list}`, page);
      expect(await screen.findByRole('alert')).toHaveTextContent(sentence);
      await userEvent.click(screen.getByRole('button', { name: 'remove Halle' }));
      expect(await screen.findByRole('link', { name })).toBeInTheDocument();
    },
  );

  it('a 503 without a place is the list’s own error', async () => {
    answers(() => true);
    renderAt(`/masi/${list}`, `/masi/${list}`, page);
    expect(await screen.findByRole('alert')).toHaveTextContent('masi is starting');
  });

  it('its Location column sorts by town, and by the distance while one is chosen', async () => {
    answers(() => false);
    renderAt(`/masi/${list}?place=23&near=1,2&km=5&sort=location,desc`, `/masi/${list}`, page);
    await screen.findByRole('link', { name });
    expect(vi.mocked(api[fetch]).mock.lastCall?.[0]).toMatchObject({ sort: 'distance,desc' });
    await userEvent.selectOptions(screen.getByLabelText('How far'), 'in this place');
    await waitFor(() =>
      expect(vi.mocked(api[fetch]).mock.lastCall?.[0]).toMatchObject({ sort: 'location,desc' }),
    );
  });
});

describe('the Order menu of the jobs', () => {
  it('has "nearest first" while a distance is chosen, and only then', async () => {
    vi.mocked(api.fetchMasiJobs).mockResolvedValue({
      content: [job],
      page: 0,
      size: 50,
      totalElements: 1,
    } as unknown as Awaited<ReturnType<typeof api.fetchMasiJobs>>);
    renderAt('/masi/jobs?address=Halle&place=23&near=1,2', '/masi/jobs', <MasiJobs />);
    await screen.findByRole('link', { name: 'Tarkvaraarendaja' });
    const order = screen.getByLabelText('Order');
    expect(within(order).queryByRole('option', { name: 'nearest first' })).not.toBeInTheDocument();
    await within25();
    await userEvent.selectOptions(
      order,
      await within(order).findByRole('option', { name: 'nearest first' }),
    );
    await waitFor(() =>
      expect(vi.mocked(api.fetchMasiJobs).mock.lastCall?.[0]).toMatchObject({
        sort: 'distance,asc',
        km: '25',
      }),
    );
    expect(order).toHaveDisplayValue('nearest first');
    expect(within(order).queryByRole('option', { name: /column header/ })).not.toBeInTheDocument();
  });
});
