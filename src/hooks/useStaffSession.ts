import { useMemo, useSyncExternalStore } from 'react';
import { parseStaffSession, readStaffSessionRaw, subscribeStaffSession } from '@/lib/staffSession';
import type { StaffSession } from '@/types/staff';

// The current staff session, or null when nobody is logged in (or it has ended).
// It updates by itself after a login or a logout, also from another tab.
const useStaffSession = (): StaffSession | null => {
    const raw = useSyncExternalStore(subscribeStaffSession, readStaffSessionRaw);
    return useMemo(() => parseStaffSession(raw), [raw]);
};

export default useStaffSession;