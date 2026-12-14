// ============================================
// App
// The first decision (README section 3): is the app inside Shopify Admin?
//   yes -> the merchant app: App Bridge, then GET /api/store, then the pages.
//   no  -> NonEmbeddedApp (staff screens, support mode, or the Blocked screen), loaded lazily
//          so the embedded app never downloads staff or support code.
// ============================================

import { lazy, Suspense } from 'react';
import AppBridgeProvider from '@/providers/AppBridgeProvider';
import StoreProvider from '@/providers/StoreProvider';
import AppRouter from '@/router/AppRouter';
import LoadingScreen from '@/components/LoadingScreen';
import { isEmbedded } from '@/lib/environment';

const NonEmbeddedApp = lazy(() => import('@/NonEmbeddedApp'));

const App = () => {
  if (!isEmbedded()) {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <NonEmbeddedApp />
      </Suspense>
    );
  }

  return (
    <AppBridgeProvider>
      {/* GET /api/store runs first. The pages are shown only after it works. */}
      <StoreProvider>
        <AppRouter />
      </StoreProvider>
    </AppBridgeProvider>
  );
};

export default App;