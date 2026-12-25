import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/database';
import { DEFAULT_SETTINGS } from '../models/delivery-settings.model';
import type { PickupLocation, PickupLocationInput, Section, Settings } from '../models/delivery-settings.model';

// mysql2 gives JSON columns as objects, some databases give text.
function fromJson<T>(value: unknown): T {
    return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

// Saved values replace the defaults, so keys added in a later phase still get a value.
function withDefaults<T extends object>(defaults: T, saved: unknown): T {
    const result = { ...defaults, ...fromJson<Partial<T>>(saved) } as Record<string, unknown>;
    const base = defaults as Record<string, unknown>;
    for (const key of ['schedule', 'texts']) {
        if (base[key]) result[key] = { ...(base[key] as object), ...(result[key] as object) };
    }
    return result as T;
}

// Read only. version 0 means nothing is saved yet.
export async function getSettings(storeId: number): Promise<{ version: number; settings: Settings }> {
    const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT general, pickup, local_delivery, shipping, version FROM delivery_settings WHERE store_id = :storeId',
        { storeId },
    );
    const row = rows[0];
    if (!row) return { version: 0, settings: DEFAULT_SETTINGS };

    return {
        version: row.version,
        settings: {
            general: withDefaults(DEFAULT_SETTINGS.general, row.general),
            pickup: withDefaults(DEFAULT_SETTINGS.pickup, row.pickup),
            local_delivery: withDefaults(DEFAULT_SETTINGS.local_delivery, row.local_delivery),
            shipping: withDefaults(DEFAULT_SETTINGS.shipping, row.shipping),
        },
    };
}

// Returns the new version, or null when someone else saved first.
export async function saveSection<K extends Section>(
    storeId: number,
    section: K,
    data: Settings[K],
    version: number,
): Promise<number | null> {
    const json = JSON.stringify(data);

    if (version === 0) {
        const all = { ...DEFAULT_SETTINGS, [section]: data };
        const [result] = await pool.query<ResultSetHeader>(
            `INSERT IGNORE INTO delivery_settings (store_id, general, pickup, local_delivery, shipping)
             VALUES (:storeId, :general, :pickup, :localDelivery, :shipping)`,
            {
                storeId,
                general: JSON.stringify(all.general),
                pickup: JSON.stringify(all.pickup),
                localDelivery: JSON.stringify(all.local_delivery),
                shipping: JSON.stringify(all.shipping),
            },
        );
        return result.affectedRows === 1 ? 1 : null;
    }

    // "section" is safe to put in the SQL: it is checked against a fixed list (isSection).
    const [result] = await pool.query<ResultSetHeader>(
        `UPDATE delivery_settings SET \`${section}\` = :json, version = version + 1
         WHERE store_id = :storeId AND version = :version`,
        { json, storeId, version },
    );
    return result.affectedRows === 1 ? version + 1 : null;
}

export async function setAppEnabled(storeId: number, enabled: boolean): Promise<void> {
    await pool.query('UPDATE stores SET storefront_enabled = :enabled WHERE store_id = :storeId', {
        enabled,
        storeId,
    });
}

// ---------- pickup locations. Every query also filters by store_id. ----------
function columns(input: PickupLocationInput) {
    return { ...input, schedule: JSON.stringify(input.schedule) };
}

function withStep(schedule: PickupLocation['schedule']): PickupLocation['schedule'] {
    return { ...schedule, timeStepMinutes: schedule.timeStepMinutes ?? 30, dailyOrderLimit: schedule.dailyOrderLimit ?? null };
}

export async function listLocations(storeId: number): Promise<PickupLocation[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT * FROM pickup_locations WHERE store_id = :storeId ORDER BY sort_order, location_id',
        { storeId },
    );
    return rows.map((row) => ({
        id: row.location_id,
        name: row.name,
        address: row.address,
        phone: row.phone,
        instructions: row.instructions,
        isActive: Boolean(row.is_active),
        sortOrder: row.sort_order,
        // Schedules saved before time steps existed get the default step.
        schedule: withStep(fromJson<PickupLocation['schedule']>(row.schedule)),
    }));
}

export async function createLocation(storeId: number, input: PickupLocationInput): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO pickup_locations
           (store_id, name, address, phone, instructions, is_active, sort_order, schedule)
         VALUES (:storeId, :name, :address, :phone, :instructions, :isActive, :sortOrder, :schedule)`,
        { storeId, ...columns(input) },
    );
    return result.insertId;
}

export async function updateLocation(storeId: number, id: number, input: PickupLocationInput): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
        `UPDATE pickup_locations SET name = :name, address = :address, phone = :phone,
           instructions = :instructions, is_active = :isActive, sort_order = :sortOrder, schedule = :schedule
         WHERE location_id = :id AND store_id = :storeId`,
        { id, storeId, ...columns(input) },
    );
    return result.affectedRows === 1;
}

export async function deleteLocation(storeId: number, id: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
        'DELETE FROM pickup_locations WHERE location_id = :id AND store_id = :storeId',
        { id, storeId },
    );
    return result.affectedRows === 1;
}