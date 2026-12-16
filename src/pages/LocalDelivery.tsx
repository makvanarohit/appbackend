import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { localDeliverySchema, toCodes } from '@/schemas/delivery';
import type { LocalDeliveryForm } from '@/schemas/delivery';
import LoadingScreen from '@/components/LoadingScreen';
import ScheduleEditor from '@/components/delivery/ScheduleEditor';
import { checkedOf, valueOf } from '@/components/delivery/fields';
import { useApiGet } from '@/hooks/useApiGet';
import { useApiSend } from '@/hooks/useApiSend';
import useCanEdit from '@/hooks/useCanEdit';
import { showToast } from '@/lib/shopifyBridge';
import type { DeliverySettings, LocalDeliverySettings, Schedule } from '@/types/deliverySettings';

const PATH = '/api/delivery-settings';

const Form = ({ initial }: { initial: DeliverySettings }) => {
    const canEdit = useCanEdit();
    const { send, isSaving, error } = useApiSend();
    const [version, setVersion] = useState(initial.version);
    const toForm = ({ postcodes, ...rest }: LocalDeliverySettings): LocalDeliveryForm => ({
        ...rest,
        postcodeText: postcodes.join('\n'),
    });
    const { control, handleSubmit, reset, setValue, formState } = useForm<LocalDeliveryForm>({
        resolver: zodResolver(localDeliverySchema),
        defaultValues: toForm(initial.local_delivery),
    });
    const { errors, isDirty } = formState;
    const [, datePicker, timePicker, codeText] = useWatch({
        control,
        name: ['enabled', 'datePicker', 'timePicker', 'postcodeText'],
    });
    const disabled = !canEdit || isSaving;

    const save = handleSubmit(async ({ postcodeText, ...values }) => {
        try {
            const result = await send<{ version: number; data: LocalDeliverySettings }>(
                `${PATH}/local_delivery`,
                'PUT',
                { version, data: { ...values, postcodes: toCodes(postcodeText) } },
            );
            setVersion(result.version);
            reset(toForm(result.data));
            showToast('Saved');
        } catch { /* shown in the banner */ }
    });

    return (
        <s-page heading="Local delivery">
            {error && <s-banner tone="critical" heading="Not saved">{error}</s-banner>}
            {formState.isSubmitted && !formState.isValid && (
                <s-banner tone="critical">Please fix the fields marked below.</s-banner>
            )}

            <s-section heading="Delivery method">
                <s-stack gap="base">
                    <Controller control={control} name="enabled" render={({ field }) => (
                        <s-switch label="Offer local delivery" checked={field.value} disabled={disabled}
                            onChange={(e) => field.onChange(checkedOf(e))} />
                    )} />
                    <Controller control={control} name="displayName" render={({ field }) => (
                        <s-text-field label="Name shown to customers" maxLength={60} value={field.value}
                            disabled={disabled} error={errors.displayName?.message}
                            onInput={(e) => field.onChange(valueOf(e))} onBlur={field.onBlur} />
                    )} />
                    <Controller control={control} name="datePicker" render={({ field }) => (
                        <s-checkbox label="Customers choose a date" checked={field.value} disabled={disabled}
                            onChange={(e) => {
                                field.onChange(checkedOf(e));
                                if (!checkedOf(e)) setValue('timePicker', false, { shouldDirty: true });
                            }} />
                    )} />
                    <Controller control={control} name="timePicker" render={({ field }) => (
                        <s-checkbox label="Customers choose a time slot" checked={field.value}
                            disabled={disabled || !datePicker}
                            onChange={(e) => field.onChange(checkedOf(e))} />
                    )} />
                </s-stack>
            </s-section>

            <s-section heading="Delivery area">
                <Controller control={control} name="postcodeText" render={({ field }) => (
                    <s-text-area label="ZIP or PIN codes you deliver to" rows={6} value={field.value}
                        disabled={disabled} error={errors.postcodeText?.message}
                        details={`One per line, or separated by commas. ${toCodes(codeText).length} added.`}
                        onInput={(e) => field.onChange(valueOf(e))} />
                )} />
                <s-text color="subdued">The message for other areas is in General settings.</s-text>
            </s-section>

            <s-section heading="Schedule">
                <Controller control={control} name="schedule" render={({ field }) => (
                    <ScheduleEditor value={field.value as Schedule} showSlots={timePicker} disabled={disabled}
                        errors={errors.schedule} onChange={field.onChange} />
                )} />
            </s-section>

            {isDirty && <s-text color="subdued">You have unsaved changes.</s-text>}
            <s-stack direction="inline">
                <s-button variant="primary" loading={isSaving} disabled={disabled} onClick={() => void save()}>
                    Save local delivery
                </s-button>
            </s-stack>
        </s-page>
    );
};

const LocalDelivery = () => {
    const { data, error, isLoading, reload } = useApiGet<DeliverySettings>(PATH);
    if (isLoading) return <LoadingScreen />;
    if (error || !data) {
        return (
            <s-page heading="Local delivery">
                <s-banner tone="critical" heading="Could not load settings">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={() => void reload()}>Try again</s-button>
                </s-banner>
            </s-page>
        );
    }
    return <Form initial={data} />;
};

export default LocalDelivery;