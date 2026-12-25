// Run: npm run build && node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const { computeAvailability, localNow, isPostcodeServed } = require('../dist/services/delivery-dates.service');

const base = { minNoticeDays: 0, cutoffTime: '17:00', bookingWindowDays: 10, weekdays: [1, 2, 3, 4, 5, 6], timeSlots: {}, blockedDates: [] };
const at = (iso) => new Date(iso); // Asia/Kolkata is UTC+5:30, so 04:30Z = 10:00 local
const dates = (r) => r.dates.map((d) => d.date);
const pickup = (extra, now, tz = 'Asia/Kolkata') =>
    computeAvailability({ method: 'pickup', datePicker: true, timePicker: false, now: at(now), timezone: tz, schedule: { ...base, ...extra } });

test('shop time zone decides today', () => {
    assert.deepStrictEqual(localNow(at('2026-12-15T23:00:00Z'), 'Asia/Kolkata'), { date: '2026-12-16', time: '04:30' });
    assert.deepStrictEqual(localNow(at('2026-12-15T23:00:00Z'), 'Not/AZone'), { date: '2026-12-15', time: '23:00' });
});
test('same day before the cut-off, next day after it', () => {
    assert.strictEqual(dates(pickup({}, '2026-12-16T04:30:00Z'))[0], '2026-12-16'); // Wed 10:00
    assert.strictEqual(dates(pickup({}, '2026-12-16T12:30:00Z'))[0], '2026-12-17'); // Wed 18:00
});
test('closed weekday, blocked date and booking window', () => {
    const r = pickup({ blockedDates: [{ from: '2026-12-22', to: '2026-12-22' }] }, '2026-12-16T04:30:00Z');
    assert.ok(!dates(r).includes('2026-12-20')); // Sunday
    assert.ok(!dates(r).includes('2026-12-22')); // blocked
    assert.strictEqual(dates(r).at(-1), '2026-12-26'); // today + 10 days
});
test('minimum notice', () => {
    assert.strictEqual(dates(pickup({ minNoticeDays: 2 }, '2026-12-16T04:30:00Z'))[0], '2026-12-18');
});
test('time slots: slots that already started are removed today', () => {
    const slots = { 3: [['09:00', '11:00'], ['15:00', '18:00']] };
    const r = computeAvailability({
        method: 'pickup', datePicker: true, timePicker: true, now: at('2026-12-16T04:30:00Z'),
        timezone: 'Asia/Kolkata', schedule: { ...base, weekdays: [3], timeSlots: slots }
    });
    assert.deepStrictEqual(r.dates[0], { date: '2026-12-16', slots: [['15:00', '18:00']], times: [] });
    assert.strictEqual(r.dates[1].slots.length, 2); // next Wednesday
});
test('a day with no slot cannot be chosen; date picker off gives no dates', () => {
    const r = computeAvailability({
        method: 'pickup', datePicker: true, timePicker: true, now: at('2026-12-16T04:30:00Z'),
        timezone: 'UTC', schedule: { ...base, timeSlots: { 4: [['10:00', '12:00']] } }
    });
    assert.ok(r.dates.every((d) => new Date(d.date).getUTCDay() === 4));
    assert.deepStrictEqual(computeAvailability({ method: 'pickup', datePicker: false, timePicker: false, now: new Date(), timezone: 'UTC', schedule: base }).dates, []);
});
const ship = (now) => computeAvailability({
    method: 'shipping', datePicker: true, timePicker: false, now: at(now), timezone: 'Asia/Kolkata',
    schedule: { ...base, minNoticeDays: 1, cutoffTime: '14:00', bookingWindowDays: 30, dispatchDays: [1, 2, 3, 4, 5], transitDays: 3 }
});
test('shipping: processing, dispatch day, transit', () => {
    const r = ship('2026-12-17T07:30:00Z'); // Thu 13:00, before the cut-off
    assert.strictEqual(r.dispatchDate, '2026-12-18'); // Fri
    assert.strictEqual(r.dates[0].date, '2026-12-21'); // Fri + 3 days = Mon
});
test('shipping: after the cut-off the weekend pushes the dispatch to Monday', () => {
    const r = ship('2026-12-17T09:30:00Z'); // Thu 15:00, after the cut-off
    assert.strictEqual(r.dispatchDate, '2026-12-21'); // Mon
    assert.strictEqual(r.dates[0].date, '2026-12-24'); // Thu
});
test('shipping: no dispatch day gives no dates; blocked dispatch day is skipped', () => {
    const s = { method: 'shipping', datePicker: true, timePicker: false, now: at('2026-12-17T07:30:00Z'), timezone: 'Asia/Kolkata' };
    const sch = { ...base, minNoticeDays: 1, bookingWindowDays: 30, transitDays: 3 };
    assert.deepStrictEqual(computeAvailability({ ...s, schedule: { ...sch, dispatchDays: [] } }).dates, []);
    assert.strictEqual(computeAvailability({ ...s, schedule: { ...sch, dispatchDays: [1, 5], blockedDates: [{ from: '2026-12-18', to: '2026-12-18' }] } }).dispatchDate, '2026-12-21');
});
test('postcodes', () => {
    assert.ok(isPostcodeServed(['380001'], ' 380 001 '));
    assert.ok(!isPostcodeServed(['380001'], '380002'));
});

const withSlots = (timeSlots, extra = {}) => computeAvailability({
    method: 'pickup', datePicker: true, timePicker: true, now: at('2026-12-16T04:30:00Z'), timezone: 'Asia/Kolkata',
    schedule: { ...base, weekdays: [3], timeSlots, bookingWindowDays: 8 }, ...extra
});

test('slot order limit: a full slot is not offered, other slots stay', () => {
    const slots = { 3: [['11:00', '13:00', 2], ['15:00', '18:00', null], ['19:00', '20:00']] };
    const booked = new Map([['2026-12-16|11:00|13:00', 2], ['2026-12-23|11:00|13:00', 1]]);
    const r = withSlots(slots, { booked });
    assert.deepStrictEqual(r.dates[0].slots, [['15:00', '18:00'], ['19:00', '20:00']]); // today: the 11:00 slot is full
    assert.strictEqual(r.dates[1].slots.length, 3); // next Wednesday: 1 of 2 booked, still open
});
test('slot order limit: a day with every slot full is not offered', () => {
    const r = withSlots({ 3: [['15:00', '18:00', 1]] }, { booked: new Map([['2026-12-16|15:00|18:00', 1]]) });
    assert.strictEqual(r.dates[0].date, '2026-12-23');
});
test('exact time mode: a time every 30 minutes inside the open hours', () => {
    const r = withSlots({ 3: [['09:00', '11:00'], ['14:00', '15:00']] }, { timeMode: 'time' });
    assert.deepStrictEqual(r.dates[0].slots, []);
    assert.deepStrictEqual(r.dates[0].times, ['10:30', '14:00', '14:30']); // it is 10:00 now, so 09:00 to 10:00 have passed
});
test('exact time mode: step and no past times today', () => {
    const r = computeAvailability({
        method: 'pickup', datePicker: true, timePicker: true, timeMode: 'time', now: at('2026-12-16T04:30:00Z'), timezone: 'Asia/Kolkata',
        schedule: { ...base, weekdays: [3], timeStepMinutes: 60, bookingWindowDays: 8, timeSlots: { 3: [['09:00', '13:00']] } }
    });
    assert.deepStrictEqual(r.dates[0].times, ['11:00', '12:00']); // now is 10:00 local
    assert.deepStrictEqual(r.dates[1].times, ['09:00', '10:00', '11:00', '12:00']);
});

test('order limit per day: a full day is not offered, other days stay, no limit means unlimited', () => {
    const run = (limit, dailyBooked) => computeAvailability({
        method: 'local_delivery', datePicker: true, timePicker: false, now: at('2026-12-16T04:30:00Z'), timezone: 'Asia/Kolkata',
        schedule: { ...base, weekdays: [3, 4], bookingWindowDays: 8, dailyOrderLimit: limit }, dailyBooked
    }).dates.map((d) => d.date);
    const booked = new Map([['2026-12-16', 3], ['2026-12-17', 2]]);
    assert.deepStrictEqual(run(3, booked), ['2026-12-17', '2026-12-23', '2026-12-24']); // Wed 16 has 3 of 3
    assert.deepStrictEqual(run(2, booked), ['2026-12-23', '2026-12-24']);             // Wed 16 and Thu 17 are full
    assert.deepStrictEqual(run(null, booked), ['2026-12-16', '2026-12-17', '2026-12-23', '2026-12-24']);
    assert.deepStrictEqual(run(undefined, booked), ['2026-12-16', '2026-12-17', '2026-12-23', '2026-12-24']); // an old schedule without the setting
});