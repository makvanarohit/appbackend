// Form checks for the delivery pages. Keep them the same as the backend model
// (backend: src/models/delivery-settings.model.ts). The backend still checks everything.
import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24 hour time, like 17:00');
const wholeNumber = (min: number, max: number) =>
    z.number('Enter a number').int('Enter a whole number').min(min, `Minimum is ${min}`).max(max, `Maximum is ${max}`);

const limit = z
    .number('Enter a number')
    .int('Enter a whole number')
    .min(1, 'Minimum is 1')
    .max(10000, 'Maximum is 10000')
    .nullable();
const daySlots = z
    .array(
        z
            .union([z.tuple([time, time]), z.tuple([time, time, limit])])
            .refine(([from, to]) => to > from, '"To" must be after "From"'),
    )
    .max(24, 'Up to 24 slots a day')
    .refine((slots) => {
        const sorted = [...slots].sort((a, b) => a[0].localeCompare(b[0]));
        return sorted.every((s, i) => i === 0 || s[0] >= sorted[i - 1][1]);
    }, 'Time slots overlap');

export const scheduleSchema = z.object({
    minNoticeDays: wholeNumber(0, 365),
    cutoffTime: time.nullable(),
    bookingWindowDays: wholeNumber(1, 365),
    dailyOrderLimit: z.number('Enter a number').int('Enter a whole number').min(1, 'Minimum is 1').max(100000, 'Maximum is 100000').nullable(),
    weekdays: z.array(z.number()),
    timeStepMinutes: wholeNumber(5, 240),
    timeSlots: z.record(z.string(), daySlots),
    blockedDates: z
        .array(
            z
                .object({
                    from: z.iso.date('Choose a date'),
                    to: z.iso.date('Choose a date'),
                    reason: z.string().max(120).optional(),
                })
                .refine((d) => d.to >= d.from, '"To" must not be before "From"'),
        )
        .max(200, 'Up to 200 blocked dates'),
});

// One code per line or separated by commas. Spaces inside a code are removed.
export const toCodes = (text: string) => [
    ...new Set(text.split(/[\n,]+/).map((c) => c.replace(/\s+/g, '').toUpperCase()).filter(Boolean)),
];

export const localDeliverySchema = z
    .object({
        enabled: z.boolean(),
        displayName: z.string().trim().min(1, 'Enter a name').max(60),
        datePicker: z.boolean(),
        timePicker: z.boolean(),
        timeMode: z.enum(['slot', 'time']),
        schedule: scheduleSchema,
        postcodeText: z
            .string()
            .refine((t) => toCodes(t).every((c) => /^[A-Z0-9-]{2,16}$/.test(c)), 'Use only letters, numbers and "-" (2 to 16 long)')
            .refine((t) => toCodes(t).length <= 3000, 'Up to 3000 codes'),
    })
    .superRefine((v, ctx) => {
        const add = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
        if (!v.enabled) return;
        if (toCodes(v.postcodeText).length === 0) add(['postcodeText'], 'Add at least one ZIP or PIN code');
        if (!v.datePicker) return;
        if (v.schedule.weekdays.length === 0) add(['schedule', 'weekdays'], 'Choose at least one day');
        if (!v.timePicker) return;
        for (const day of v.schedule.weekdays) {
            if (!v.schedule.timeSlots[String(day)]?.length) {
                add(['schedule', 'timeSlots', String(day)], 'Add at least one time slot');
            }
        }
    });

export type LocalDeliveryForm = z.infer<typeof localDeliverySchema>;

const switches = {
    enabled: z.boolean(),
    displayName: z.string().trim().min(1, 'Enter a name').max(60),
    datePicker: z.boolean(),
    timePicker: z.boolean(),
    timeMode: z.enum(['slot', 'time']),
};

export const pickupMethodSchema = z.object(switches);

export const pickupLocationSchema = z
    .object({
        name: z.string().trim().min(1, 'Enter a name').max(120),
        address: z.string().trim().min(1, 'Enter an address').max(500),
        phone: z.string().regex(/^[0-9+()\- ]{6,30}$/, 'Enter a correct phone number').nullable(),
        instructions: z.string().max(500).nullable(),
        isActive: z.boolean(),
        sortOrder: z.number(),
        schedule: scheduleSchema,
    })
    .superRefine((v, ctx) => {
        if (v.isActive && v.schedule.weekdays.length === 0) {
            ctx.addIssue({ code: 'custom', path: ['schedule', 'weekdays'], message: 'Choose at least one day' });
        }
    });

export const shippingSchema = z
    .object({
        ...switches,
        schedule: scheduleSchema.extend({ dispatchDays: z.array(z.number()), transitDays: wholeNumber(0, 60) }),
    })
    .superRefine((v, ctx) => {
        const add = (path: string[], message: string) => ctx.addIssue({ code: 'custom', path, message });
        if (!v.enabled || !v.datePicker) return;
        if (v.schedule.dispatchDays.length === 0) add(['schedule', 'dispatchDays'], 'Choose at least one dispatch day');
        if (v.schedule.weekdays.length === 0) add(['schedule', 'weekdays'], 'Choose at least one delivery day');
        if (!v.timePicker) return;
        for (const day of v.schedule.weekdays) {
            if (!v.schedule.timeSlots[String(day)]?.length) {
                add(['schedule', 'timeSlots', String(day)], 'Add at least one time slot');
            }
        }
    });

const method = z.enum(['pickup', 'local_delivery', 'shipping']);
const text = (max: number) => z.string().max(max, `Up to ${max} characters`);

export const generalSchema = z.object({
    methodOrder: z.array(method).length(3),
    defaultMethod: method.nullable(),
    selectionRequired: z.boolean(),
    hideExpressButtons: z.boolean(),
    autoSelectFirst: z.boolean(),
    dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']),
    timeFormat: z.enum(['12h', '24h']),
    weekStart: z.number().int().min(0).max(6),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a color like #008060'),
    widgetPlacement: z
        .object({ cartPage: z.boolean(), cartDrawer: z.boolean(), productPage: z.boolean() })
        .refine((p) => p.cartPage || p.cartDrawer || p.productPage, 'Choose at least one place'),
    texts: z.object({
        widgetTitle: text(120),
        dateLabel: text(60).min(1, 'Enter a label'),
        timeLabel: text(60).min(1, 'Enter a label'),
        helpText: text(200),
        requiredError: text(200).min(1, 'Enter a message'),
        outsideArea: text(200).min(1, 'Enter a message'),
        pickupLocationLabel: text(60).min(1, 'Enter a label'),
        chooseLocation: text(60).min(1, 'Enter a label'),
        zipLabel: text(60).min(1, 'Enter a label'),
        loading: text(60).min(1, 'Enter a text'),
        noDates: text(200).min(1, 'Enter a message'),
        loadError: text(200).min(1, 'Enter a message'),
    }),
});