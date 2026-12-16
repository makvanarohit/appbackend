// Weekdays, time slots, notice, cut-off, booking window and blocked dates.
// Used by pickup locations now, and by local delivery and shipping later.
import type { Schedule } from '@/types/deliverySettings';
import { checkedOf, messageIn, valueOf } from './fields';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface Props {
    value: Schedule;
    showSlots: boolean;
    disabled: boolean;
    noticeLabel?: string;
    daysHeading?: string;
    onChange: (next: Schedule) => void;
    // Form errors for this schedule (optional).
    errors?: Partial<Record<keyof Schedule, unknown>>;
}

const ScheduleEditor = ({
    value, showSlots, disabled, onChange, errors,
    noticeLabel = 'Minimum notice (days)', daysHeading = 'Open days',
}: Props) => {
    const set = (part: Partial<Schedule>) => onChange({ ...value, ...part });
    const slotsOf = (day: number) => value.timeSlots[String(day)] ?? [];
    const setSlots = (day: number, slots: [string, string][]) =>
        set({ timeSlots: { ...value.timeSlots, [String(day)]: slots } });
    const setBlocked = (index: number, part: Partial<Schedule['blockedDates'][number]>) =>
        set({ blockedDates: value.blockedDates.map((b, i) => (i === index ? { ...b, ...part } : b)) });

    return (
        <s-stack gap="base">
            <s-number-field label={noticeLabel} min={0} max={365} disabled={disabled}
                value={String(value.minNoticeDays)} error={messageIn(errors?.minNoticeDays)}
                onChange={(e) => set({ minNoticeDays: Number(valueOf(e)) })} />
            <s-text-field label="Daily cut-off time" placeholder="17:00"
                details="24 hour. Leave empty for no cut-off." disabled={disabled}
                value={value.cutoffTime ?? ''} error={messageIn(errors?.cutoffTime)}
                onChange={(e) => set({ cutoffTime: valueOf(e).trim() || null })} />
            <s-number-field label="Customers can book this many days ahead" min={1} max={365} disabled={disabled}
                value={String(value.bookingWindowDays)} error={messageIn(errors?.bookingWindowDays)}
                onChange={(e) => set({ bookingWindowDays: Number(valueOf(e)) })} />

            <s-heading>{daysHeading}</s-heading>
            {messageIn(errors?.weekdays) && <s-text tone="critical">{messageIn(errors?.weekdays)}</s-text>}
            {DAYS.map((name, day) => {
                const open = value.weekdays.includes(day);
                return (
                    <s-stack key={name} gap="small-200">
                        <s-checkbox label={name} checked={open} disabled={disabled}
                            onChange={(e) => set({
                                weekdays: checkedOf(e)
                                    ? [...value.weekdays, day].sort()
                                    : value.weekdays.filter((d) => d !== day),
                            })} />
                        {open && showSlots && (
                            <s-box paddingInlineStart="large">
                                <s-stack gap="small-200">
                                    {messageIn((errors?.timeSlots as Record<string, unknown> | undefined)?.[String(day)]) && (
                                        <s-text tone="critical">
                                            {messageIn((errors?.timeSlots as Record<string, unknown>)[String(day)])}
                                        </s-text>
                                    )}
                                    {slotsOf(day).map((slot, i) => (
                                        <s-stack key={i} direction="inline" gap="small-200" alignItems="end">
                                            {(['From', 'To'] as const).map((label, part) => (
                                                <s-text-field key={label} label={label} placeholder="10:00"
                                                    disabled={disabled} value={slot[part]}
                                                    onChange={(e) => setSlots(day, slotsOf(day).map((s, j) => {
                                                        if (j !== i) return s;
                                                        const next: [string, string] = [s[0], s[1]];
                                                        next[part] = valueOf(e).trim();
                                                        return next;
                                                    }))} />
                                            ))}
                                            <s-button icon="delete" accessibilityLabel="Remove time slot" disabled={disabled}
                                                onClick={() => setSlots(day, slotsOf(day).filter((_, j) => j !== i))} />
                                        </s-stack>
                                    ))}
                                    <s-stack direction="inline" gap="small-200">
                                        <s-button icon="plus" disabled={disabled}
                                            onClick={() => setSlots(day, [...slotsOf(day), ['10:00', '13:00']])}>
                                            Add time slot
                                        </s-button>
                                        <s-button variant="tertiary" disabled={disabled || slotsOf(day).length === 0}
                                            onClick={() => set({
                                                timeSlots: Object.fromEntries(value.weekdays.map((d) => [String(d), slotsOf(day)])),
                                            })}>
                                            Copy to all open days
                                        </s-button>
                                    </s-stack>
                                </s-stack>
                            </s-box>
                        )}
                    </s-stack>
                );
            })}

            <s-heading>Blocked dates</s-heading>
            {messageIn(errors?.blockedDates) && <s-text tone="critical">{messageIn(errors?.blockedDates)}</s-text>}
            {value.blockedDates.map((blocked, i) => (
                <s-stack key={i} direction="inline" gap="small-200" alignItems="end">
                    <s-date-field label="From" value={blocked.from} disabled={disabled}
                        onChange={(e) => setBlocked(i, { from: valueOf(e) })} />
                    <s-date-field label="To" value={blocked.to} disabled={disabled}
                        onChange={(e) => setBlocked(i, { to: valueOf(e) })} />
                    <s-text-field label="Reason (optional)" maxLength={120} value={blocked.reason ?? ''}
                        disabled={disabled} onChange={(e) => setBlocked(i, { reason: valueOf(e) })} />
                    <s-button icon="delete" accessibilityLabel="Remove blocked date" disabled={disabled}
                        onClick={() => set({ blockedDates: value.blockedDates.filter((_, j) => j !== i) })} />
                </s-stack>
            ))}
            <s-stack direction="inline">
                <s-button icon="plus" disabled={disabled}
                    onClick={() => {
                        const today = new Date().toISOString().slice(0, 10);
                        set({ blockedDates: [...value.blockedDates, { from: today, to: today }] });
                    }}>
                    Add blocked date
                </s-button>
            </s-stack>
        </s-stack>
    );
};

export default ScheduleEditor;