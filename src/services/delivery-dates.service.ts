// Works out which dates and time slots a customer can choose.
// Pure code: no database, no clock of its own. The caller gives "now" and the shop time zone.
// All dates are "YYYY-MM-DD" and all times are "HH:MM", in the SHOP's time zone.
import type { Schedule } from '../models/delivery-settings.model';

export type MethodName = 'pickup' | 'local_delivery' | 'shipping';
export type ScheduleInput = Schedule & { dispatchDays?: number[]; transitDays?: number };

export interface AvailabilityInput {
    method: MethodName;
    datePicker: boolean;
    timePicker: boolean;
    timeMode?: 'slot' | 'time'; // default: slot
    // Orders already booked: "YYYY-MM-DD|HH:MM|HH:MM" -> number. Used for slot order limits.
    booked?: Map<string, number>;
    // Orders already booked for each day: "YYYY-MM-DD" -> number. Used for the order limit per day.
    dailyBooked?: Map<string, number>;
    schedule: ScheduleInput;
    now: Date;
    timezone: string | null;
}

export interface AvailableDate {
    date: string;
    slots: [string, string][]; // slot mode (empty when the time picker is off)
    times: string[]; // time mode: the times the customer can pick
}

export interface Availability {
    dates: AvailableDate[];
    dispatchDate: string | null; // shipping only
}

// ---------- dates without time zone problems (everything is UTC midnight) ----------
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
// Order limits: the key of a booked slot.
export const bookedKey = (date: string, start: string, end: string): string => `${date}|${start}|${end}`;

const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const hhmm = (total: number): string => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

// 09:00 to 12:00 every 30 minutes: 09:00 09:30 ... 11:30 (the closing time is not offered).
export function timesIn(from: string, to: string, step: number): string[] {
    const result: string[] = [];
    for (let m = minutes(from); m < minutes(to); m += Math.max(step, 1)) result.push(hhmm(m));
    return result;
}

export const addDays = (date: string, days: number): string =>
    new Date(toUtc(date).getTime() + days * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (date: string): number => toUtc(date).getUTCDay();

// The date and time in the shop's time zone. A wrong time zone name falls back to UTC.
export function localNow(now: Date, timezone: string | null): { date: string; time: string } {
    const read = (zone: string) => {
        const parts = Object.fromEntries(
            new Intl.DateTimeFormat('en-CA', {
                timeZone: zone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
            })
                .formatToParts(now)
                .map((p) => [p.type, p.value]),
        );
        return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
    };
    try {
        return read(timezone || 'UTC');
    } catch {
        return read('UTC');
    }
}

const isBlocked = (date: string, blocked: Schedule['blockedDates']) =>
    blocked.some((range) => date >= range.from && date <= range.to);

export function computeAvailability(input: AvailabilityInput): Availability {
    const { method, schedule } = input;
    const empty: Availability = { dates: [], dispatchDate: null };
    if (!input.datePicker) return empty; // the customer only chooses the method

    const local = localNow(input.now, input.timezone);
    const today = local.date;
    const cutoffPassed = schedule.cutoffTime !== null && local.time >= schedule.cutoffTime;
    const lastDate = addDays(today, schedule.bookingWindowDays);

    // The first day the order can start to be handled.
    const start = addDays(today, schedule.minNoticeDays + (cutoffPassed ? 1 : 0));

    let earliest = start;
    let dispatchDate: string | null = null;

    if (method === 'shipping') {
        // The parcel goes to the courier on the first dispatch day, then travels.
        const dispatchDays = schedule.dispatchDays ?? [];
        for (let i = 0; i <= 366 && dispatchDate === null; i += 1) {
            const day = addDays(start, i);
            if (dispatchDays.includes(weekdayOf(day)) && !isBlocked(day, schedule.blockedDates)) dispatchDate = day;
        }
        if (dispatchDate === null) return empty;
        earliest = addDays(dispatchDate, schedule.transitDays ?? 0);
    }

    const dates: AvailableDate[] = [];
    for (let day = earliest; day <= lastDate; day = addDays(day, 1)) {
        const weekday = weekdayOf(day);
        if (!schedule.weekdays.includes(weekday) || isBlocked(day, schedule.blockedDates)) continue;
        // A day that reached its order limit is not offered.
        if (schedule.dailyOrderLimit != null && (input.dailyBooked?.get(day) ?? 0) >= schedule.dailyOrderLimit) continue;

        let slots: [string, string][] = [];
        let times: string[] = [];
        if (input.timePicker) {
            const windows = [...(schedule.timeSlots[String(weekday) as keyof Schedule['timeSlots']] ?? [])];
            if (input.timeMode === 'time') {
                const step = schedule.timeStepMinutes ?? 30;
                times = [...new Set(windows.flatMap(([from, to]) => timesIn(from, to, step)))]
                    // Today: a time that has already passed cannot be chosen.
                    .filter((t) => day !== today || t > local.time)
                    .sort();
                if (times.length === 0) continue;
            } else {
                slots = windows
                    .filter(([from]) => day !== today || from > local.time)
                    // A full slot is not offered.
                    .filter(([from, to, max]) => max == null || (input.booked?.get(bookedKey(day, from, to)) ?? 0) < max)
                    .map(([from, to]): [string, string] => [from, to])
                    .sort((a, b) => a[0].localeCompare(b[0]));
                if (slots.length === 0) continue; // no slot left, so the day cannot be chosen
            }
        }
        dates.push({ date: day, slots, times });
    }
    return { dates, dispatchDate };
}

// ZIP or PIN codes are saved in capital letters without spaces.
export const normalizePostcode = (code: string): string => code.replace(/\s+/g, '').toUpperCase();
export const isPostcodeServed = (served: string[], code: string): boolean =>
    served.includes(normalizePostcode(code));