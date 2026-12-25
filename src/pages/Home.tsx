// Home: what to do next, and how the app is doing.
import { useState } from 'react';
import LoadingScreen from '@/components/LoadingScreen';
import { useApiGet } from '@/hooks/useApiGet';
import useSafeNavigate from '@/hooks/useSafeNavigate';
import { isEmbedded } from '@/lib/environment';
import { plural } from '@/lib/summary';
import type { DeliverySettings, OrderScheduleList } from '@/types/deliverySettings';

// "I added the widget in my theme": the app cannot see the theme, so the merchant tells us.
const doneKey = (shop: string) => `dd-widget-added:${shop}`;
const readDone = (shop: string) => {
  try {
    return localStorage.getItem(doneKey(shop)) === '1';
  } catch {
    return false;
  }
};

interface Step {
  id: string;
  title: string;
  text: string;
  done: boolean;
  button: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
}

const Home = () => {
  const navigate = useSafeNavigate();
  const settings = useApiGet<DeliverySettings>('/api/delivery-settings');
  const orders = useApiGet<OrderScheduleList>('/api/order-schedules?when=all&page=1');
  const [widgetDone, setWidgetDone] = useState<boolean | null>(null);

  if ((settings.isLoading && !settings.data) || (orders.isLoading && !orders.data)) return <LoadingScreen />;
  if (settings.error || !settings.data) {
    return (
      <s-page heading="Delivery Scheduler">
        <s-banner tone="critical" heading="Could not load your settings">
          <s-paragraph>{settings.error}</s-paragraph>
          <s-button onClick={() => void settings.reload()}>Try again</s-button>
        </s-banner>
      </s-page>
    );
  }

  const { pickup, local_delivery: local, shipping, locations, appEnabled } = settings.data;
  const shop = orders.data?.shopDomain ?? '';
  const apiKey = document.querySelector<HTMLMetaElement>('meta[name="shopify-api-key"]')?.content ?? '';
  const editorPath = `themes/current/editor?context=apps&activateAppId=${apiKey}/delivery-widget`;
  const editorUrl = isEmbedded() ? `shopify://admin/${editorPath}` : `https://${shop}/admin/${editorPath}`;
  const widgetAdded = widgetDone ?? (shop ? readDone(shop) : false);
  const totalOrders = orders.data?.total ?? 0;

  const anyMethod = pickup.enabled || local.enabled || shipping.enabled;
  const steps: Step[] = [
    {
      id: 'methods',
      title: 'Choose your delivery methods',
      text: 'Turn on store pickup, local delivery or shipping, and set the days and times.',
      done: anyMethod,
      button: { label: 'Open delivery methods', onClick: () => navigate('/delivery') },
    },
  ];
  if (pickup.enabled) {
    steps.push({
      id: 'location',
      title: 'Add a pickup location',
      text: 'Customers need a place to collect their order.',
      done: locations.some((l) => l.isActive),
      button: { label: 'Add location', onClick: () => navigate('/delivery/pickup') },
    });
  }
  if (local.enabled) {
    steps.push({
      id: 'area',
      title: 'Add your delivery area',
      text: 'List the ZIP or PIN codes you deliver to.',
      done: local.postcodes.length > 0,
      button: { label: 'Add codes', onClick: () => navigate('/delivery/local') },
    });
  }
  steps.push(
    {
      id: 'widget',
      title: 'Add the widget to your cart page',
      text: 'In the theme editor, switch on Delivery widget under App embeds, then save.',
      done: widgetAdded,
      button: { label: 'Open theme editor', onClick: () => window.open(editorUrl, '_top') },
      secondary: {
        label: widgetAdded ? 'Mark as not done' : 'Mark as done',
        onClick: () => {
          const next = !widgetAdded;
          setWidgetDone(next);
          try {
            if (next) localStorage.setItem(doneKey(shop), '1');
            else localStorage.removeItem(doneKey(shop));
          } catch {
            /* the choice only lasts until the page is closed */
          }
        },
      },
    },
    {
      id: 'order',
      title: 'Place a test order',
      text: 'Order from your store with a delivery choice, then check that it appears under Scheduled orders.',
      done: totalOrders > 0,
      button: { label: 'Scheduled orders', onClick: () => navigate('/delivery/orders') },
    },
  );

  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;
  // The first step that is not done is the one to do now.
  const current = steps.find((s) => !s.done)?.id;

  return (
    <s-page heading="Delivery Scheduler">
      {!appEnabled && (
        <s-banner tone="warning" heading="The widget is switched off">
          <s-paragraph>Customers do not see the delivery options in your store.</s-paragraph>
          <s-button onClick={() => navigate('/delivery/general')}>Open settings</s-button>
        </s-banner>
      )}

      <s-section heading={allDone ? 'Setup complete' : 'Set up your delivery options'}>
        <s-stack gap="base">
          <s-text color="subdued">{`${doneCount} of ${steps.length} steps done`}</s-text>
          <s-divider />
          {steps.map((step, index) => (
            <s-stack key={step.id} gap="small-200">
              <s-stack direction="inline" justifyContent="space-between" alignItems="center" gap="base">
                <s-stack gap="small-500">
                  <s-stack direction="inline" alignItems="center" gap="small-200">
                    <s-text type="strong">{`${index + 1}. ${step.title}`}</s-text>
                    <s-badge tone={step.done ? 'success' : 'neutral'}>{step.done ? 'Done' : 'To do'}</s-badge>
                  </s-stack>
                  <s-text color="subdued">{step.text}</s-text>
                </s-stack>
                <s-stack direction="inline" gap="small-200">
                  {step.secondary && <s-button variant="tertiary" onClick={step.secondary.onClick}>{step.secondary.label}</s-button>}
                  <s-button variant={step.id === current ? 'primary' : 'secondary'} onClick={step.button.onClick}>
                    {step.button.label}
                  </s-button>
                </s-stack>
              </s-stack>
              {index < steps.length - 1 && <s-divider />}
            </s-stack>
          ))}
        </s-stack>
      </s-section>

      <s-section heading="At a glance">
        <s-stack gap="base">
          {[
            { name: pickup.displayName, on: pickup.enabled, path: '/delivery/pickup' },
            { name: local.displayName, on: local.enabled, path: '/delivery/local' },
            { name: shipping.displayName, on: shipping.enabled, path: '/delivery/shipping' },
          ].map((m) => (
            <s-stack key={m.path} direction="inline" justifyContent="space-between" alignItems="center">
              <s-stack direction="inline" alignItems="center" gap="small-200">
                <s-text>{m.name}</s-text>
                <s-badge tone={m.on ? 'success' : 'neutral'}>{m.on ? 'On' : 'Off'}</s-badge>
              </s-stack>
              <s-button variant="tertiary" onClick={() => navigate(m.path)}>Manage</s-button>
            </s-stack>
          ))}
          <s-divider />
          <s-stack direction="inline" justifyContent="space-between" alignItems="center">
            <s-text>{plural(totalOrders, 'order')} with a delivery choice</s-text>
            <s-button variant="tertiary" onClick={() => navigate('/delivery/orders')}>View orders</s-button>
          </s-stack>
        </s-stack>
      </s-section>
    </s-page>
  );
};

export default Home;