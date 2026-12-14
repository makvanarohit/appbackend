import { createContext } from 'react';
import type { StoreInfo } from '@/types/store';

export interface StoreContextValue {
    // The store, as GET /api/store answered it.
    store: StoreInfo;
    // Asks GET /api/store again. Throws an ApiError when it fails.
    refreshStore: () => Promise<void>;
}

export const StoreContext = createContext<StoreContextValue | null>(null);