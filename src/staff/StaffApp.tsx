// ============================================
// StaffApp
// The routes of the staff screens (README section 6). Only used when the app is NOT embedded and the
// address starts with /staff (see NonEmbeddedApp). The staff pages never call /api/store.
//
//   /staff/login        StaffLogin
//   /staff/setup-2fa    StaffSetupTwoFactor
//   /staff/2fa          StaffTwoFactor
//   /staff/open         StaffOpenStore       (needs a login)
//   /staff/users        StaffUsers           (needs a login, admin only)
//   /staff              goes to /staff/open when logged in, to /staff/login when not
//
// A page after login checks the saved staff-session first. If it is missing or ended, it goes to the
// login. This is only for a clean screen: the BACKEND checks the cookie and the role on every call.
// ============================================

import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { getStaffSession } from '@/lib/staffSession';
import StaffLayout from '@/staff/StaffLayout';
import StaffLogin from '@/staff/StaffLogin';
import StaffOpenStore from '@/staff/StaffOpenStore';
import StaffSetupTwoFactor from '@/staff/StaffSetupTwoFactor';
import StaffTwoFactor from '@/staff/StaffTwoFactor';
import StaffUsers from '@/staff/StaffUsers';

// The pages that need a login, inside the staff layout.
const RequireStaff = () => {
  const session = getStaffSession();
  if (!session) return <Navigate to="/staff/login" replace />;

  return (
    <StaffLayout session={session}>
      <Outlet />
    </StaffLayout>
  );
};

// Only an admin may see the staff list.
const RequireAdmin = () => {
  if (getStaffSession()?.role !== 'admin') return <Navigate to="/staff/open" replace />;
  return <Outlet />;
};

const StaffIndex = () => <Navigate to={getStaffSession() ? '/staff/open' : '/staff/login'} replace />;

const StaffApp = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/staff" element={<StaffIndex />} />
        <Route path="/staff/login" element={<StaffLogin />} />
        <Route path="/staff/setup-2fa" element={<StaffSetupTwoFactor />} />
        <Route path="/staff/2fa" element={<StaffTwoFactor />} />

        <Route element={<RequireStaff />}>
          <Route path="/staff/open" element={<StaffOpenStore />} />
          <Route element={<RequireAdmin />}>
            <Route path="/staff/users" element={<StaffUsers />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/staff" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default StaffApp;