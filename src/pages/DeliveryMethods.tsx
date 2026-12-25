import LoadingScreen from '@/components/LoadingScreen';
import { useApiGet } from '@/hooks/useApiGet';
import useSafeNavigate from '@/hooks/useSafeNavigate';
import { daysText, plural } from '@/lib/summary';
import type { DeliverySettings } from '@/types/deliverySettings';

const PATH = '/api/delivery-settings';

const DeliveryMethods = () => {
    const navigate = useSafeNavigate();
    const { data, error, isLoading, reload } = useApiGet<DeliverySettings>(PATH);

    if (isLoading && !data) return <LoadingScreen />;
    if (error || !data) {
        return (
            <s-page heading="Delivery methods">
                <s-banner tone="critical" heading="Could not load settings">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={() => void reload()}>Try again</s-button>
                </s-banner>
            </s-page>
        );
    }

    const { pickup, local_delivery: local, shipping, locations } = data;
    const activeLocations = locations.filter((l) => l.isActive).length;

    const cards = [
        {
            path: '/delivery/pickup',
            icon: 'store' as const,
            name: pickup.displayName,
            enabled: pickup.enabled,
            summary: pickup.enabled
                ? `${plural(activeLocations, 'active location')}${activeLocations === 0 ? ' (add one)' : ''}`
                : 'Customers collect their order from your store.',
        },
        {
            path: '/delivery/local',
            icon: 'location' as const,
            name: local.displayName,
            enabled: local.enabled,
            summary: local.enabled
                ? `${plural(local.postcodes.length, 'ZIP or PIN code')} · ${daysText(local.schedule.weekdays)}`
                : 'You deliver to customers in your own area.',
        },
        {
            path: '/delivery/shipping',
            icon: 'package' as const,
            name: shipping.displayName,
            enabled: shipping.enabled,
            summary: shipping.enabled
                ? `Dispatch ${daysText(shipping.schedule.dispatchDays)} · ${plural(shipping.schedule.transitDays, 'day')} in transit`
                : 'A courier delivers the order. Customers choose a delivery date.',
        },
    ];

    return (
        <s-page heading="Delivery methods">
            <s-paragraph color="subdued">
                Choose how customers can get their order. Turn on the ones you offer and set the days, times and rules for each.
            </s-paragraph>
            {cards.map((card) => (
                <s-section key={card.path}>
                    <s-stack direction="inline" justifyContent="space-between" alignItems="center" gap="base">
                        <s-stack direction="inline" alignItems="center" gap="base">
                            <s-icon type={card.icon} />
                            <s-stack gap="small-500">
                                <s-stack direction="inline" alignItems="center" gap="small-200">
                                    <s-heading>{card.name}</s-heading>
                                    <s-badge tone={card.enabled ? 'success' : 'neutral'}>{card.enabled ? 'On' : 'Off'}</s-badge>
                                </s-stack>
                                <s-text color="subdued">{card.summary}</s-text>
                            </s-stack>
                        </s-stack>
                        <s-button variant={card.enabled ? 'secondary' : 'primary'} onClick={() => navigate(card.path)}>
                            {card.enabled ? 'Manage' : 'Set up'}
                        </s-button>
                    </s-stack>
                </s-section>
            ))}
        </s-page>
    );
};

export default DeliveryMethods;