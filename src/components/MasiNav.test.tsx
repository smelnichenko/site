import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextType } from '../contexts/AuthContext';
import MasiNav from './MasiNav';

vi.mock('./AiBanner', () => ({ default: () => null }));

function shownTo(permissions: string[], at = '/masi/settings') {
  const auth = {
    hasPermission: (p: string) => permissions.includes(p),
  } as unknown as AuthContextType;
  render(
    <AuthContext value={auth}>
      <MemoryRouter initialEntries={[at]}>
        <MasiNav />
      </MemoryRouter>
    </AuthContext>,
  );
}

describe('MasiNav', () => {
  it('shows the Admin tab to an admin alone, and everyone the Settings', () => {
    shownTo(['JOBS']);
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveClass('active');
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('leads an admin to the countries', () => {
    shownTo(['JOBS', 'MANAGE_USERS'], '/masi/admin');
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/masi/admin');
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveClass('active');
  });
});
