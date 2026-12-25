import { useEffect, useMemo, useState } from 'react';
import { checkedOf, valueOf } from '@/components/delivery/fields';
import { useApiGet } from '@/hooks/useApiGet';
import { isEmbedded } from '@/lib/environment';
import type { DeliveryMethod, OrderScheduleItem, OrderScheduleList } from '@/types/deliverySettings';

type When = 'upcoming' | 'past' | 'all';

const METHODS: Record<DeliveryMethod, string> = {
    pickup: 'Store pickup',
    local_delivery: 'Local delivery',
    shipping: 'Shipping',
};

const dayText = (iso: string | null) =>
    iso
        ? new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
        })
        : 'No date';

// Inside Shopify Admin the link opens the order in Admin. In a support session it opens a new tab.
const orderLink = (item: OrderScheduleItem, shopDomain: string) =>
    isEmbedded() ? `shopify://admin/orders/${item.orderId}` : `https://${shopDomain}/admin/orders/${item.orderId}`;

const ScheduledOrders = () => {
    const [when, setWhen] = useState<When>('upcoming');
    const [method, setMethod] = useState('');
    const [cancelled, setCancelled] = useState(false);
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);

    // The search starts after the person stops typing.
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setQ(search.trim());
            setPage(1);
        }, 400);
        return () => window.clearTimeout(timer);
    }, [search]);

    const path = useMemo(() => {
        const query = new URLSearchParams({ when, page: String(page), cancelled: cancelled ? '1' : '0' });
        if (method) query.set('method', method);
        if (q) query.set('q', q);
        return `/api/order-schedules?${query.toString()}`;
    }, [when, method, cancelled, q, page]);

    // The old list stays on screen while the new one loads.
    const { data, error, isLoading, reload } = useApiGet<OrderScheduleList>(path);

    const filter = (apply: () => void) => {
        apply();
        setPage(1);
    };
    const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

    return (
        <s-page heading="Scheduled orders">
            {error && (
                <s-banner tone="critical" heading="Could not load orders">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={reload}>Try again</s-button>
                </s-banner>
            )}

            <s-section padding="none">
                <s-table
                    paginate
                    loading={isLoading}
                    hasPreviousPage={page > 1}
                    hasNextPage={page < lastPage}
                    onPreviousPage={() => setPage((p) => Math.max(1, p - 1))}
                    onNextPage={() => setPage((p) => p + 1)}
                >
                    <s-stack slot="filters" direction="inline" gap="base" alignItems="end">
                        <s-search-field label="Search" labelAccessibilityVisibility="exclusive" placeholder="Order number, for example 1001"
                            value={search} onInput={(e) => setSearch(valueOf(e))} />
                        <s-select label="Delivery date" value={when} onChange={(e) => filter(() => setWhen(valueOf(e) as When))}>
                            <s-option value="upcoming">Upcoming</s-option>
                            <s-option value="past">Past</s-option>
                            <s-option value="all">All</s-option>
                        </s-select>
                        <s-select label="Method" value={method} onChange={(e) => filter(() => setMethod(valueOf(e)))}>
                            <s-option value="">All methods</s-option>
                            {Object.entries(METHODS).map(([value, label]) => (
                                <s-option key={value} value={value}>{label}</s-option>
                            ))}
                        </s-select>
                        <s-checkbox label="Show cancelled" checked={cancelled} onChange={(e) => filter(() => setCancelled(checkedOf(e)))} />
                    </s-stack>

                    <s-table-header-row>
                        <s-table-header listSlot="primary">Order</s-table-header>
                        <s-table-header listSlot="inline">Method</s-table-header>
                        <s-table-header listSlot="labeled">Date</s-table-header>
                        <s-table-header listSlot="labeled">Time</s-table-header>
                        <s-table-header listSlot="labeled">Pickup location</s-table-header>
                        <s-table-header listSlot="secondary">Status</s-table-header>
                    </s-table-header-row>
                    <s-table-body>
                        {data?.items.map((item) => (
                            <s-table-row key={item.orderId}>
                                <s-table-cell>
                                    <s-link href={orderLink(item, data.shopDomain)} target={isEmbedded() ? undefined : '_blank'}>
                                        {item.orderName ?? `Order ${item.orderId}`}
                                    </s-link>
                                </s-table-cell>
                                <s-table-cell>{METHODS[item.method]}</s-table-cell>
                                <s-table-cell>{dayText(item.date)}</s-table-cell>
                                <s-table-cell>{item.slotStart ? (item.slotEnd ? `${item.slotStart} - ${item.slotEnd}` : item.slotStart) : '-'}</s-table-cell>
                                <s-table-cell>{item.locationName ?? '-'}</s-table-cell>
                                <s-table-cell>
                                    <s-stack gap="small-500">
                                        {item.cancelled && <s-badge tone="critical">Cancelled</s-badge>}
                                        {!item.cancelled && <s-badge tone="success">Scheduled</s-badge>}
                                    </s-stack>
                                </s-table-cell>
                            </s-table-row>
                        ))}
                    </s-table-body>
                </s-table>
                {data && data.items.length === 0 && !isLoading && (
                    <s-box padding="large">
                        <s-text color="subdued">
                            {q || method || cancelled || when !== 'upcoming'
                                ? 'No orders match these filters.'
                                : 'No scheduled orders yet. They appear here when a customer places an order with a delivery choice.'}
                        </s-text>
                    </s-box>
                )}
            </s-section>
            {data && <s-text color="subdued">{data.total} order(s).</s-text>}
        </s-page>
    );
};

export default ScheduledOrders;