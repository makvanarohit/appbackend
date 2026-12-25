import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { generalSchema } from '@/schemas/delivery';
import SaveBar from '@/components/SaveBar';
import LoadingScreen from '@/components/LoadingScreen';
import { useApiGet } from '@/hooks/useApiGet';
import { useApiSend } from '@/hooks/useApiSend';
import useCanEdit from '@/hooks/useCanEdit';
import useSaveBar from '@/hooks/useSaveBar';
import { messageIn } from '@/components/delivery/fields';
import WidgetPreview from '@/components/delivery/WidgetPreview';
import type { DeliveryMethod, DeliverySettings, GeneralSettings as General } from '@/types/deliverySettings';

const PATH = '/api/delivery-settings';
const SAVE_BAR = 'general-settings-save-bar';
const METHODS: Record<DeliveryMethod, string> = {
    pickup: 'Store pickup',
    local_delivery: 'Local delivery',
    shipping: 'Shipping',
};
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CHECKS = [
    ['selectionRequired', 'Require a choice before checkout', 'Customers must pick before they can check out.'],
    ['hideExpressButtons', 'Hide express checkout buttons', 'Stops Buy now and Shop Pay from skipping the picker.'],
    ['autoSelectFirst', 'Select the first free date and time', 'Saves customers some clicks.'],
] as const;
const PLACES = [
    ['cartPage', 'Cart page', 'Works first. Add the widget block to your cart page in the theme editor.'],
] as const;
const TEXTS = [
    ['widgetTitle', 'Widget title', 120],
    ['dateLabel', 'Date field label', 60],
    ['timeLabel', 'Time field label', 60],
    ['helpText', 'Help text', 200],
    ['requiredError', 'Message when nothing is chosen', 200],
    ['outsideArea', 'Message for areas you do not deliver to', 200],
    ['zipLabel', 'ZIP or PIN code field label', 60],
    ['pickupLocationLabel', 'Pickup location field label', 60],
    ['chooseLocation', 'Pickup location placeholder', 60],
    ['noDates', 'Message when no date is available', 200],
    ['loadError', 'Message when dates cannot be loaded', 200],
    ['loading', 'Loading text', 60],
] as const;

type FieldEvent = { currentTarget: unknown };
const valueOf = (e: FieldEvent) => (e.currentTarget as { value: string }).value;
const checkedOf = (e: FieldEvent) => (e.currentTarget as { checked: boolean }).checked;

const Form = ({ initial, reload }: { initial: DeliverySettings; reload: () => void }) => {
    const canEdit = useCanEdit();
    const { send, isSaving, error } = useApiSend();
    const { control, setValue, reset, trigger, getValues, formState } = useForm<General>({
        resolver: zodResolver(generalSchema),
        defaultValues: initial.general,
    });
    const { errors, isSubmitted } = formState;
    const form = useWatch({ control }) as General;
    const version = useRef(initial.version);
    const [appEnabled, setAppEnabled] = useState(initial.appEnabled);

    const set = <K extends keyof General>(key: K, value: General[K]) =>
        setValue(key, value as never, { shouldDirty: true, shouldValidate: isSubmitted });

    const { containerRef, save, discard } = useSaveBar<HTMLDivElement>({
        id: SAVE_BAR,
        onSave: async () => {
            // Throwing keeps the save bar open.
            if (!(await trigger())) throw new Error('Please fix the marked fields');
            const result = await send<{ version: number; data: General }>(`${PATH}/general`, 'PUT', {
                version: version.current,
                data: getValues(),
            });
            version.current = result.version;
            reset(result.data);
        },
        onDiscard: () => reset(),
    });

    // Choosing a method for a position swaps the two, so each method stays in the list once.
    const move = (position: number, method: DeliveryMethod) => {
        const order = [...form.methodOrder];
        order[order.indexOf(method)] = order[position];
        order[position] = method;
        set('methodOrder', order);
    };

    const toggleApp = async (enabled: boolean) => {
        setAppEnabled(enabled);
        try {
            await send(`${PATH}/app`, 'PUT', { enabled });
        } catch {
            setAppEnabled(!enabled); // the error banner shows the reason
        }
    };

    return (
        <s-page heading="Settings">
            <SaveBar id={SAVE_BAR} onSave={() => void save()} onDiscard={() => void discard()} />

            {error && (
                <s-banner tone="critical" heading="Not saved">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={reload}>Reload settings</s-button>
                </s-banner>
            )}
            {!canEdit && <s-banner tone="info">You can view these settings, but not change them.</s-banner>}

            <s-section heading="App status">
                <s-switch
                    label="Show the delivery widget in your store"
                    details="Saved as soon as you change it."
                    checked={appEnabled}
                    disabled={!canEdit || isSaving}
                    onChange={(e) => void toggleApp(checkedOf(e))}
                />
            </s-section>

            <s-section slot="aside" heading="Preview">
                <WidgetPreview
                    general={form}
                    pickup={initial.pickup}
                    localDelivery={initial.local_delivery}
                    shipping={initial.shipping}
                />
            </s-section>

            <div ref={containerRef}>
                <s-stack gap="base">
                    <s-section heading="Delivery methods">
                        <s-stack gap="base">
                            {form.methodOrder.map((current, position) => (
                                <s-select
                                    key={position}
                                    label={['Shown first', 'Shown second', 'Shown third'][position]}
                                    value={current}
                                    disabled={!canEdit}
                                    onChange={(e) => move(position, valueOf(e) as DeliveryMethod)}
                                >
                                    {Object.entries(METHODS).map(([value, label]) => (
                                        <s-option key={value} value={value}>{label}</s-option>
                                    ))}
                                </s-select>
                            ))}
                            <s-select
                                label="Selected by default"
                                value={form.defaultMethod ?? ''}
                                disabled={!canEdit}
                                onChange={(e) => set('defaultMethod', (valueOf(e) || null) as DeliveryMethod | null)}
                            >
                                <s-option value="">None, the customer chooses</s-option>
                                {Object.entries(METHODS).map(([value, label]) => (
                                    <s-option key={value} value={value}>{label}</s-option>
                                ))}
                            </s-select>
                        </s-stack>
                    </s-section>

                    <s-section heading="Where to show the widget">
                        <s-stack gap="base">
                            {PLACES.map(([key, label, details]) => (
                                <s-checkbox
                                    key={key}
                                    label={label}
                                    details={details}
                                    checked={form.widgetPlacement[key]}
                                    disabled={!canEdit}
                                    onChange={(e) => set('widgetPlacement', { ...form.widgetPlacement, [key]: checkedOf(e) })}
                                />
                            ))}
                            {messageIn(errors.widgetPlacement) && (
                                <s-text tone="critical">{messageIn(errors.widgetPlacement)}</s-text>
                            )}
                            <s-text color="subdued">
                                More places (cart drawer, product page) are planned. You also add the widget to your theme in the theme editor. This setting can switch it
                                off on a page type without editing the theme.
                            </s-text>
                        </s-stack>
                    </s-section>

                    <s-section heading="Checkout rules">
                        <s-stack gap="base">
                            {CHECKS.map(([key, label, details]) => (
                                <s-checkbox
                                    key={key}
                                    label={label}
                                    details={details}
                                    checked={form[key]}
                                    disabled={!canEdit}
                                    onChange={(e) => set(key, checkedOf(e))}
                                />
                            ))}
                        </s-stack>
                    </s-section>

                    <s-section heading="Date and time format">
                        <s-stack gap="base">
                            <s-select label="Date format" value={form.dateFormat} disabled={!canEdit}
                                onChange={(e) => set('dateFormat', valueOf(e) as General['dateFormat'])}>
                                <s-option value="DD/MM/YYYY">DD/MM/YYYY</s-option>
                                <s-option value="MM/DD/YYYY">MM/DD/YYYY</s-option>
                                <s-option value="YYYY-MM-DD">YYYY-MM-DD</s-option>
                            </s-select>
                            <s-select label="Time format" value={form.timeFormat} disabled={!canEdit}
                                onChange={(e) => set('timeFormat', valueOf(e) as General['timeFormat'])}>
                                <s-option value="12h">12 hour</s-option>
                                <s-option value="24h">24 hour</s-option>
                            </s-select>
                            <s-select label="Week starts on" value={String(form.weekStart)} disabled={!canEdit}
                                onChange={(e) => set('weekStart', Number(valueOf(e)))}>
                                {DAYS.map((day, i) => (
                                    <s-option key={day} value={String(i)}>{day}</s-option>
                                ))}
                            </s-select>
                            <s-text color="subdued">
                                Time zone: {initial.timezone ?? 'Not loaded yet'} (from your Shopify settings)
                            </s-text>
                        </s-stack>
                    </s-section>

                    <s-section heading="Text and color">
                        <s-stack gap="base">
                            {TEXTS.map(([key, label, max]) => (
                                <s-text-field
                                    key={key}
                                    label={label}
                                    maxLength={max}
                                    value={form.texts[key]}
                                    error={errors.texts?.[key]?.message}
                                    disabled={!canEdit}
                                    onInput={(e) => set('texts', { ...form.texts, [key]: valueOf(e) })}
                                />
                            ))}
                            <s-color-field
                                label="Accent color"
                                value={form.accentColor}
                                error={errors.accentColor?.message}
                                disabled={!canEdit}
                                onChange={(e) => set('accentColor', valueOf(e))}
                            />
                        </s-stack>
                    </s-section>
                </s-stack>
            </div>
        </s-page>
    );
};

const GeneralSettings = () => {
    const { data, error, isLoading, reload } = useApiGet<DeliverySettings>(PATH);
    if (isLoading) return <LoadingScreen />;
    if (error || !data) {
        return (
            <s-page heading="Settings">
                <s-banner tone="critical" heading="Could not load settings">
                    <s-paragraph>{error}</s-paragraph>
                    <s-button onClick={() => void reload()}>Try again</s-button>
                </s-banner>
            </s-page>
        );
    }
    return <Form initial={data} reload={() => void reload()} />;
};

export default GeneralSettings;