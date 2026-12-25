// What a customer can choose for one method. Used by the admin preview and by the storefront (App Proxy).
import * as repo from '../repositories/delivery-settings.repository';
import * as orderRepo from '../repositories/order-schedule.repository';
import { addDays, computeAvailability, isPostcodeServed, localNow } from './delivery-dates.service';
import type { ScheduleInput } from './delivery-dates.service';
import type { MethodName } from './delivery-dates.service';
import type { Store } from '../models/store.model';

export interface AvailabilityQuery {
    method: MethodName;
    locationId?: number;
    postcode?: string;
}

// The number of booked orders is read only when a limit is set (a slot limit, or a limit per day).
async function bookedFor(store: Store, method: MethodName, locationId: number | null, schedule: ScheduleInput, now: Date) {
    const slotLimit = Object.values(schedule.timeSlots).some((slots) => slots?.some((slot) => slot[2] != null));
    const dayLimit = schedule.dailyOrderLimit != null;
    if (!slotLimit && !dayLimit) return {};
    const today = localNow(now, store.timezone).date;
    const last = addDays(today, schedule.bookingWindowDays);
    const [booked, dailyBooked] = await Promise.all([
        slotLimit ? orderRepo.bookedCounts(store.store_id, method, locationId, today, last) : undefined,
        dayLimit ? orderRepo.dailyCounts(store.store_id, method, locationId, today, last) : undefined,
    ]);
    return { booked, dailyBooked };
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
                    ? computeAvailability({
                          ...base,
                          ...settings.pickup,
                          schedule: location.schedule,
                          ...(await bookedFor(store, 'pickup', location.id, location.schedule, now)),
                      })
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
            ...(!method.enabled || served === false
                ? none
                : computeAvailability({ ...base, ...method, ...(await bookedFor(store, query.method, null, method.schedule, now)) })),
        },
    };
}