import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { shippingSchema } from '@/schemas/delivery';
import LoadingScreen from '@/components/LoadingScreen';
import ScheduleEditor from '@/components/delivery/ScheduleEditor';
import { checkedOf, valueOf } from '@/components/delivery/fields';
import { useApiGet } from '@/hooks/useApiGet';
import { useApiSend } from '@/hooks/useApiSend';
import useCanEdit from '@/hooks/useCanEdit';
import { showToast } from '@/lib/shopifyBridge';
import type { DeliverySettings, ShippingSettings } from '@/types/deliverySettings';

const PATH = '/api/delivery-settings';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const Form = ({ initial }: { initial: DeliverySettings }) => {
    const canEdit = useCanEdit();
    const { send, isSaving, error } = useApiSend();
    const { control, setValue, reset, handleSubmit, formState } = useForm<ShippingSettings>({
        resolver: zodResolver(shippingSchema),
        defaultValues: initial.shipping,
    });
    const { errors, isSubmitted } = formState;
    const method = useWatch({ control }) as ShippingSettings;
    const [version, setVersion] = useState(initial.version);
    const disabled = !canEdit || isSaving;
    const { schedule } = method;
    const options = { shouldDirty: true, shouldValidate: isSubmitted };
    const change = (part: Partial<ShippingSettings>) => {
        for (const [key, value] of Object.entries(part)) setValue(key as keyof ShippingSettings, value as never, options);
    };
    const changeSchedule = (part: Partial<ShippingSettings['schedule']>) =>
        change({ schedule: { ...schedule, ...part } });

    const save = handleSubmit(async (data) => {
        try {
            const result = await send<{ version: number; data: ShippingSettings }>(
                `${PATH}/shipping`,
                'PUT',
                { version, data },
            );
            setVersion(result.version);
            reset(result.data);
            showToast('Saved');
        } catch { /* shown in the banner */ }
    });

    const missingSlots = method.timePicker && schedule.weekdays.some((d) => !schedule.timeSlots[String(d)]?.length);

    return (
        <s-page heading="Shipping">
            {error && <s-banner tone="critical" heading="Not saved">{error}</s-banner>}
            {missingSlots && (
                <s-banner tone="warning">The time picker is on, but some delivery days have no time slot.</s-banner>
            )}

            <s-section heading="Shipping method">
                <s-stack gap="base">
                    <s-switch label="Offer shipping" checked={method.enabled} disabled={disabled}
                        onChange={(e) => change({ enabled: checkedOf(e) })} />
                    <s-text-field label="Name shown to customers" maxLength={60} value={method.displayName} error={errors.displayName?.message}
                        disabled={disabled} onInput={(e) => change({ displayName: valueOf(e) })} />
                    <s-checkbox label="Customers choose a date" checked={method.datePicker} disabled={disabled}
                        onChange={(e) => change({
                            datePicker: checkedOf(e), timePicker: checkedOf(e) && method.timePicker,
                        })} />
                    <s-checkbox label="Customers choose a time slot" details="Turn on only if your courier can keep the time." checked={method.timePicker}
                        disabled={disabled || !method.datePicker}
                        onChange={(e) => change({ timePicker: checkedOf(e) })} />
                </s-stack>
            </s-section>

            <s-section heading="Dispatch and transit">
                <s-stack gap="base">
                    <s-heading>Days you give parcels to the courier</s-heading>
                    {errors.schedule?.dispatchDays && (
                        <s-text tone="critical">{errors.schedule.dispatchDays.message}</s-text>
                    )}
                    <s-stack direction="inline" gap="base">
                        {DAYS.map((name, day) => (
                            <s-checkbox key={name} label={name} disabled={disabled}
                                checked={schedule.dispatchDays.includes(day)}
                                onChange={(e) => changeSchedule({
                                    dispatchDays: checkedOf(e)
                                        ? [...schedule.dispatchDays, day].sort()
                                        : schedule.dispatchDays.filter((d) => d !== day),
                                })} />
                        ))}
                    </s-stack>
                    <s-number-field label="Days in transit" min={0} max={60} disabled={disabled}
                        details="Days the courier takes to deliver after dispatch."
                        value={String(schedule.transitDays)} error={errors.schedule?.transitDays?.message}
                        onChange={(e) => changeSchedule({ transitDays: Number(valueOf(e)) })} />
                </s-stack>
            </s-section>

            <s-section heading="Schedule">
                <ScheduleEditor value={schedule} showSlots={method.timePicker} disabled={disabled}
                    noticeLabel="Processing days (time to pack the order)"
                    daysHeading="Days the courier delivers"
                    errors={errors.schedule}
                    onChange={(next) => changeSchedule(next)} />
            </s-section>

            <s-stack direction="inline">
                <s-button variant="primary" loading={isSaving} disabled={disabled} onClick={() => void save()}>
                    Save shipping
                </s-button>
            </s-stack>
        </s-page>
    );
};

const Shipping = () => {
    const { data, error, isLoading, reload } = useApiGet<DeliverySettings>(PATH);
    if (isLoading) return <LoadingScreen />;
    if (error || !data) {
        return (
            <s-page heading="Shipping">
                <s-banner tone="critical" heading="Could not load settings">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={() => void reload()}>Try again</s-button>
                </s-banner>
            </s-page>
        );
    }
    return <Form initial={data} />;
};

export default Shipping;