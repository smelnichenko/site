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

  it("says masi's refusal, the country as it was", async () => {
    vi.mocked(api.switchMasiMarketCountry).mockRejectedValue(
      new Error('Austria (AT) is not ready: its places are being loaded now'),
    );
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on Austria' }));
    await userEvent.click(row('Austria').getByRole('button', { name: 'Turn on Austria' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('its places are being loaded now');
    expect(row('Austria').getByText('never on')).toBeInTheDocument();
  });
});
