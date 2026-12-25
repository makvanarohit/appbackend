// The delivery choice that the cart widget saves in the cart attributes (see extensions/delivery-widget).
// A customer can change cart attributes in the browser, so every value is checked.
import { z } from 'zod';

export const CHOICE_ATTRIBUTE_NAMES = ['Delivery Method', '_dd_method', 'Delivery Date', 'Delivery Time', 'Pickup Location', '_dd_location'] as const;

const noteAttributes = z.array(z.object({ name: z.string(), value: z.string() }));

// Webhook payload -> only the attributes of the widget, and only if they look right.
// Nothing else from note_attributes is kept: they can hold anything a customer typed.
export function pickChoiceAttributes(value: unknown): { name: string; value: string }[] {
    const list = noteAttributes.safeParse(value);
    if (!list.success) return [];
    return list.data.filter((a) => (CHOICE_ATTRIBUTE_NAMES as readonly string[]).includes(a.name) && a.value.length <= 200);
}

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

const choiceAttributes = z.object({
    _dd_method: optional(z.enum(['pickup', 'local_delivery', 'shipping'])),
    'Delivery Method': optional(z.string().trim().max(60)),
    'Delivery Date': optional(z.iso.date()),
    // "HH:MM - HH:MM" (a slot) or "HH:MM" (an exact time)
    'Delivery Time': optional(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d( - ([01]\d|2[0-3]):[0-5]\d)?$/)),
    'Pickup Location': optional(z.string().trim().max(120)),
    _dd_location: optional(z.coerce.number().int().positive()),
});

export interface ParsedChoice {
    methodCode: 'pickup' | 'local_delivery' | 'shipping' | null;
    methodName: string | null; // the name the customer saw
    date: string | null;
    slot: [string, string | null] | null; // [start, end] for a slot, [time, null] for an exact time
    locationId: number | null;
    locationName: string | null;
}

// Returns null when the order has no delivery choice at all.
export function parseChoice(attributes: Record<string, string>): ParsedChoice | null {
    const a = choiceAttributes.parse(attributes);
    const slot = a['Delivery Time']?.split(' - ');
    const choice: ParsedChoice = {
        methodCode: a._dd_method ?? null,
        methodName: a['Delivery Method'] ?? null,
        date: a['Delivery Date'] ?? null,
        slot: slot ? [slot[0], slot[1] ?? null] : null,
        locationId: a._dd_location ?? null,
        locationName: a['Pickup Location'] ?? null,
    };
    const empty = !choice.methodCode && !choice.methodName && !choice.date;
    return empty ? null : choice;
}