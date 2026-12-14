import { useContext } from 'react';
import { StoreContext, type StoreContextValue } from '@/contexts/storeContext';

// Gives { store, refreshStore }. Only works inside <StoreProvider>.
const useStore = (): StoreContextValue => {
    const value = useContext(StoreContext);
    if (!value) throw new Error('useStore must be used inside <StoreProvider>');
    return value;
};

export default useStore;