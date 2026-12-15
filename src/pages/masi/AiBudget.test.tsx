import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MasiAiBudget } from '../../services/api';

vi.mock('../../services/api', () => ({
  fetchMasiAiBudget: vi.fn(),
  patchMasiAiBudget: vi.fn(),
}));
const api = await import('../../services/api');
const { default: AiBudget } = await import('./AiBudget');

const b = (value: number, configured: number, set: boolean, spent: number) => ({
  value,
  configured,
  set,
  spent,
});

/** The budgets as masi answers: a day set here, the rest the deployment's. */
function budget(over: Partial<MasiAiBudget> = {}): MasiAiBudget {
  return {
    daily: b(4, 2.3, true, 0.84),
    monthly: b(31.4, 25, false, 18.4),
    shares: {
      EXTRACT: b(0.3, 0.3, false, 0.12),
      ENRICH: b(0.1, 0.1, false, 0),
      SCORE: b(0.2, 0.2, false, 0.31),
      MATCH: b(0.25, 0.25, false, 0.4),
    },
    ...over,
  };
}

const DAY = 'Day (USD, UTC day)';
const MONTH = 'Month (USD, UTC month)';
const SCORE = 'SCORE share of the day (the analysis lane)';

/** The box opened as the operator opens it: its one line pressed. */
async function opened() {
  await userEvent.click(await screen.findByText(/^Budget: day/));
}

describe('AiBudget', () => {
  beforeEach(() => {
    vi.mocked(api.fetchMasiAiBudget).mockReset();
    vi.mocked(api.patchMasiAiBudget).mockReset();
  });

  it('shows each budget with what was spent against it and whose value it is', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    render(<AiBudget />);
    // closed, it is one line: the day and the month in force
    expect(await screen.findByText('Budget: day $4.00 · month $31.40')).toBeInTheDocument();
    await opened();
    expect(await screen.findByRole('spinbutton', { name: DAY })).toHaveValue(4);
    expect(screen.getByRole('spinbutton', { name: DAY })).toHaveAccessibleDescription(
      '$0.84 spent today · set here',
    );
    expect(screen.getByRole('spinbutton', { name: MONTH })).toHaveAccessibleDescription(
      "$18.40 spent this month · the deployment's",
    );
    expect(screen.getByRole('spinbutton', { name: SCORE })).toHaveValue(0.2);
    expect(screen.getByRole('spinbutton', { name: SCORE })).toHaveAccessibleDescription(
      "$0.31 spent today · the deployment's",
    );
    expect(screen.getByRole('group', { name: 'Budget' })).toBeInTheDocument();
  });

  it('saves only what changed', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    vi.mocked(api.patchMasiAiBudget).mockResolvedValue(budget({ monthly: b(40, 25, true, 18.4) }));
    render(<AiBudget />);
    await opened();
    const month = await screen.findByRole('spinbutton', { name: MONTH });
    await userEvent.clear(month);
    await userEvent.type(month, '40');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.patchMasiAiBudget).toHaveBeenCalledExactlyOnceWith({ monthly: 40 });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');
  });

  it('refuses a field with no number - never sends it as cleared', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    render(<AiBudget />);
    await opened();
    await userEvent.clear(await screen.findByRole('spinbutton', { name: DAY }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.patchMasiAiBudget).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Day (USD, UTC day): not a number - nothing saved',
    );
  });

  it('refuses what the browser could not read as a number ("1,5"): its flag, not the value', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    render(<AiBudget />);
    await opened();
    const month = await screen.findByRole('spinbutton', { name: MONTH });
    // the browser keeps an unreadable entry out of the value and says so in validity.badInput
    Object.defineProperty(month, 'validity', { value: { badInput: true }, configurable: true });
    fireEvent.change(month, { target: { value: '1.5' } }); // what the browser flagged counts, whatever the value says
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.patchMasiAiBudget).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Month (USD, UTC month): not a number');
  });

  it("hands a set field back to the deployment's value by its own button", async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    vi.mocked(api.patchMasiAiBudget).mockResolvedValue(budget({ daily: b(2.3, 2.3, false, 0.84) }));
    render(<AiBudget />);
    await opened();
    // only a field set here has the button: the month is the deployment's already
    expect(
      screen.queryByRole('button', {
        name: /^Month \(USD, UTC month\): use the deployment's value/,
      }),
    ).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: "Day (USD, UTC day): use the deployment's value (2.3)" }),
    );
    expect(api.patchMasiAiBudget).toHaveBeenCalledExactlyOnceWith({ daily: null });
    expect(await screen.findByRole('spinbutton', { name: DAY })).toHaveValue(2.3);
    expect(screen.queryByRole('button', { name: /use the deployment's value/ })).toBeNull();
  });

  it('says why masi refused a change, the fields as typed', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    vi.mocked(api.patchMasiAiBudget).mockRejectedValue(
      new Error(
        'the shares add up to 0.95 of the day; at most 0.85 leaves the tune and the letter room',
      ),
    );
    render(<AiBudget />);
    await opened();
    const score = await screen.findByRole('spinbutton', { name: SCORE });
    await userEvent.clear(score);
    await userEvent.type(score, '0.3');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.patchMasiAiBudget).toHaveBeenCalledExactlyOnceWith({ shares: { SCORE: 0.3 } });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'the shares add up to 0.95 of the day',
    );
    expect(score).toHaveValue(0.3);
  });

  it('sends nothing when nothing changed', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockResolvedValue(budget());
    render(<AiBudget />);
    await screen.findByRole('spinbutton', { name: DAY });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.patchMasiAiBudget).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Nothing changed');
  });

  it('says a failed load', async () => {
    vi.mocked(api.fetchMasiAiBudget).mockRejectedValue(new Error('masi is down'));
    render(<AiBudget />);
    expect(await screen.findByRole('alert')).toHaveTextContent('masi is down');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
