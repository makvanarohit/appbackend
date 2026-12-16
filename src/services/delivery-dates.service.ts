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
    schedule: ScheduleInput;
    now: Date;
    timezone: string | null;
}

export interface AvailableDate {
    date: string;
    slots: [string, string][]; // empty when the time picker is off
}

export interface Availability {
    dates: AvailableDate[];
    dispatchDate: string | null; // shipping only
}

// ---------- dates without time zone problems (everything is UTC midnight) ----------
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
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

        let slots: [string, string][] = [];
        if (input.timePicker) {
            slots = [...(schedule.timeSlots[String(weekday) as keyof Schedule['timeSlots']] ?? [])]
                // Today: a slot that has already started cannot be chosen.
                .filter(([from]) => day !== today || from > local.time)
                .sort((a, b) => a[0].localeCompare(b[0]));
            if (slots.length === 0) continue; // no slot left, so the day cannot be chosen
        }
        dates.push({ date: day, slots });
    }
    return { dates, dispatchDate };
}

// ZIP or PIN codes are saved in capital letters without spaces.
export const normalizePostcode = (code: string): string => code.replace(/\s+/g, '').toUpperCase();
export const isPostcodeServed = (served: string[], code: string): boolean =>
    served.includes(normalizePostcode(code));