import { valueOf } from './fields';

interface Props {
    value: 'slot' | 'time';
    disabled: boolean;
    onChange: (next: 'slot' | 'time') => void;
}

// How customers choose the time: a slot (fixed range, can have an order limit) or an exact time.
const TimeModeSelect = ({ value, disabled, onChange }: Props) => (
    <s-select
        label="How customers choose the time"
        value={value}
        disabled={disabled}
        details={
            value === 'slot'
                ? 'Fixed time slots, for example 10:00 - 13:00. Each slot can have an order limit.'
                : 'An exact time, for example 10:30, inside your open hours.'
        }
        onChange={(e) => onChange(valueOf(e) === 'time' ? 'time' : 'slot')}
    >
        <s-option value="slot">Time slot</s-option>
        <s-option value="time">Exact time</s-option>
    </s-select>
);

export default TimeModeSelect;