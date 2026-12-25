import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { pickupLocationSchema, pickupMethodSchema } from '@/schemas/delivery';
import BackLink from '@/components/delivery/BackLink';
import LoadingScreen from '@/components/LoadingScreen';
import SaveBar from '@/components/SaveBar';
import useSaveBar from '@/hooks/useSaveBar';
import ScheduleEditor from '@/components/delivery/ScheduleEditor';
import { checkedOf, valueOf } from '@/components/delivery/fields';
import TimeModeSelect from '@/components/delivery/TimeModeSelect';
import { useApiGet } from '@/hooks/useApiGet';
import { useApiSend } from '@/hooks/useApiSend';
import useCanEdit from '@/hooks/useCanEdit';
import { showToast } from '@/lib/shopifyBridge';
import type { DeliverySettings, MethodSwitches, PickupLocation, PickupLocationInput } from '@/types/deliverySettings';

const PATH = '/api/delivery-settings';
const NEW_LOCATION: PickupLocationInput = {
    name: '',
    address: '',
    phone: null,
    instructions: null,
    isActive: true,
    sortOrder: 0,
    schedule: {
        minNoticeDays: 0,
        cutoffTime: null,
        bookingWindowDays: 14,
        dailyOrderLimit: null,
        timeStepMinutes: 30,
        weekdays: [1, 2, 3, 4, 5, 6],
        timeSlots: {},
        blockedDates: [],
    },
};

const Form = ({ initial }: { initial: DeliverySettings }) => {
    const canEdit = useCanEdit();
    const { send, isSaving, error } = useApiSend();
    const methodForm = useForm<MethodSwitches>({
        resolver: zodResolver(pickupMethodSchema),
        defaultValues: initial.pickup,
    });
    const locationForm = useForm<PickupLocationInput>({
        resolver: zodResolver(pickupLocationSchema),
        defaultValues: NEW_LOCATION,
    });
    const method = useWatch({ control: methodForm.control }) as MethodSwitches;
    const draft = useWatch({ control: locationForm.control }) as PickupLocationInput;
    const errors = locationForm.formState.errors;
    // undefined = closed, null = a new location
    const [editingId, setEditingId] = useState<number | null | undefined>(undefined);
    const setMethod = (next: MethodSwitches) => {
        for (const [key, value] of Object.entries(next)) {
            methodForm.setValue(key as keyof MethodSwitches, value as never, { shouldDirty: true });
        }
    };
    const [version, setVersion] = useState(initial.version);
    const [locations, setLocations] = useState(initial.locations);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const disabled = !canEdit || isSaving;

    const open = (location: PickupLocation | null) => {
        if (location) {
            const { id, ...values } = location;
            locationForm.reset(values);
            setEditingId(id);
        } else {
            locationForm.reset(NEW_LOCATION);
            setEditingId(null);
        }
        setConfirmDelete(false);
    };
    const close = () => setEditingId(undefined);

    // Both forms are saved from the save bar. A function throws when nothing was saved, so the bar stays open.
    const saveMethod = async () => {
        let saved = false;
        await methodForm.handleSubmit(async (data) => {
            const result = await send<{ version: number }>(`${PATH}/pickup`, 'PUT', { version, data });
            setVersion(result.version);
            methodForm.reset(data);
            saved = true;
        })();
        if (!saved) throw new Error('Not saved');
    };

    const saveLocation = async () => {
        let saved = false;
        await locationForm.handleSubmit(async (input) => {
            const id = editingId ?? null;
            const result = await send<PickupLocation>(
                id === null ? `${PATH}/pickup-locations` : `${PATH}/pickup-locations/${id}`,
                id === null ? 'POST' : 'PUT',
                input,
            );
            setLocations((list) => (id === null ? [...list, result] : list.map((l) => (l.id === id ? result : l))));
            close();
            saved = true;
        })();
        if (!saved) throw new Error('Not saved');
    };

    const methodDirty = methodForm.formState.isDirty;
    const locationDirty = editingId !== undefined && locationForm.formState.isDirty;
    const bar = useSaveBar({
        id: 'pickup-save-bar',
        dirty: methodDirty || locationDirty,
        onSave: async () => {
            if (methodDirty) await saveMethod();
            if (locationDirty) await saveLocation();
            showToast('Saved');
        },
        onDiscard: () => {
            methodForm.reset();
            close();
        },
    });

    const deleteLocation = async (id: number) => {
        try {
            await send(`${PATH}/pickup-locations/${id}`, 'DELETE');
            setLocations((list) => list.filter((l) => l.id !== id));
            close();
            showToast('Location deleted');
        } catch { /* shown in the banner */ }
    };

    const missingSlots = method.timePicker && locations.some(
        (l) => l.isActive && l.schedule.weekdays.some((d) => !l.schedule.timeSlots[String(d)]?.length),
    );
    const change = (part: Partial<PickupLocationInput>) => {
        for (const [key, value] of Object.entries(part)) {
            locationForm.setValue(key as keyof PickupLocationInput, value as never, {
                shouldDirty: true,
                shouldValidate: locationForm.formState.isSubmitted,
            });
        }
    };

    return (
        <s-page heading="Store pickup">
            <SaveBar id="pickup-save-bar" onSave={() => void bar.save().catch(() => undefined)} onDiscard={() => void bar.discard()} />
            <BackLink />
            {error && <s-banner tone="critical" heading="Not saved">{error}</s-banner>}
            {method.enabled && !locations.some((l) => l.isActive) && (
                <s-banner tone="warning">Pickup is on, but there is no active location.</s-banner>
            )}
            {missingSlots && (
                <s-banner tone="warning">The time picker is on, but some open days have no time slot.</s-banner>
            )}

            <s-section heading="Pickup method">
                <s-stack gap="base">
                    <s-switch label="Offer store pickup" checked={method.enabled} disabled={disabled}
                        onChange={(e) => setMethod({ ...method, enabled: checkedOf(e) })} />
                    <s-text-field label="Name shown to customers" maxLength={60} value={method.displayName} disabled={disabled}
                        error={methodForm.formState.errors.displayName?.message}
                        onInput={(e) => setMethod({ ...method, displayName: valueOf(e) })} />
                    <s-checkbox label="Customers choose a date" checked={method.datePicker} disabled={disabled}
                        onChange={(e) => setMethod({
                            ...method, datePicker: checkedOf(e), timePicker: checkedOf(e) && method.timePicker,
                        })} />
                    <s-checkbox label="Customers choose a time" checked={method.timePicker}
                        disabled={disabled || !method.datePicker}
                        onChange={(e) => setMethod({ ...method, timePicker: checkedOf(e) })} />
                    {method.timePicker && (
                        <TimeModeSelect value={method.timeMode} disabled={disabled}
                            onChange={(timeMode) => setMethod({ ...method, timeMode })} />
                    )}
                </s-stack>
            </s-section>

            <s-section heading="Pickup locations">
                <s-stack gap="base">
                    {locations.length === 0 && <s-text color="subdued">No locations yet.</s-text>}
                    {locations.map((location) => (
                        <s-stack key={location.id} direction="inline" justifyContent="space-between" alignItems="center">
                            <s-stack gap="small-500">
                                <s-text type="strong">{location.name}</s-text>
                                <s-text color="subdued">
                                    {location.address}{location.isActive ? '' : ' (off)'}
                                </s-text>
                            </s-stack>
                            <s-button icon="edit" disabled={isSaving} onClick={() => open(location)}>
                                {canEdit ? 'Edit' : 'View'}
                            </s-button>
                        </s-stack>
                    ))}
                    <s-stack direction="inline">
                        <s-button icon="plus" disabled={disabled} onClick={() => open(null)}>
                            Add location
                        </s-button>
                    </s-stack>
                </s-stack>
            </s-section>

            {editingId !== undefined && (
                // The key gives every location fresh fields.
                <s-section key={editingId ?? 'new'} heading={editingId === null ? 'New location' : 'Edit location'}>
                    <s-stack gap="base">
                        <s-text-field label="Location name" maxLength={120} value={draft.name} error={errors.name?.message} disabled={disabled}
                            onInput={(e) => change({ name: valueOf(e) })} />
                        <s-text-field label="Address" maxLength={500} value={draft.address} error={errors.address?.message} disabled={disabled}
                            onInput={(e) => change({ address: valueOf(e) })} />
                        <s-text-field label="Phone" maxLength={30} value={draft.phone ?? ''} error={errors.phone?.message} disabled={disabled}
                            onInput={(e) => change({ phone: valueOf(e) || null })} />
                        <s-text-area label="Pickup instructions" maxLength={500} value={draft.instructions ?? ''} error={errors.instructions?.message}
                            disabled={disabled} onInput={(e) => change({ instructions: valueOf(e) || null })} />
                        <s-checkbox label="Location is active" checked={draft.isActive} disabled={disabled}
                            onChange={(e) => change({ isActive: checkedOf(e) })} />
                        <ScheduleEditor errors={errors.schedule} value={draft.schedule} showSlots={method.timePicker} timeMode={method.timeMode} disabled={disabled}
                            onChange={(schedule) => change({ schedule })} />
                        <s-stack direction="inline" gap="small-200">
                            <s-button onClick={close}>Close</s-button>
                            {editingId !== null && (
                                <s-button tone="critical" disabled={disabled}
                                    onClick={() => (confirmDelete ? void deleteLocation(editingId) : setConfirmDelete(true))}>
                                    {confirmDelete ? 'Click again to delete' : 'Delete'}
                                </s-button>
                            )}
                        </s-stack>
                    </s-stack>
                </s-section>
            )}
        </s-page>
    );
};

const StorePickup = () => {
    const { data, error, isLoading, reload } = useApiGet<DeliverySettings>(PATH);
    if (isLoading) return <LoadingScreen />;
    if (error || !data) {
        return (
            <s-page heading="Store pickup">
                <BackLink />
                <s-banner tone="critical" heading="Could not load settings">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={() => void reload()}>Try again</s-button>
                </s-banner>
            </s-page>
        );
    }
    return <Form initial={data} />;
};

export default StorePickup;