import type { Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/verify-session-token';
import { findByShopDomain } from '../repositories/store.repository';
import { listOrderSchedules } from '../repositories/order-schedule.repository';
import { localNow } from '../services/delivery-dates.service';
import { StoreNotInitializedError } from '../services/store.service';
import { check } from '../utils/validate';

const PAGE_SIZE = 25;
const empty = (value: unknown) => (value === '' ? undefined : value);
const flag = z.enum(['0', '1']).default('0').transform((v) => v === '1');

const listQuery = z.object({
    when: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
    method: z.preprocess(empty, z.enum(['pickup', 'local_delivery', 'shipping']).optional()),
    cancelled: flag,
    q: z.preprocess(empty, z.string().trim().max(40).optional()),
    page: z.coerce.number().int().min(1).max(100000).default(1),
});

// Read only. A "support" staff user can use it too.
export async function listOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
    const query = check(listQuery, req.query, res, 'Invalid request');
    if (!query) return;

    const store = await findByShopDomain(req.shopDomain as string);
    if (!store) throw new StoreNotInitializedError();

    const result = await listOrderSchedules(store.store_id, {
        when: query.when,
        today: localNow(new Date(), store.timezone).date,
        method: query.method,
        includeCancelled: query.cancelled,
        q: query.q,
        page: query.page,
        pageSize: PAGE_SIZE,
    });
    res.json({ ...result, page: query.page, pageSize: PAGE_SIZE, shopDomain: store.shop_domain });
}