// The schedule of a method or a pickup location:
// open days, time slots (or open hours), notice, cut-off, how far ahead, and blocked dates.
// Used by pickup locations, local delivery and shipping.
//
// Short by design: the slots are written ONCE for all open days. Only when some days have different
// hours does the editor show a list for each day. The saved data is the same in both views
// (timeSlots per weekday), so nothing else in the app changes.
import { useState } from 'react';
import type { Schedule, Slot } from '@/types/deliverySettings';
import { messageIn, valueOf } from './fields';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // the week starts on Monday here

interface Props {
    value: Schedule;
    showSlots: boolean;
    timeMode?: 'slot' | 'time'; // default: slot
    disabled: boolean;
    noticeLabel?: string;
    daysHeading?: string;
    onChange: (next: Schedule) => void;
    // Form errors for this schedule (optional).
    errors?: Partial<Record<keyof Schedule, unknown>>;
}

// ---------- one list of slots ----------
interface SlotRowsProps {
    slots: Slot[];
    timeMode: 'slot' | 'time';
    disabled: boolean;
    error?: string;
    onChange: (next: Slot[]) => void;
}

const SlotRows = ({ slots, timeMode, disabled, error, onChange }: SlotRowsProps) => {
    const edit = (index: number, part: 0 | 1, text: string) =>
        onChange(
            slots.map((slot, i) => {
                if (i !== index) return slot;
                const next: Slot = [slot[0], slot[1], slot[2] ?? null];
                next[part] = text;
                return timeMode === 'time' ? [next[0], next[1]] : next;
            }),
        );
    const editLimit = (index: number, text: string) =>
        onChange(slots.map((slot, i) => (i === index ? ([slot[0], slot[1], text === '' ? null : Number(text)] as Slot) : slot)));

    return (
        <s-stack gap="small-200">
            {error && <s-text tone="critical">{error}</s-text>}
            {slots.map((slot, i) => (
                <s-stack key={i} direction="inline" gap="small-200" alignItems="end">
                    <s-text-field label="From" placeholder="10:00" disabled={disabled} value={slot[0]}
                        onChange={(e) => edit(i, 0, valueOf(e).trim())} />
                    <s-text-field label="To" placeholder="13:00" disabled={disabled} value={slot[1]}
                        onChange={(e) => edit(i, 1, valueOf(e).trim())} />
                    {timeMode === 'slot' && (
                        <s-number-field label="Order limit" min={1} max={10000} placeholder="No limit" disabled={disabled}
                            value={slot[2] == null ? '' : String(slot[2])} onChange={(e) => editLimit(i, valueOf(e).trim())} />
                    )}
                    <s-button icon="delete" accessibilityLabel={timeMode === 'time' ? 'Remove open hours' : 'Remove time slot'}
                        disabled={disabled} onClick={() => onChange(slots.filter((_, j) => j !== i))} />
                </s-stack>
            ))}
            <s-stack direction="inline">
                <s-button icon="plus" disabled={disabled}
                    onClick={() => onChange([...slots, timeMode === 'time' ? ['09:00', '17:00'] : ['10:00', '13:00', null]])}>
                    {timeMode === 'time' ? 'Add open hours' : 'Add time slot'}
                </s-button>
            </s-stack>
        </s-stack>
    );
};

// ---------- the editor ----------
const ScheduleEditor = ({
    value, showSlots, timeMode = 'slot', disabled, onChange, errors,
    noticeLabel = 'Minimum notice (days)', daysHeading = 'Open days',
}: Props) => {
    const [diffOn, setDiffOn] = useState(false); // the person turned on "different hours"
    const [confirming, setConfirming] = useState(false);
    const [rulesOpen, setRulesOpen] = useState(false);
    const [blockedOpen, setBlockedOpen] = useState(false);

    const set = (part: Partial<Schedule>) => onChange({ ...value, ...part });
    const open = ORDER.filter((d) => value.weekdays.includes(d));
    const slotsOf = (day: number): Slot[] => value.timeSlots[String(day)] ?? [];
    const first = open.length > 0 ? slotsOf(open[0]) : [];
    const same = open.every((d) => JSON.stringify(slotsOf(d)) === JSON.stringify(first));
    const showDiff = diffOn || !same; // different hours are always shown, never hidden
    const timeErrors = (errors?.timeSlots ?? {}) as Record<string, unknown>;

    const setSlots = (days: number[], slots: Slot[]) =>
        set({ timeSlots: { ...value.timeSlots, ...Object.fromEntries(days.map((d) => [String(d), slots])) } });

    const toggleDay = (day: number) => {
        const on = value.weekdays.includes(day);
        const weekdays = on ? value.weekdays.filter((d) => d !== day) : [...value.weekdays, day].sort((a, b) => a - b);
        // A day that is switched on gets the hours of the other open days.
        const needsSlots = !on && showSlots && slotsOf(day).length === 0;
        set({
            weekdays,
            ...(needsSlots ? { timeSlots: { ...value.timeSlots, [String(day)]: first } } : {}),
        });
    };

    const turnDiff = (on: boolean) => {
        if (on) setDiffOn(true);
        else if (same) setDiffOn(false);
        else setConfirming(true);
    };
    const useFirstForAll = () => {
        setSlots(open, first);
        setDiffOn(false);
        setConfirming(false);
    };

    const setBlocked = (index: number, part: Partial<Schedule['blockedDates'][number]>) =>
        set({ blockedDates: value.blockedDates.map((b, i) => (i === index ? { ...b, ...part } : b)) });

    const ruleErrors = [errors?.minNoticeDays, errors?.cutoffTime, errors?.bookingWindowDays, errors?.dailyOrderLimit].some((e) => messageIn(e));
    const slotsTitle = timeMode === 'time' ? 'Open hours' : 'Time slots';

    return (
        <s-stack gap="base">
            {/* 1. Open days */}
            <s-stack gap="small-200">
                <s-heading>{daysHeading}</s-heading>
                <s-stack direction="inline" gap="small-200">
                    {ORDER.map((day) => {
                        const on = value.weekdays.includes(day);
                        return (
                            <s-button key={day} variant={on ? 'primary' : 'secondary'} disabled={disabled}
                                accessibilityLabel={`${DAYS[day]}: ${on ? 'open' : 'closed'}`} onClick={() => toggleDay(day)}>
                                {SHORT[day]}
                            </s-button>
                        );
                    })}
                </s-stack>
                {messageIn(errors?.weekdays) && <s-text tone="critical">{messageIn(errors?.weekdays)}</s-text>}
            </s-stack>

            {/* 2. Time slots (or open hours): once for all open days */}
            {showSlots && open.length > 0 && (
                <s-stack gap="small-200">
                    {timeMode === 'time' && (
                        <s-number-field label="Offer a time every (minutes)" min={5} max={240} disabled={disabled}
                            details="For example 30 gives 09:00, 09:30, 10:00 ... The closing time is not offered."
                            value={String(value.timeStepMinutes)} error={messageIn(errors?.timeStepMinutes)}
                            onChange={(e) => set({ timeStepMinutes: Number(valueOf(e)) })} />
                    )}
                    <s-heading>{showDiff ? `${slotsTitle} for each day` : `${slotsTitle} for every open day`}</s-heading>

                    {!showDiff && (
                        <SlotRows slots={first} timeMode={timeMode} disabled={disabled}
                            error={messageIn(timeErrors)} onChange={(slots) => setSlots(open, slots)} />
                    )}

                    {showDiff && open.map((day) => (
                        <s-box key={day} padding="small-200" border="base" borderRadius="base">
                            <s-stack gap="small-200">
                                <s-text type="strong">{DAYS[day]}</s-text>
                                <SlotRows slots={slotsOf(day)} timeMode={timeMode} disabled={disabled}
                                    error={messageIn(timeErrors[String(day)])} onChange={(slots) => setSlots([day], slots)} />
                            </s-stack>
                        </s-box>
                    ))}

                    <s-checkbox label="Some days have different hours" checked={showDiff} disabled={disabled}
                        onChange={(e) => turnDiff((e.currentTarget as { checked: boolean }).checked)} />
                    {confirming && (
                        <s-banner tone="warning" heading="Use the same hours for all open days?">
                            <s-paragraph>
                                {`The hours of ${DAYS[open[0]]} will replace the hours of the other open days.`}
                            </s-paragraph>
                            <s-stack direction="inline" gap="small-200">
                                <s-button variant="primary" onClick={useFirstForAll}>{`Use the hours of ${DAYS[open[0]]}`}</s-button>
                                <s-button onClick={() => setConfirming(false)}>Keep different hours</s-button>
                            </s-stack>
                        </s-banner>
                    )}
                </s-stack>
            )}

            {/* 3. Ordering rules */}
            <s-stack gap="small-200">
                <s-stack direction="inline" justifyContent="space-between" alignItems="center">
                    <s-stack gap="small-500">
                        <s-heading>Ordering rules</s-heading>
                        {!(rulesOpen || ruleErrors) && (
                            <s-text color="subdued">
                                {`Notice ${value.minNoticeDays} day(s) · cut-off ${value.cutoffTime ?? 'none'} · book ${value.bookingWindowDays} days ahead · ${value.dailyOrderLimit == null ? 'no daily limit' : `${value.dailyOrderLimit} orders a day`}`}
                            </s-text>
                        )}
                    </s-stack>
                    <s-button variant="tertiary" onClick={() => setRulesOpen(!rulesOpen)}>
                        {rulesOpen || ruleErrors ? 'Hide' : 'Edit'}
                    </s-button>
                </s-stack>
                {(rulesOpen || ruleErrors) && (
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
                        <s-number-field label="Order limit per day" min={1} max={100000} placeholder="No limit" disabled={disabled}
                            details="Most orders for one day, all slots together. A full day is not offered."
                            value={value.dailyOrderLimit == null ? '' : String(value.dailyOrderLimit)}
                            error={messageIn(errors?.dailyOrderLimit)}
                            onChange={(e) => {
                                const text = valueOf(e).trim();
                                set({ dailyOrderLimit: text === '' ? null : Number(text) });
                            }} />
                    </s-stack>
                )}
            </s-stack>

            {/* 4. Blocked dates */}
            <s-stack gap="small-200">
                <s-stack direction="inline" justifyContent="space-between" alignItems="center">
                    <s-heading>{`Blocked dates (${value.blockedDates.length})`}</s-heading>
                    <s-button variant="tertiary" onClick={() => setBlockedOpen(!blockedOpen)}>
                        {blockedOpen || messageIn(errors?.blockedDates) ? 'Hide' : 'Edit'}
                    </s-button>
                </s-stack>
                {(blockedOpen || messageIn(errors?.blockedDates)) && (
                    <s-stack gap="small-200">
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
                )}
            </s-stack>
        </s-stack>
    );
};

export default ScheduleEditor;