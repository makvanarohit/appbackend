// ============================================
// Home Page
// Built with Polaris web components:
// - <s-page> supplies the layout AND configures the
//   native admin title bar (heading + primary action)
// - showToast/setLoading (src/lib/shopifyBridge.ts) wrap
//   window.shopify.toast/loading safely
//
// The store data comes from StoreProvider (GET /api/store).
// The Refresh button asks for it again. The onboarding banner
// calls PATCH /api/store/onboarding (no body, answer { success: true }).
// ============================================

import { useState } from 'react';
import useAuthenticatedFetch from '@/hooks/useAuthenticatedFetch';
import useCanEdit from '@/hooks/useCanEdit';
import useStore from '@/hooks/useStore';
import { setLoading, showToast } from '@/lib/shopifyBridge';

const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong');

// The Home page: for a merchant inside Shopify Admin, or for our staff in a support session.
const Home = () => {
  const { store, refreshStore } = useStore();
  // false for a "support" user in a support session: the button that changes data is hidden.
  const canEdit = useCanEdit();
  const { apiJson } = useAuthenticatedFetch();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setError(null);
    setLoading(true);
    try {
      await refreshStore();
      showToast('Store data refreshed');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      showToast(message, { isError: true });
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  };

  const handleCompleteOnboarding = async () => {
    setIsCompleting(true);
    setError(null);
    setLoading(true);
    try {
      await apiJson<{ success: boolean }>('/api/store/onboarding', { method: 'PATCH' });
      await refreshStore();
      showToast('Onboarding completed');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      showToast(message, { isError: true });
    } finally {
      setIsCompleting(false);
      setLoading(false);
    }
  };

  return (
    <s-page heading="Dashboard">
      {/* Reflected into the native admin title bar automatically.
          The primary-action slot only accepts one variant="primary" button. */}
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={handleRefresh}
        loading={isRefreshing}
      >
        Refresh
      </s-button>

      {error && (
        <s-banner heading="Something went wrong" tone="critical">
          {error}
        </s-banner>
      )}

      {!store.onboardingCompleted && canEdit && (
        <s-banner heading="Onboarding" tone="info">
          Finish the first steps, then mark onboarding as done.
          <s-button
            slot="secondary-actions"
            variant="secondary"
            onClick={handleCompleteOnboarding}
            loading={isCompleting}
          >
            Mark onboarding as done
          </s-button>
        </s-banner>
      )}

      <s-section>
        <s-stack gap="base">
          <s-heading>Welcome to your app!</s-heading>
          <s-stack gap="small">
            <s-text>
              <strong>Shop:</strong> {store.shopName ?? store.shopDomain}
            </s-text>
            <s-text>
              <strong>Domain:</strong> {store.shopDomain}
            </s-text>
            <s-text>
              <strong>Status:</strong> {store.installationStatus}
            </s-text>
            <s-text>
              <strong>Plan:</strong> {store.appPlan}
            </s-text>
            <s-text>
              <strong>Billing:</strong> {store.billingStatus}
            </s-text>
          </s-stack>
        </s-stack>
      </s-section>
    </s-page>
  );
};

export default Home;