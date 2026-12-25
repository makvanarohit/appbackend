// Storefront routes (App Proxy). Customers are not logged in, so these only READ public data.
import type { Response } from 'express';
import { z } from 'zod';
import type { ProxyRequest } from '../middleware/verify-app-proxy';
import { findByShopDomain } from '../repositories/store.repository';
import * as repo from '../repositories/delivery-settings.repository';
import { buildAvailability } from '../services/availability.service';

async function activeStore(req: ProxyRequest) {
    const store = await findByShopDomain(req.shopDomain as string);
    const installed = store && (store.installation_status === 'installed' || store.installation_status === 'reinstalled');
    return store && installed && store.storefront_enabled ? store : null;
}

// Settings for the widget: which methods, texts, formats and the pickup locations.
export async function widgetConfig(req: ProxyRequest, res: Response): Promise<void> {
    const store = await activeStore(req);
    if (!store) {
        res.json({ enabled: false });
        return;
    }
    const [{ settings }, locations] = await Promise.all([repo.getSettings(store.store_id), repo.listLocations(store.store_id)]);
    const { general } = settings;

    const methods = general.methodOrder
        .map((method) => ({
            method,
            displayName: settings[method].displayName,
            enabled: settings[method].enabled,
            datePicker: settings[method].datePicker,
            timePicker: settings[method].timePicker,
            timeMode: settings[method].timeMode,
        }))
        // Pickup needs a place to collect from.
        .filter((m) => m.enabled && (m.method !== 'pickup' || locations.some((l) => l.isActive)));

    res.json({
        enabled: methods.length > 0,
        timezone: store.timezone,
        methods,
        general,
        // No schedules and no private data: only what the customer needs to see.
        pickupLocations: locations
            .filter((l) => l.isActive)
            .map(({ id, name, address, phone, instructions }) => ({ id, name, address, phone, instructions })),
    });
}

const availabilityQuery = z.object({
    method: z.enum(['pickup', 'local_delivery', 'shipping']),
    locationId: z.coerce.number().int().positive().optional(),
    postcode: z.string().max(16).optional(),
});

export async function availability(req: ProxyRequest, res: Response): Promise<void> {
    const query = availabilityQuery.safeParse(req.query);
    if (!query.success) {
        res.status(400).json({ error: 'Invalid request' });
        return;
    }
    const store = await activeStore(req);
    if (!store) {
        res.json({ enabled: false, dates: [], dispatchDate: null });
        return;
    }
    const result = await buildAvailability(store, query.data);
    res.status(result.status).json(result.body);
}