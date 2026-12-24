/**
 * The masi pages - and the monitor's RSS feed and settings pages - as the app shows them — the real components under the real stylesheet, in the app's
 * <main className="container"> — at the route `?path=` names. No login: the layout test answers the pages'
 * API calls itself (layout/fixtures.ts), so the pages render whatever they would render with that data.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../src/index.css';
import App from '../src/App';
import { LoadingProvider } from '../src/contexts/LoadingProvider';
import MonitorConfig from '../src/pages/MonitorConfig';
import RssFeedDetail from '../src/pages/RssFeedDetail';
import { AuthContext, type AuthContextType } from '../src/contexts/AuthContext';
import MasiAdmin from '../src/pages/masi/MasiAdmin';
import MasiCalendar from '../src/pages/masi/MasiCalendar';
import MasiCompanies from '../src/pages/masi/MasiCompanies';
import MasiCompanyDetail from '../src/pages/masi/MasiCompanyDetail';
import MasiCv from '../src/pages/masi/MasiCv';
import MasiJobDetail from '../src/pages/masi/MasiJobDetail';
import MasiActivity from '../src/pages/masi/MasiActivity';
import MasiBookings from '../src/pages/masi/MasiBookings';
import MasiJobs from '../src/pages/masi/MasiJobs';
import MasiListings from '../src/pages/masi/MasiListings';
import MasiPackages from '../src/pages/masi/MasiPackages';
import MasiPersonDetail from '../src/pages/masi/MasiPersonDetail';
import MasiPersons from '../src/pages/masi/MasiPersons';
import MasiSettings from '../src/pages/masi/MasiSettings';
import MasiSources from '../src/pages/masi/MasiSources';
import MasiSourceDetail, { MasiSourceByKey } from '../src/pages/masi/MasiSourceDetail';
import MasiDashboard from '../src/pages/masi/MasiDashboard';
import MasiReportDetail from '../src/pages/masi/MasiReportDetail';
import MasiReports from '../src/pages/masi/MasiReports';

const asked = new URLSearchParams(location.search);
const path = asked.get('path') ?? '/masi/cv';
/** An admin's session: what the tab bar reads of it. */
const admin = { hasPermission: () => true } as unknown as AuthContextType;
/**
 * The whole app under its top bar (`&app=1`), every link it can have in it - or a user's four (`&links=4`) - and the
 * user's e-mail as `&email=` says.
 */
const FOUR = ['METRICS', 'JOBS'];
const everything = {
  email: asked.get('email') ?? 'firstname.lastname@example.com',
  uuid: 'u1',
  permissions: ['METRICS'],
  isAuthenticated: true,
  initializing: false,
  logout: () => undefined,
  hasPermission: (permission: string) => asked.get('links') !== '4' || FOUR.includes(permission),
} as unknown as AuthContextType;
const root = document.getElementById('root');
if (root && asked.has('app')) {
  createRoot(root).render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext value={everything}>
          <LoadingProvider>
            <App />
          </LoadingProvider>
        </AuthContext>
      </MemoryRouter>
    </StrictMode>,
  );
} else if (root) {
  createRoot(root).render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <main className="container">
          <Routes>
            <Route path="/masi" element={<MasiDashboard />} />
            <Route path="/masi/settings" element={<MasiSettings />} />
            <Route
              path="/masi/admin"
              element={
                <AuthContext value={admin}>
                  <MasiAdmin />
                </AuthContext>
              }
            />
            <Route path="/masi/calendar" element={<MasiCalendar />} />
            <Route path="/masi/companies" element={<MasiCompanies />} />
            <Route path="/masi/companies/:id" element={<MasiCompanyDetail />} />
            <Route path="/masi/cv" element={<MasiCv />} />
            <Route path="/masi/jobs" element={<MasiJobs />} />
            <Route path="/masi/jobs/:id" element={<MasiJobDetail />} />
            <Route path="/masi/listings" element={<MasiListings />} />
            <Route path="/masi/bookings" element={<MasiBookings />} />
            <Route path="/masi/activity" element={<MasiActivity />} />
            <Route path="/masi/packages" element={<MasiPackages />} />
            <Route path="/masi/reports" element={<MasiReports />} />
            <Route path="/masi/reports/:id" element={<MasiReportDetail />} />
            <Route path="/masi/persons" element={<MasiPersons />} />
            <Route path="/masi/sources" element={<MasiSources />} />
            <Route path="/masi/sources/:id" element={<MasiSourceDetail />} />
            <Route path="/masi/sources/key/:key" element={<MasiSourceByKey />} />
            <Route path="/masi/persons/:id" element={<MasiPersonDetail />} />
            <Route path="/rss/:feedName" element={<RssFeedDetail />} />
            <Route
              path="/config"
              element={
                <LoadingProvider>
                  <MonitorConfig />
                </LoadingProvider>
              }
            />
          </Routes>
        </main>
      </MemoryRouter>
    </StrictMode>,
  );
}
