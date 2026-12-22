import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MasiMarketCountry } from '../../services/api';
import { renderAt } from './testUtils';

vi.mock('../../components/MasiNav', () => ({ default: () => null }));
vi.mock('../../services/api', () => ({
  fetchMasiMarketCountries: vi.fn(),
  switchMasiMarketCountry: vi.fn(),
}));
const api = await import('../../services/api');
const { default: MasiAdmin } = await import('./MasiAdmin');

function country(
  code: string,
  name: string,
  over: Partial<MasiMarketCountry> = {},
): MasiMarketCountry {
  return {
    code,
    name,
    on: false,
    everOn: false,
    changedAt: null,
    changedBy: null,
    ready: true,
    places: 1200,
    ...over,
  };
}

const LATVIA_ON = country('LV', 'Latvia', {
  on: true,
  everOn: true,
  changedAt: '2026-12-22T14:50:00Z',
});

/** The countries' names in the order shown. */
function names(): string[] {
  return screen.getAllByRole('listitem').map((r) => r.getAttribute('aria-label') ?? '');
}

function row(name: string) {
  return within(screen.getByRole('listitem', { name }));
}

/** The page, its countries read. */
async function open() {
  renderAt('/masi/admin', '/masi/admin', <MasiAdmin />);
  await screen.findByRole('list');
}

describe('MasiAdmin', () => {
  beforeEach(() => {
    vi.mocked(api.switchMasiMarketCountry).mockReset();
    vi.mocked(api.fetchMasiMarketCountries)
      .mockReset()
      .mockResolvedValue([
        country('AT', 'Austria'),
        country('EE', 'Estonia', { on: true, everOn: true, changedAt: '2026-11-05T10:00:00Z' }),
        country('FI', 'Finland', { everOn: true, changedAt: '2026-12-20T08:00:00Z' }),
        country('GR', 'Greece', { ready: false, places: 0 }),
        LATVIA_ON,
      ]);
  });

  it('lists the countries on first, then those once on, each with its state', async () => {
    await open();
    expect(names()).toEqual(['Estonia', 'Latvia', 'Finland', 'Austria', 'Greece']);
    expect(row('Latvia').getByText('on since 22 Dec 2026')).toBeInTheDocument();
    expect(row('Finland').getByText('off since 20 Dec 2026')).toBeInTheDocument();
    expect(row('Austria').getByText('never on')).toBeInTheDocument();
    expect(row('Greece').getByText(/^not ready/)).toBeInTheDocument();
  });

  it('offers no switch for Estonia, which stays on, nor for a country that is not ready', async () => {
    await open();
    expect(row('Estonia').queryByRole('button')).not.toBeInTheDocument();
    expect(row('Greece').queryByRole('button')).not.toBeInTheDocument();
    expect(row('Finland').getByRole('button', { name: 'Turn on Finland' })).toBeInTheDocument();
  });

  it('turns a country on only once confirmed, its row saying what that does', async () => {
    vi.mocked(api.switchMasiMarketCountry).mockResolvedValue(
      country('AT', 'Austria', { on: true, everOn: true, changedAt: '2026-12-22T15:00:00Z' }),
    );
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on Austria' }));
    expect(api.switchMasiMarketCountry).not.toHaveBeenCalled();
    expect(row('Austria').getByText(/^Turn Austria on\? masi asks the boards/)).toBeInTheDocument();
    await userEvent.click(row('Austria').getByRole('button', { name: 'Turn on Austria' }));
    expect(api.switchMasiMarketCountry).toHaveBeenCalledWith('AT', true);
    expect(await row('Austria').findByText('on since 22 Dec 2026')).toBeInTheDocument();
    expect(names()[0]).toBe('Austria');
    expect(screen.getByText('Austria is on')).toBeInTheDocument();
  });

  it('leaves a country as it is when the question is cancelled', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Turn off Latvia' }));
    expect(row('Latvia').getByText(/hides them from everyone/)).toBeInTheDocument();
    await userEvent.click(row('Latvia').getByRole('button', { name: 'Cancel' }));
    expect(api.switchMasiMarketCountry).not.toHaveBeenCalled();
    expect(row('Latvia').getByText('on since 22 Dec 2026')).toBeInTheDocument();
  });

  it("says masi's refusal in the country's row, its question still open", async () => {
    vi.mocked(api.switchMasiMarketCountry).mockRejectedValue(
      new Error('Austria (AT) is not ready: its places are being loaded now'),
    );
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on Austria' }));
    await userEvent.click(row('Austria').getByRole('button', { name: 'Turn on Austria' }));
    expect(await row('Austria').findByRole('alert')).toHaveTextContent(
      'its places are being loaded',
    );
    expect(row('Austria').getByText('never on')).toBeInTheDocument();
    // another country's question starts without it
    await userEvent.click(screen.getByRole('button', { name: 'Turn on Finland' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('moves the focus to the question and back to the button', async () => {
    vi.mocked(api.switchMasiMarketCountry).mockResolvedValue({ ...LATVIA_ON, on: false });
    await open();
    expect(document.body).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Turn off Latvia' }));
    expect(row('Latvia').getByText(/^Turn Latvia off\?/)).toHaveFocus();
    await userEvent.click(row('Latvia').getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Turn off Latvia' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Turn off Latvia' }));
    await userEvent.click(row('Latvia').getByRole('button', { name: 'Turn off Latvia' }));
    expect(await screen.findByRole('button', { name: 'Turn on Latvia' })).toHaveFocus();
  });

  it("leaves another country's question open when an answer comes, and asks masi once", async () => {
    let answer!: (c: MasiMarketCountry) => void;
    vi.mocked(api.switchMasiMarketCountry).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on Austria' }));
    await userEvent.click(row('Austria').getByRole('button', { name: 'Turn on Austria' }));
    await userEvent.click(row('Austria').getByRole('button', { name: 'Turn on Austria' }));
    await userEvent.click(screen.getByRole('button', { name: 'Turn on Finland' }));
    answer(country('AT', 'Austria', { on: true, everOn: true }));
    expect(await screen.findByRole('button', { name: 'Turn off Austria' })).toBeInTheDocument();
    expect(row('Finland').getByText(/^Turn Finland on\?/)).toBeInTheDocument();
    expect(api.switchMasiMarketCountry).toHaveBeenCalledTimes(1);
  });

  it('says why there is no list when the countries could not be read', async () => {
    vi.mocked(api.fetchMasiMarketCountries).mockRejectedValue(new Error('masi is away'));
    renderAt('/masi/admin', '/masi/admin', <MasiAdmin />);
    expect(await screen.findByRole('alert')).toHaveTextContent('masi is away');
  });
});
