// Saves the delivery choice of an order in order_schedules, and checks it against the settings.
import { findByShopDomain } from '../repositories/store.repository';
import * as settingsRepo from '../repositories/delivery-settings.repository';
import * as orderRepo from '../repositories/order-schedule.repository';
import { parseChoice } from '../models/order-choice';
import type { ParsedChoice } from '../models/order-choice';
import type { PickupLocation, Settings } from '../models/delivery-settings.model';
import { computeAvailability } from './delivery-dates.service';
import type { MethodName } from './delivery-dates.service';
import type { OrderSummary, OrderTopic } from './order-webhook.service';

export interface Evaluated {
    method: MethodName;
    problems: string[];
    location: PickupLocation | null;
}

// Which method the order used: the code, or (if missing) the method name.
export function resolveMethod(choice: ParsedChoice, settings: Settings): MethodName | null {
    const byName = (['pickup', 'local_delivery', 'shipping'] as const).find(
        (m) => choice.methodName && settings[m].displayName.toLowerCase() === choice.methodName.toLowerCase(),
    );
    return choice.methodCode ?? byName ?? null;
}

// Pure: no database. "now" is the time the order was PLACED, so a late webhook does not break the cut-off.
export function evaluateChoice(
    choice: ParsedChoice,
    settings: Settings,
    locations: PickupLocation[],
    timezone: string | null,
    now: Date,
    booked?: Map<string, number>, // orders already booked in each slot, without this one
    dailyBooked?: Map<string, number>, // orders already booked for each day, without this one
): Evaluated | null {
    // The code is the safe way. The name is a fallback (a merchant can rename a method).
    const method = resolveMethod(choice, settings);
    if (!method) return null;

    const problems: string[] = [];
    const config = settings[method];
    if (!config.enabled) problems.push('method is switched off');

    let location: PickupLocation | null = null;
    let schedule = method === 'pickup' ? null : settings[method].schedule;
    if (method === 'pickup') {
        location = locations.find((l) => l.id === choice.locationId) ?? null;
        if (!location) problems.push('pickup location not found');
        else if (!location.isActive) problems.push('pickup location is switched off');
        schedule = location?.schedule ?? null;
    }

    if (schedule && config.datePicker) {
        const { dates } = computeAvailability({ method, datePicker: true, timePicker: config.timePicker, timeMode: config.timeMode, schedule, now, timezone, booked, dailyBooked });
        const row = dates.find((d) => d.date === choice.date);
        if (!choice.date) problems.push('no date');
        else if (!row) problems.push(`date ${choice.date} was not available (not offered, or full)`);
        else if (config.timePicker) {
            const slot = choice.slot;
            if (!slot) problems.push(config.timeMode === 'time' ? 'no time' : 'no time slot');
            else if (config.timeMode === 'time') {
                if (!row.times.includes(slot[0])) problems.push(`time ${slot[0]} was not available`);
            } else if (!row.slots.some((s) => s[0] === slot[0] && s[1] === slot[1])) {
                // A slot that is not in the list is either unknown or full.
                problems.push(`time ${slot[0]} - ${slot[1]} was not available (not offered, or full)`);
            }
        }
    }
    return { method, problems, location };
}

export async function saveOrderChoice(topic: OrderTopic, shopDomain: string, order: OrderSummary): Promise<void> {
    const choice = parseChoice(order.attributes);
    if (!choice) return; // an order without the widget

    const store = await findByShopDomain(shopDomain);
    if (!store) return;
    const [{ settings }, locations] = await Promise.all([settingsRepo.getSettings(store.store_id), settingsRepo.listLocations(store.store_id)]);

    // Only a NEW order is checked (settings can change later, and a merchant can edit an order).
    // A problem does not stop the order and is not saved: it goes to the log.
    const method = resolveMethod(choice, settings);
    // Slots with an order limit: how many orders are already booked (this order is not counted).
    const booked =
        method && choice.date && choice.slot?.[1]
            ? await orderRepo.bookedCounts(store.store_id, method, method === 'pickup' ? choice.locationId : null, choice.date, choice.date, order.id)
            : undefined;
    // A limit per day: how many orders are already booked for that day (this order is not counted).
    const dailyBooked =
        method && choice.date
            ? await orderRepo.dailyCounts(store.store_id, method, method === 'pickup' ? choice.locationId : null, choice.date, choice.date, order.id)
            : undefined;
    const checked = evaluateChoice(choice, settings, locations, store.timezone, order.createdAt ?? new Date(), booked, dailyBooked);
    if (!checked) {
        console.warn(`[orders] ${shopDomain} order ${order.id}: delivery choice has no known method, not saved`);
        return;
    }
    if (topic === 'ORDERS_CREATE' && checked.problems.length > 0) {
        console.warn(`[orders] ${shopDomain} order ${order.id}: delivery choice does not match the settings: ${checked.problems.join('; ')}`);
    }

    await orderRepo.upsertOrderSchedule({
        storeId: store.store_id,
        shopifyOrderId: order.id,
        orderName: order.name,
        method: checked.method,
        chosenDate: choice.date,
        slotStart: choice.slot?.[0] ?? null,
        slotEnd: choice.slot?.[1] ?? null,
        locationId: checked.location?.id ?? null,
        locationName: checked.location?.name ?? choice.locationName,
        orderUpdatedAt: order.updatedAt ?? order.createdAt ?? new Date(),
        cancelledAt: order.cancelledAt,
    });
}

// For ORDERS_CANCELLED the cancel time may be missing in a thin payload.
export async function saveOrderCancelled(shopDomain: string, order: OrderSummary): Promise<void> {
    const store = await findByShopDomain(shopDomain);
    if (!store) return;
    await orderRepo.markCancelled(store.store_id, order.id, order.cancelledAt ?? order.updatedAt ?? new Date(), order.updatedAt ?? new Date());
}