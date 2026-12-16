// What a customer can choose for one method. Used by the admin preview and by the storefront (App Proxy).
import * as repo from '../repositories/delivery-settings.repository';
import { computeAvailability, isPostcodeServed } from './delivery-dates.service';
import type { MethodName } from './delivery-dates.service';
import type { Store } from '../models/store.model';

export interface AvailabilityQuery {
    method: MethodName;
    locationId?: number;
    postcode?: string;
}

type Result = { status: 200; body: Record<string, unknown> } | { status: 404; body: { error: string } };

export async function buildAvailability(store: Store, query: AvailabilityQuery, now = new Date()): Promise<Result> {
    const { settings } = await repo.getSettings(store.store_id);
    const base = { method: query.method, now, timezone: store.timezone };
    const none = { dates: [], dispatchDate: null };

    if (query.method === 'pickup') {
        const locations = await repo.listLocations(store.store_id);
        const location = query.locationId
            ? locations.find((l) => l.id === query.locationId)
            : locations.find((l) => l.isActive);
        if (!location) return { status: 404, body: { error: 'Location not found' } };

        const enabled = settings.pickup.enabled && location.isActive;
        return {
            status: 200,
            body: {
                ...base,
                enabled,
                ...(enabled
                    ? computeAvailability({ ...base, ...settings.pickup, schedule: location.schedule })
                    : none),
            },
        };
    }

    const method = settings[query.method];
    const served =
        query.method === 'local_delivery' && query.postcode
            ? isPostcodeServed(settings.local_delivery.postcodes, query.postcode)
            : null;
    return {
        status: 200,
        body: {
            ...base,
            enabled: method.enabled,
            served,
            ...(!method.enabled || served === false ? none : computeAvailability({ ...base, ...method })),
        },
    };
}