// A live picture of the cart widget, drawn from the form values (title, texts, color, formats, method order).
import './widget-preview.css';
import type { CSSProperties } from 'react';
import type { GeneralSettings, LocalDeliverySettings, MethodSwitches, ShippingSettings } from '@/types/deliverySettings';

interface Props {
    general: GeneralSettings;
    pickup: MethodSwitches;
    localDelivery: LocalDeliverySettings;
    shipping: ShippingSettings;
}

// Friday 18 December 2026, written the way the merchant chose.
const sampleDate = (format: GeneralSettings['dateFormat']) =>
    `Fri ${format.replace('DD', '18').replace('MM', '12').replace('YYYY', '2026')}`;

const sampleTime = (format: GeneralSettings['timeFormat'], mode: 'slot' | 'time') => {
    if (mode === 'time') return format === '12h' ? '10:30 AM' : '10:30';
    return format === '12h' ? '10:00 AM - 1:00 PM' : '10:00 - 13:00';
};

const WidgetPreview = ({ general, pickup, localDelivery, shipping }: Props) => {
    const all = { pickup, local_delivery: localDelivery, shipping };
    const methods = general.methodOrder.map((code) => ({ code, ...all[code] })).filter((m) => m.enabled);
    const selected = methods.find((m) => m.code === general.defaultMethod) ?? methods[0];
    const { texts } = general;

    if (methods.length === 0) {
        return <s-text color="subdued">No delivery method is on yet, so customers see no widget. Turn one on under Delivery methods.</s-text>;
    }

    return (
        <s-stack gap="small-200">
            <div className="dd-preview" style={{ '--dd-accent': general.accentColor } as CSSProperties} aria-hidden="true">
                <h3 className="dd-preview__title">{texts.widgetTitle}</h3>
                {texts.helpText && <p className="dd-preview__help">{texts.helpText}</p>}
                {methods.map((m) => (
                    <label key={m.code} className="dd-preview__method">
                        <input type="radio" readOnly checked={m.code === selected.code} tabIndex={-1} />
                        <span>{m.displayName}</span>
                    </label>
                ))}
                {selected.code === 'local_delivery' && (
                    <label className="dd-preview__label">
                        {texts.zipLabel}
                        <input type="text" readOnly tabIndex={-1} value="380001" />
                    </label>
                )}
                {selected.datePicker && (
                    <label className="dd-preview__label">
                        {texts.dateLabel}
                        <select tabIndex={-1} disabled value="d">
                            <option value="d">{sampleDate(general.dateFormat)}</option>
                        </select>
                    </label>
                )}
                {selected.datePicker && selected.timePicker && (
                    <label className="dd-preview__label">
                        {texts.timeLabel}
                        <select tabIndex={-1} disabled value="t">
                            <option value="t">{sampleTime(general.timeFormat, selected.timeMode)}</option>
                        </select>
                    </label>
                )}
                <button type="button" className="dd-preview__button" tabIndex={-1} disabled>
                    Check out
                </button>
            </div>
            <s-text color="subdued">
                {general.selectionRequired ? `If nothing is chosen, checkout shows: "${texts.requiredError}"` : 'Choosing is optional.'}
            </s-text>
            {localDelivery.enabled && (
                <s-text color="subdued">{`For a ZIP or PIN code you do not serve: "${texts.outsideArea}"`}</s-text>
            )}
            <s-text color="subdued">Your theme changes fonts and spacing a little. Dates and times are examples.</s-text>
        </s-stack>
    );
};

export default WidgetPreview;