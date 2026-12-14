// ============================================
// Hook: useCanEdit
//
// true  inside Shopify Admin (a merchant can always change data),
// true  in a support session of an admin,
// false in a support session of a "support" user (read only).
//
// Use it to hide or disable every button that changes data. The backend still checks every call:
// this only keeps the screen clean (README section 7).
// ============================================

import { isEmbedded } from '@/lib/environment';
import { getSupportSession } from '@/lib/supportSession';

const useCanEdit = (): boolean => {
    if (isEmbedded()) return true;
    return getSupportSession()?.canEdit === true;
};

export default useCanEdit;