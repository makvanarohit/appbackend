import { z } from 'zod';

// ---------- small building blocks ----------
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24 hour)');
const date = z.iso.date(); // YYYY-MM-DD, real dates only
const weekdays = z
    .array(z.number().int().min(0).max(6))
    .max(7)
    .refine((days) => new Set(days).size === days.length, 'A weekday is repeated');
const method = z.enum(['pickup', 'local_delivery', 'shipping']);

// [from, to] or [from, to, order limit]. No limit (or null) means unlimited.
const limit = z.number().int().min(1).max(10000).nullable();
const slot = z
    .union([z.tuple([time, time]), z.tuple([time, time, limit])])
    .refine(([start, end]) => end > start, 'Slot end must be after start');
const daySlots = z
    .array(slot)
    .max(24)
    .refine((slots) => {
        const sorted = [...slots].sort((a, b) => a[0].localeCompare(b[0]));
        return sorted.every((s, i) => i === 0 || s[0] >= sorted[i - 1][1]);
    }, 'Time slots overlap');

const blockedDate = z
    .strictObject({ from: date, to: date, reason: z.string().max(120).optional() })
    .refine((range) => range.to >= range.from, '"to" must not be before "from"');

// ---------- schedule ----------
export const scheduleSchema = z.strictObject({
    minNoticeDays: z.number().int().min(0).max(365),
    cutoffTime: time.nullable(),
    bookingWindowDays: z.number().int().min(1).max(365),
    // The most orders for one day (all slots together). null = no limit. A full day is not offered.
    dailyOrderLimit: z.number().int().min(1).max(100000).nullable().default(null),
    weekdays,
    // Slot mode: the slots. Time mode: the open hours (the customer picks a time inside them).
    timeStepMinutes: z.number().int().min(5).max(240).default(30),
    timeSlots: z.partialRecord(z.enum(['0', '1', '2', '3', '4', '5', '6']), daySlots),
    blockedDates: z.array(blockedDate).max(200),
});

export const shippingScheduleSchema = scheduleSchema.extend({
    dispatchDays: weekdays,
    transitDays: z.number().int().min(0).max(60),
});

// ---------- method settings ----------
const switches = {
    enabled: z.boolean(),
    displayName: z.string().trim().min(1).max(60),
    datePicker: z.boolean(),
    timePicker: z.boolean(),
    // slot = fixed ranges (can have an order limit). time = an exact time, every few minutes.
    timeMode: z.enum(['slot', 'time']).default('slot'),
};
const timeNeedsDate = (m: { datePicker: boolean; timePicker: boolean }) => m.datePicker || !m.timePicker;
const TIME_NEEDS_DATE = { message: 'Time picker needs the date picker', path: ['timePicker'] };

// Extra rules for a method that has its own schedule.
function checkSchedule(
    value: {
        enabled: boolean;
        datePicker: boolean;
        timePicker: boolean;
        schedule: { weekdays: number[]; timeSlots: Record<string, unknown[] | undefined>; dispatchDays?: number[] };
    },
    ctx: z.RefinementCtx,
): void {
    const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: ['schedule', path], message });
    if (!value.enabled || !value.datePicker) return;
    if (value.schedule.weekdays.length === 0) add('weekdays', 'Choose at least one day');
    if (value.schedule.dispatchDays?.length === 0) add('dispatchDays', 'Choose at least one dispatch day');
    if (value.timePicker && value.schedule.weekdays.some((d) => !value.schedule.timeSlots[String(d)]?.length)) {
        add('timeSlots', 'Every open day needs at least one time slot');
    }
}

export const sectionSchemas = {
    general: z.strictObject({
        methodOrder: z
            .array(method)
            .length(3)
            .refine((list) => new Set(list).size === 3, 'List each method once'),
        defaultMethod: method.nullable(),
        selectionRequired: z.boolean(),
        hideExpressButtons: z.boolean(),
        autoSelectFirst: z.boolean(),
        dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']),
        timeFormat: z.enum(['12h', '24h']),
        weekStart: z.number().int().min(0).max(6),
        accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a color like #008060'),
        // Where the widget may show. The merchant also adds the widget in the theme editor.
        widgetPlacement: z
            .strictObject({ cartPage: z.boolean(), cartDrawer: z.boolean(), productPage: z.boolean() })
            .refine((p) => p.cartPage || p.cartDrawer || p.productPage, 'Choose at least one place'),
        texts: z.strictObject({
            widgetTitle: z.string().max(120),
            dateLabel: z.string().max(60),
            timeLabel: z.string().max(60),
            helpText: z.string().max(200),
            requiredError: z.string().max(200),
            outsideArea: z.string().max(200),
            // Other texts of the widget. A shop saved before they existed gets the default.
            pickupLocationLabel: z.string().trim().min(1).max(60).default('Pickup location'),
            chooseLocation: z.string().trim().min(1).max(60).default('Choose a location'),
            zipLabel: z.string().trim().min(1).max(60).default('ZIP or PIN code'),
            loading: z.string().trim().min(1).max(60).default('Loading…'),
            noDates: z.string().trim().min(1).max(200).default('No dates are available right now.'),
            loadError: z.string().trim().min(1).max(200).default('Could not load dates. Please try again.'),
        }),
    }),
    pickup: z.strictObject(switches).refine(timeNeedsDate, TIME_NEEDS_DATE),
    local_delivery: z
        .strictObject({
            ...switches,
            schedule: scheduleSchema,
            postcodes: z
                .array(
                    z
                        .string()
                        .transform((code) => code.replace(/\s+/g, '').toUpperCase())
                        .pipe(z.string().min(2).max(16)),
                )
                .max(3000), // the /api body limit is 100 kB
        })
        .refine(timeNeedsDate, TIME_NEEDS_DATE)
        .superRefine(checkSchedule),
    shipping: z
        .strictObject({ ...switches, schedule: shippingScheduleSchema })
        .refine(timeNeedsDate, TIME_NEEDS_DATE)
        .superRefine(checkSchedule),
};

export const locationSchema = z.strictObject({
    name: z.string().trim().min(1).max(120),
    address: z.string().trim().min(1).max(500),
    phone: z.string().trim().max(30).nullable(),
    instructions: z.string().trim().max(500).nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(1000),
    schedule: scheduleSchema,
});

export type Schedule = z.infer<typeof scheduleSchema>;
export type SlotInput = z.infer<typeof slot>;
export type Section = keyof typeof sectionSchemas;
export type Settings = { [K in Section]: z.infer<(typeof sectionSchemas)[K]> };
export type PickupLocationInput = z.infer<typeof locationSchema>;
export type PickupLocation = PickupLocationInput & { id: number };

export function isSection(value: unknown): value is Section {
    return typeof value === 'string' && Object.hasOwn(sectionSchemas, value);
}

// ---------- defaults (used until the merchant saves) ----------
const defaultSchedule: z.infer<typeof scheduleSchema> = {
    minNoticeDays: 1,
    cutoffTime: null,
    bookingWindowDays: 30,
    dailyOrderLimit: null,
    timeStepMinutes: 30,
    weekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: {},
    blockedDates: [],
};
const off = { enabled: false, datePicker: true, timePicker: false, timeMode: 'slot' as const };

export const DEFAULT_SETTINGS: Settings = {
    general: {
        methodOrder: ['pickup', 'local_delivery', 'shipping'],
        defaultMethod: null,
        selectionRequired: false,
        hideExpressButtons: false,
        autoSelectFirst: false,
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        weekStart: 1,
        accentColor: '#000000',
        widgetPlacement: { cartPage: true, cartDrawer: false, productPage: false },
        texts: {
            widgetTitle: 'How do you want your order?',
            dateLabel: 'Choose a date',
            timeLabel: 'Choose a time',
            helpText: '',
            requiredError: 'Please choose a date and time',
            outsideArea: 'Sorry, we do not deliver to this area',
            pickupLocationLabel: 'Pickup location',
            chooseLocation: 'Choose a location',
            zipLabel: 'ZIP or PIN code',
            loading: 'Loading…',
            noDates: 'No dates are available right now.',
            loadError: 'Could not load dates. Please try again.',
        },
    },
    pickup: { ...off, displayName: 'Store Pickup' },
    local_delivery: { ...off, displayName: 'Local Delivery', schedule: defaultSchedule, postcodes: [] },
    shipping: {
        ...off,
        displayName: 'Shipping',
        schedule: { ...defaultSchedule, dispatchDays: [1, 2, 3, 4, 5], transitDays: 3 },
    },
};