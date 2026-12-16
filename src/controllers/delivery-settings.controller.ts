import type { Response } from 'express';
import { z } from 'zod';
import { check } from '../utils/validate';
import type { AuthenticatedRequest } from '../middleware/verify-session-token';
import { findByShopDomain } from '../repositories/store.repository';
import * as repo from '../repositories/delivery-settings.repository';
import { isSection, locationSchema, sectionSchemas } from '../models/delivery-settings.model';
import { StoreNotInitializedError } from '../services/store.service';
import { buildAvailability } from '../services/availability.service';

const MAX_LOCATIONS = 100;

async function currentStore(req: AuthenticatedRequest) {
    const store = await findByShopDomain(req.shopDomain as string);
    if (!store) throw new StoreNotInitializedError();
    return store;
}

function locationId(req: AuthenticatedRequest): number {
    const id = Number(req.params.id);
    return Number.isSafeInteger(id) && id > 0 ? id : 0; // 0 matches no row
}

export async function readSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    const store = await currentStore(req);
    const [{ version, settings }, locations] = await Promise.all([
        repo.getSettings(store.store_id),
        repo.listLocations(store.store_id),
    ]);
    res.json({
        appEnabled: store.storefront_enabled,
        timezone: store.timezone,
        version,
        ...settings,
        locations,
    });
}

export async function updateSection(req: AuthenticatedRequest, res: Response): Promise<void> {
    const section = req.params.section;
    if (!isSection(section)) {
        res.status(404).json({ error: 'Not found' });
        return;
    }

    const envelope = check(z.object({ version: z.number().int().min(0), data: z.unknown() }), req.body, res, 'Some settings are not valid');
    if (!envelope) return;
    const data = check(sectionSchemas[section], envelope.data, res, 'Some settings are not valid');
    if (!data) return;

    const store = await currentStore(req);
    const version = await repo.saveSection(store.store_id, section, data, envelope.version);
    if (version === null) {
        // 412, not 409: the React app treats 409 as "call GET /api/store first".
        res.status(412).json({ error: 'Settings changed. Please reload the page.' });
        return;
    }
    res.json({ version, data });
}

export async function updateAppEnabled(req: AuthenticatedRequest, res: Response): Promise<void> {
    const body = check(z.strictObject({ enabled: z.boolean() }), req.body, res, 'Some settings are not valid');
    if (!body) return;
    const store = await currentStore(req);
    await repo.setAppEnabled(store.store_id, body.enabled);
    res.json({ appEnabled: body.enabled });
}

export async function addLocation(req: AuthenticatedRequest, res: Response): Promise<void> {
    const input = check(locationSchema, req.body, res, 'Some settings are not valid');
    if (!input) return;
    const store = await currentStore(req);
    if ((await repo.listLocations(store.store_id)).length >= MAX_LOCATIONS) {
        res.status(400).json({ error: `You can add up to ${MAX_LOCATIONS} locations` });
        return;
    }
    const id = await repo.createLocation(store.store_id, input);
    res.status(201).json({ id, ...input });
}

export async function editLocation(req: AuthenticatedRequest, res: Response): Promise<void> {
    const input = check(locationSchema, req.body, res, 'Some settings are not valid');
    if (!input) return;
    const store = await currentStore(req);
    const id = locationId(req);
    if (!(await repo.updateLocation(store.store_id, id, input))) {
        res.status(404).json({ error: 'Location not found' });
        return;
    }
    res.json({ id, ...input });
}

export async function removeLocation(req: AuthenticatedRequest, res: Response): Promise<void> {
    const store = await currentStore(req);
    if (!(await repo.deleteLocation(store.store_id, locationId(req)))) {
        res.status(404).json({ error: 'Location not found' });
        return;
    }
    res.json({ success: true });
}

// Shows what a customer would be able to choose, using the saved settings.
// Read only. Later the storefront route uses the same calculation.
export async function previewAvailability(req: AuthenticatedRequest, res: Response): Promise<void> {
    const query = check(
        z.object({
            method: z.enum(['pickup', 'local_delivery', 'shipping']),
            locationId: z.coerce.number().int().positive().optional(),
            postcode: z.string().max(16).optional(),
        }),
        req.query,
        res,
        'Invalid request',
    );
    if (!query) return;

    const store = await currentStore(req);
    const result = await buildAvailability(store, query);
    res.status(result.status).json(result.body);
}