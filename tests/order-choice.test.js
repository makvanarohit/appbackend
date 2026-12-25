// Run after a build: node --test tests/order-choice.test.js   (needs MySQL from .env, with migrations 001 to 005)
const test = require('node:test');
const assert = require('node:assert');
const { pool } = require('../dist/config/database');
const settingsRepo = require('../dist/repositories/delivery-settings.repository');
const { handleOrderWebhook, parseOrder } = require('../dist/services/order-webhook.service');
const { recordWebhook } = require('../dist/services/webhook.service');
const { deleteForOrders, bookedCounts, dailyCounts } = require('../dist/repositories/order-schedule.repository');
const { evaluateChoice } = require('../dist/services/order-choice.service');
const { pickChoiceAttributes } = require('../dist/models/order-choice');
const { DEFAULT_SETTINGS } = require('../dist/models/delivery-settings.model');

const SHOP = 'a.myshopify.com';
const attrs = (o) => Object.entries(o).map(([name, value]) => ({ name, value }));
const order = (id, extra = {}) => ({ id, name: `#${id}`, created_at: '2026-12-16T05:00:00Z', updated_at: '2026-12-16T05:00:00Z', ...extra });
const row = async (id) => (await pool.query('SELECT * FROM order_schedules WHERE shopify_order_id = ?', [id]))[0][0];
let storeId;

test('setup', async () => {
    storeId = (await pool.query('SELECT store_id FROM stores WHERE shop_domain = ?', [SHOP]))[0][0].store_id;
    const slots = Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [String(d), [['09:00', '12:00']]]));
    const schedule = { minNoticeDays: 0, cutoffTime: null, bookingWindowDays: 30, weekdays: [1, 2, 3, 4, 5, 6], timeSlots: slots, blockedDates: [{ from: '2026-12-25', to: '2026-12-25' }] };
    const s = DEFAULT_SETTINGS;
    await settingsRepo.saveSection(storeId, 'general', s.general, 0);
    await settingsRepo.saveSection(storeId, 'pickup', { ...s.pickup, enabled: true, timePicker: true }, 1);
    await settingsRepo.saveSection(storeId, 'local_delivery', { ...s.local_delivery, enabled: true, postcodes: ['380001'], schedule }, 2);
    await settingsRepo.saveSection(storeId, 'shipping', { ...s.shipping, enabled: true, timePicker: true, timeMode: 'time', schedule: { ...s.shipping.schedule, minNoticeDays: 0, transitDays: 0, dispatchDays: [1, 2, 3, 4, 5, 6, 0], weekdays: [1, 2, 3, 4, 5, 6], timeStepMinutes: 60, timeSlots: slots } }, 3);
    await settingsRepo.createLocation(storeId, { name: 'Main Store', address: 'x', phone: null, instructions: null, isActive: true, sortOrder: 0, schedule });
});

test('a good order is saved', async () => {
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1001, { note_attributes: attrs({ _dd_method: 'local_delivery', 'Delivery Method': 'Local Delivery', 'Delivery Date': '2026-12-18' }) }));
    const r = await row(1001);
    assert.strictEqual(r.method, 'local_delivery');
    assert.strictEqual(new Date(r.chosen_date).toISOString().slice(0, 10), '2026-12-18');
});

test('a pickup order with a location and a time slot', async () => {
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1002, { note_attributes: attrs({ _dd_method: 'pickup', _dd_location: '1', 'Pickup Location': 'Main Store', 'Delivery Date': '2026-12-17', 'Delivery Time': '09:00 - 12:00' }) }));
    const r = await row(1002);
    assert.deepStrictEqual([r.method, r.location_id, r.location_name, r.slot_start, r.slot_end], ['pickup', 1, 'Main Store', '09:00:00', '12:00:00']);
});

test('a choice that does not match the settings is still saved (the problem goes to the log)', async () => {
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1003, { note_attributes: attrs({ _dd_method: 'local_delivery', 'Delivery Date': '2026-12-25' }) })); // blocked day
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1004, { note_attributes: attrs({ _dd_method: 'shipping', 'Delivery Date': '2026-12-18' }) }));
    for (const id of [1003, 1004]) assert.ok(await row(id), String(id));
});

test('evaluateChoice finds the problems', async () => {
    const { settings } = await settingsRepo.getSettings(storeId);
    const locations = await settingsRepo.listLocations(storeId);
    const now = new Date('2026-12-16T05:00:00Z');
    const check = (c) => evaluateChoice({ methodCode: null, methodName: null, date: null, slot: null, locationId: null, locationName: null, ...c }, settings, locations, 'Asia/Kolkata', now).problems;
    assert.deepStrictEqual(check({ methodCode: 'local_delivery', date: '2026-12-18' }), []);
    assert.match(check({ methodCode: 'local_delivery', date: '2026-12-25' })[0], /not available/); // blocked day
    assert.deepStrictEqual(check({ methodCode: 'pickup', locationId: 99, date: '2026-12-18', slot: ['09:00', '12:00'] }), ['pickup location not found']);
    assert.match(check({ methodCode: 'pickup', locationId: 1, date: '2026-12-18', slot: ['15:00', '16:00'] })[0], /time 15:00 - 16:00 was not available/);
});

test('the method name is used when the code is missing', async () => {
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1006, { note_attributes: attrs({ 'Delivery Method': 'local delivery', 'Delivery Date': '2026-12-18' }) }));
    assert.strictEqual((await row(1006)).method, 'local_delivery');
});

test('an order without the widget, or with wrong values, saves nothing', async () => {
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1007, { note_attributes: attrs({ Gift: 'yes' }) }));
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1008, { note_attributes: attrs({ _dd_method: 'teleport', 'Delivery Date': 'tomorrow' }) }));
    await handleOrderWebhook('ORDERS_CREATE', SHOP, { name: 'no id', note_attributes: [] });
    assert.strictEqual(await row(1007), undefined);
    assert.strictEqual(await row(1008), undefined);
    assert.strictEqual(parseOrder({ id: 'abc' }), null);
});

test('an old update does not replace a newer one, and a repeat changes nothing', async () => {
    const choice = (date) => attrs({ _dd_method: 'local_delivery', 'Delivery Date': date });
    await handleOrderWebhook('ORDERS_UPDATED', SHOP, order(1001, { updated_at: '2026-12-16T07:00:00Z', note_attributes: choice('2026-12-19') }));
    await handleOrderWebhook('ORDERS_UPDATED', SHOP, order(1001, { updated_at: '2026-12-16T06:00:00Z', note_attributes: choice('2026-12-22') })); // older
    assert.strictEqual(new Date((await row(1001)).chosen_date).toISOString().slice(0, 10), '2026-12-19');
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(1001, { note_attributes: choice('2026-12-18') })); // a late repeat of the first event
    assert.strictEqual(new Date((await row(1001)).chosen_date).toISOString().slice(0, 10), '2026-12-19');
    assert.strictEqual((await pool.query('SELECT COUNT(*) n FROM order_schedules WHERE shopify_order_id = 1001'))[0][0].n, 1);
});

test('a cancel is saved', async () => {
    await handleOrderWebhook('ORDERS_CANCELLED', SHOP, order(1002, { updated_at: '2026-12-16T09:00:00Z', cancelled_at: '2026-12-16T09:00:00Z', note_attributes: attrs({ _dd_method: 'pickup', _dd_location: '1', 'Delivery Date': '2026-12-17', 'Delivery Time': '09:00 - 12:00' }) }));
    assert.ok((await row(1002)).cancelled_at);
});

test('only the widget attributes are kept in the stored webhook event', async () => {
    const id = await recordWebhook({ webhookId: 'w1', topic: 'ORDERS_CREATE', shopDomain: SHOP, triggeredAt: null, payload: order(2001, { email: 'a@b.com', note_attributes: attrs({ Gift: 'yes, to Mr Smith', 'Delivery Date': '2026-12-18', _dd_method: 'shipping' }) }) });
    const stored = (await pool.query('SELECT payload FROM webhook_events WHERE id = ?', [id]))[0][0].payload;
    const p = typeof stored === 'string' ? JSON.parse(stored) : stored;
    assert.deepStrictEqual(p.note_attributes.map((a) => a.name).sort(), ['Delivery Date', '_dd_method']);
    assert.strictEqual(p.email, undefined);
});

test('customers/redact removes the saved choice of those orders', async () => {
    assert.strictEqual(await deleteForOrders(storeId, ['1001', '1002', '999999']), 2);
    assert.strictEqual(await row(1001), undefined);
});

test('evaluateChoice is checked against the order time', () => {
    const s = { ...DEFAULT_SETTINGS, local_delivery: { ...DEFAULT_SETTINGS.local_delivery, enabled: true, schedule: { ...DEFAULT_SETTINGS.local_delivery.schedule, cutoffTime: '17:00', minNoticeDays: 0 } } };
    const choice = { methodCode: 'local_delivery', methodName: null, date: '2026-12-16', slot: null, locationId: null, locationName: null };
    assert.deepStrictEqual(evaluateChoice(choice, s, [], 'UTC', new Date('2026-12-16T10:00:00Z')).problems, []);
    assert.strictEqual(evaluateChoice(choice, s, [], 'UTC', new Date('2026-12-16T18:00:00Z')).problems.length, 1); // after the cut-off
});

test('exact time: an order with HH:MM is saved without an end time', async () => {
    await handleOrderWebhook('ORDERS_CREATE', SHOP, order(3001, { note_attributes: attrs({ _dd_method: 'shipping', 'Delivery Date': '2026-12-18', 'Delivery Time': '10:00' }) }));
    const r = await row(3001);
    assert.deepStrictEqual([r.slot_start, r.slot_end], ['10:00:00', null]);
    const { settings } = await settingsRepo.getSettings(storeId);
    const check = (time) => evaluateChoice({ methodCode: 'shipping', methodName: null, date: '2026-12-18', slot: [time, null], locationId: null, locationName: null }, settings, [], 'Asia/Kolkata', new Date('2026-12-16T05:00:00Z')).problems;
    assert.deepStrictEqual(check('10:00'), []);
    assert.match(check('10:30')[0], /time 10:30 was not available/); // 10:30 is not on the 60 minute step
});

test('slot order limit: booked orders are counted, a cancelled order is not, and a full slot is a problem', async () => {
    const [[loc]] = await pool.query('SELECT location_id, schedule FROM pickup_locations LIMIT 1');
    const schedule = typeof loc.schedule === 'string' ? JSON.parse(loc.schedule) : loc.schedule;
    schedule.timeSlots = Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [String(d), [['09:00', '12:00', 2]]]));
    await pool.query('UPDATE pickup_locations SET schedule = ? WHERE location_id = ?', [JSON.stringify(schedule), loc.location_id]);
    const mk = (id) => order(id, { note_attributes: attrs({ _dd_method: 'pickup', _dd_location: String(loc.location_id), 'Delivery Date': '2026-12-18', 'Delivery Time': '09:00 - 12:00' }) });
    for (const id of [4001, 4002, 4003]) await handleOrderWebhook('ORDERS_CREATE', SHOP, mk(id));
    const key = '2026-12-18|09:00|12:00';
    assert.strictEqual((await bookedCounts(storeId, 'pickup', loc.location_id, '2026-12-18', '2026-12-18')).get(key), 3);
    assert.strictEqual((await bookedCounts(storeId, 'pickup', loc.location_id, '2026-12-18', '2026-12-18', '4003')).get(key), 2); // without the order itself
    await handleOrderWebhook('ORDERS_CANCELLED', SHOP, order(4001, { updated_at: '2026-12-16T09:00:00Z', cancelled_at: '2026-12-16T09:00:00Z' }));
    assert.strictEqual((await bookedCounts(storeId, 'pickup', loc.location_id, '2026-12-18', '2026-12-18')).get(key), 2); // a cancelled order does not count
    assert.strictEqual((await bookedCounts(storeId, 'local_delivery', null, '2026-12-18', '2026-12-18')).get(key), undefined); // other method

    const { settings } = await settingsRepo.getSettings(storeId);
    const locations = await settingsRepo.listLocations(storeId);
    const choice = { methodCode: 'pickup', methodName: null, date: '2026-12-18', slot: ['09:00', '12:00'], locationId: loc.location_id, locationName: null };
    const now = new Date('2026-12-16T05:00:00Z');
    assert.match(evaluateChoice(choice, settings, locations, 'Asia/Kolkata', now, new Map([[key, 2]])).problems[0], /not available/); // full
    assert.deepStrictEqual(evaluateChoice(choice, settings, locations, 'Asia/Kolkata', now, new Map([[key, 1]])).problems, []); // one place left
});

test('a date written by another picker is kept as "Delivery Date" (as in the first version), other attributes are dropped', () => {
    const names = (list) => pickChoiceAttributes(list).map((a) => `${a.name}=${a.value}`);
    assert.deepStrictEqual(names(attrs({ 'Preferred DELIVERY date': '2026-12-18', Gift: 'secret note' })), ['Delivery Date=2026-12-18']);
    assert.deepStrictEqual(names(attrs({ 'Date of delivery': ' 2026-12-18 ' })), ['Delivery Date=2026-12-18']);
    assert.deepStrictEqual(names(attrs({ 'Delivery date': '18/12/2026' })), []); // not a date of the form YYYY-MM-DD
    assert.deepStrictEqual(names(attrs({ 'Delivery date': '2026-02-31' })), []); // not a real day
    // our own attribute wins when both exist
    assert.deepStrictEqual(names(attrs({ 'Delivery Date': '2026-12-19', 'My delivery date': '2026-12-18', _dd_method: 'pickup' })), ['Delivery Date=2026-12-19', '_dd_method=pickup']); // same order as in the order
});

test('order limit per day: orders are counted for the day, cancelled ones and the order itself are not, and a full day is a problem', async () => {
    const mk = (id, date, extra = {}) => order(id, { note_attributes: attrs({ _dd_method: 'local_delivery', 'Delivery Date': date }), ...extra });
    for (const id of [5001, 5002, 5003]) await handleOrderWebhook('ORDERS_CREATE', SHOP, mk(id, '2026-12-19'));
    assert.strictEqual((await dailyCounts(storeId, 'local_delivery', null, '2026-12-19', '2026-12-19')).get('2026-12-19'), 3);
    assert.strictEqual((await dailyCounts(storeId, 'local_delivery', null, '2026-12-19', '2026-12-19', '5003')).get('2026-12-19'), 2); // without the order itself
    await handleOrderWebhook('ORDERS_CANCELLED', SHOP, order(5001, { updated_at: '2026-12-16T09:00:00Z', cancelled_at: '2026-12-16T09:00:00Z' }));
    assert.strictEqual((await dailyCounts(storeId, 'local_delivery', null, '2026-12-19', '2026-12-19')).get('2026-12-19'), 2);
    assert.strictEqual((await dailyCounts(storeId, 'shipping', null, '2026-12-19', '2026-12-19')).get('2026-12-19'), undefined); // other method
    const { settings } = await settingsRepo.getSettings(storeId);
    const limited = { ...settings, local_delivery: { ...settings.local_delivery, schedule: { ...settings.local_delivery.schedule, dailyOrderLimit: 2 } } };
    const choice = { methodCode: 'local_delivery', methodName: null, date: '2026-12-19', slot: null, locationId: null, locationName: null };
    const now = new Date('2026-12-16T05:00:00Z');
    assert.match(evaluateChoice(choice, limited, [], 'Asia/Kolkata', now, undefined, new Map([['2026-12-19', 2]])).problems[0], /not available/); // full
    assert.deepStrictEqual(evaluateChoice(choice, limited, [], 'Asia/Kolkata', now, undefined, new Map([['2026-12-19', 1]])).problems, []);
});

test('close', async () => { await pool.end(); });