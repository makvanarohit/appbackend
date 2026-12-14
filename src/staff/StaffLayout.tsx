// ============================================
// StaffLayout
// The frame of the staff screens after login: a header with the username and role, the links,
// and Logout. Also exports AuthCard, the centered card used by the login and 2FA screens.
// Uses only Polaris web components, no custom CSS.
//
// Logout: POST /internal/staff/logout, clear both sessions, go to /staff/login.
// The backend ends ALL logins and support tokens of this user, so every tab of that user stops.
// ============================================

import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { logoutAndLeave } from '@/lib/staffApi';
import type { StaffSession } from '@/lib/staffSession';

interface StaffLayoutProps {
  session: StaffSession;
  children: ReactNode;
}

const StaffLayout = ({ session, children }: StaffLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();

  const links = [
    { label: 'Open a shop', path: '/staff/open' },
    // The backend refuses the staff list for a "support" user anyway. This only keeps the menu clean.
    ...(session.role === 'admin' ? [{ label: 'Staff', path: '/staff/users' }] : []),
  ];

  return (
    <s-box background="subdued" minBlockSize={`${window.innerHeight}px`}>
      {/* Header */}
      <s-box background="base" padding="small-200 base">
        <s-stack direction="inline" alignItems="center" justifyContent="space-between" gap="base">
          {/* Left side: title and links */}
          <s-stack direction="inline" alignItems="center" gap="base">
            <s-text type="strong">Staff panel</s-text>
            <s-stack direction="inline" alignItems="center" gap="small-200">
              {links.map((link) => (
                <s-button
                  key={link.path}
                  variant={location.pathname === link.path ? 'primary' : 'tertiary'}
                  onClick={() => navigate(link.path)}
                >
                  {link.label}
                </s-button>
              ))}
            </s-stack>
          </s-stack>

          {/* Right side: user and Logout */}
          <s-stack direction="inline" alignItems="center" gap="base">
            <s-text color="subdued">
              {session.username} ({session.role})
            </s-text>
            <s-button
              variant="tertiary"
              tone="critical"
              onClick={() => {
                void logoutAndLeave();
              }}
            >
              Logout
            </s-button>
          </s-stack>
        </s-stack>
      </s-box>
      <s-divider />

      {/* Page content: s-page gives the centered width and the spacing */}
      <s-page inlineSize="base">{children}</s-page>
    </s-box>
  );
};

export default StaffLayout;

// A centered card for the screens before login (login, 2FA setup, 2FA code).
export const AuthCard = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <s-stack alignItems="center" justifyContent="center" minBlockSize="100%" padding="large-500">
    <s-box background="base" border="base" borderRadius="large" padding="large" inlineSize="460px">
      <s-stack gap="base">
        <s-stack direction="inline" alignItems="center" gap="small-200">
          <s-icon type="shield-check-mark" />
          <s-heading>{heading}</s-heading>
        </s-stack>
        {children}
      </s-stack>
    </s-box>
  </s-stack>
);