// ============================================
// Types of the store (shop) and of the staff users.
// They match the backend (backend Readme section 7.2 for the store, section 15 for staff).
// If the backend adds a new value, add it here too.
// ============================================

export type InstallationStatus = 'pending' | 'installed' | 'reinstalled' | 'uninstalled';
export type AppPlan = 'free' | 'starter' | 'pro' | 'enterprise';
export type BillingStatus =
    | 'free'
    | 'trialing'
    | 'pending'
    | 'active'
    | 'paused'
    | 'cancelled'
    | 'expired';

// What GET /api/store answers.
export interface StoreInfo {
    shopDomain: string;
    shopName: string | null;
    installationStatus: InstallationStatus;
    onboardingCompleted: boolean;
    appPlan: AppPlan;
    billingStatus: BillingStatus;
}

export type StaffRole = 'support' | 'admin';
export type StaffStatus = 'active' | 'disabled';

// One staff user, as GET /internal/staff/users shows it. Never a password or a 2FA secret.
export interface StaffUser {
    staffId: number;
    username: string;
    role: StaffRole;
    status: StaffStatus;
    totpEnabled: boolean;
    isLocked: boolean;
    createdAt: string;
}