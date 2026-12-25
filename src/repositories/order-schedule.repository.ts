import type { ResultSetHeader } from 'mysql2';
import { pool } from '../config/database';

export interface OrderScheduleRow {
    storeId: number;
    shopifyOrderId: string;
    orderName: string | null;
    method: 'pickup' | 'local_delivery' | 'shipping';
    chosenDate: string | null;
    slotStart: string | null;
    slotEnd: string | null;
    locationId: number | null;
    locationName: string | null;
    orderUpdatedAt: Date;
    cancelledAt: Date | null;
}

// Webhooks can arrive in any order. A row is changed only by an event that is not older than the saved one.
// "order_updated_at" is assigned LAST: MySQL uses the new value for the columns that come after it.
export async function upsertOrderSchedule(row: OrderScheduleRow): Promise<void> {
    const keep = (column: string) =>
        `${column} = IF(new_row.order_updated_at >= order_schedules.order_updated_at, new_row.${column}, order_schedules.${column})`;
    await pool.query(
        `INSERT INTO order_schedules
           (store_id, shopify_order_id, order_name, method, chosen_date, slot_start, slot_end,
            location_id, location_name, order_updated_at, cancelled_at)
         VALUES (:storeId, :shopifyOrderId, :orderName, :method, :chosenDate, :slotStart, :slotEnd,
            :locationId, :locationName, :orderUpdatedAt, :cancelledAt) AS new_row
         ON DUPLICATE KEY UPDATE
           ${['order_name', 'method', 'chosen_date', 'slot_start', 'slot_end', 'location_id', 'location_name', 'cancelled_at'].map(keep).join(',\n           ')},
           order_updated_at = GREATEST(order_schedules.order_updated_at, new_row.order_updated_at)`,
        { ...row },
    );
}

// A cancel for an order we have no row for does nothing.
export async function markCancelled(storeId: number, shopifyOrderId: string, cancelledAt: Date, updatedAt: Date): Promise<void> {
    await pool.query(
        `UPDATE order_schedules SET cancelled_at = :cancelledAt, order_updated_at = GREATEST(order_updated_at, :updatedAt)
         WHERE store_id = :storeId AND shopify_order_id = :shopifyOrderId`,
        { storeId, shopifyOrderId, cancelledAt, updatedAt },
    );
}

export async function deleteForOrders(storeId: number, orderIds: string[]): Promise<number> {
    let deleted = 0;
    for (let offset = 0; offset < orderIds.length; offset += 250) {
        const batch = orderIds.slice(offset, offset + 250);
        const [result] = await pool.query<ResultSetHeader>(
            'DELETE FROM order_schedules WHERE store_id = :storeId AND shopify_order_id IN (:ids)',
            { storeId, ids: batch },
        );
        deleted += result.affectedRows;
    }
    return deleted;
}

// ---------- list for the admin page ----------
export interface OrderListFilters {
    when: 'upcoming' | 'past' | 'all';
    today: string; // YYYY-MM-DD in the shop's time zone
    method?: 'pickup' | 'local_delivery' | 'shipping';
    includeCancelled: boolean;
    q?: string; // part of the order name, for example "1001"
    page: number;
    pageSize: number;
}

export interface OrderListItem {
    orderId: string;
    orderName: string | null;
    method: OrderScheduleRow['method'];
    date: string | null;
    slotStart: string | null;
    slotEnd: string | null;
    locationName: string | null;
    cancelled: boolean;
}

const day = (value: unknown): string | null =>
    value === null || value === undefined ? null : typeof value === 'string' ? value.slice(0, 10) : (value as Date).toISOString().slice(0, 10);
const clock = (value: unknown): string | null => (typeof value === 'string' ? value.slice(0, 5) : null);

export async function listOrderSchedules(
    storeId: number,
    f: OrderListFilters,
): Promise<{ items: OrderListItem[]; total: number }> {
    const where = ['store_id = :storeId'];
    const params: Record<string, string | number> = { storeId, today: f.today };

    if (f.when === 'upcoming') where.push('(chosen_date >= :today OR chosen_date IS NULL)');
    if (f.when === 'past') where.push('chosen_date < :today');
    if (f.method) {
        where.push('method = :method');
        params.method = f.method;
    }
    if (!f.includeCancelled) where.push('cancelled_at IS NULL');
    if (f.q) {
        where.push("order_name LIKE :q ESCAPE '\\\\'");
        params.q = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`; // a typed % or _ is plain text
    }
    const clause = where.join(' AND ');
    const order = f.when === 'past' ? 'DESC' : 'ASC';

    const [rows] = await pool.query<import('mysql2').RowDataPacket[]>(
        `SELECT * FROM order_schedules WHERE ${clause}
         ORDER BY chosen_date IS NULL, chosen_date ${order}, slot_start ${order}, id ${order}
         LIMIT ${Number(f.pageSize)} OFFSET ${(f.page - 1) * f.pageSize}`,
        params,
    );
    const [[total]] = await pool.query<import('mysql2').RowDataPacket[]>(
        `SELECT COUNT(*) AS n FROM order_schedules WHERE ${clause}`,
        params,
    );
    return {
        total: total.n,
        items: rows.map((r) => ({
            orderId: String(r.shopify_order_id),
            orderName: r.order_name,
            method: r.method,
            date: day(r.chosen_date),
            slotStart: clock(r.slot_start),
            slotEnd: clock(r.slot_end),
            locationName: r.location_name,
            cancelled: r.cancelled_at !== null,
        })),
    };
}

// How many orders are booked in each slot. Cancelled orders do not count.
// Key: "YYYY-MM-DD|HH:MM|HH:MM". For pickup, only the orders of that location count.
export async function bookedCounts(
    storeId: number,
    method: OrderScheduleRow['method'],
    locationId: number | null,
    fromDate: string,
    toDate: string,
    excludeOrderId?: string,
): Promise<Map<string, number>> {
    const [rows] = await pool.query<import('mysql2').RowDataPacket[]>(
        `SELECT chosen_date, slot_start, slot_end, COUNT(*) AS n FROM order_schedules
         WHERE store_id = :storeId AND method = :method AND cancelled_at IS NULL
           AND chosen_date BETWEEN :fromDate AND :toDate AND slot_start IS NOT NULL AND slot_end IS NOT NULL
           AND ${method === 'pickup' ? 'location_id = :locationId' : 'location_id IS NULL'}
           ${excludeOrderId ? 'AND shopify_order_id <> :excludeOrderId' : ''}
         GROUP BY chosen_date, slot_start, slot_end`,
        { storeId, method, fromDate, toDate, locationId: locationId ?? 0, excludeOrderId: excludeOrderId ?? '0' },
    );
    const counts = new Map<string, number>();
    for (const r of rows) {
        counts.set(`${day(r.chosen_date)}|${clock(r.slot_start)}|${clock(r.slot_end)}`, Number(r.n));
    }
    return counts;
}

// How many orders are booked for each day (all slots together). Cancelled orders do not count.
// Key: "YYYY-MM-DD". For pickup, only the orders of that location count.
export async function dailyCounts(
    storeId: number,
    method: OrderScheduleRow['method'],
    locationId: number | null,
    fromDate: string,
    toDate: string,
    excludeOrderId?: string,
): Promise<Map<string, number>> {
    const [rows] = await pool.query<import('mysql2').RowDataPacket[]>(
        `SELECT chosen_date, COUNT(*) AS n FROM order_schedules
         WHERE store_id = :storeId AND method = :method AND cancelled_at IS NULL
           AND chosen_date BETWEEN :fromDate AND :toDate
           AND ${method === 'pickup' ? 'location_id = :locationId' : 'location_id IS NULL'}
           ${excludeOrderId ? 'AND shopify_order_id <> :excludeOrderId' : ''}
         GROUP BY chosen_date`,
        { storeId, method, fromDate, toDate, locationId: locationId ?? 0, excludeOrderId: excludeOrderId ?? '0' },
    );
    return new Map(rows.map((r) => [day(r.chosen_date) as string, Number(r.n)]));
}