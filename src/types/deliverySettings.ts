export type DeliveryMethod = 'pickup' | 'local_delivery' | 'shipping';

export interface GeneralSettings {
    methodOrder: DeliveryMethod[];
    defaultMethod: DeliveryMethod | null;
    selectionRequired: boolean;
    hideExpressButtons: boolean;
    autoSelectFirst: boolean;
    dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
    timeFormat: '12h' | '24h';
    weekStart: number;
    accentColor: string;
    widgetPlacement: { cartPage: boolean; cartDrawer: boolean; productPage: boolean };
    texts: {
        widgetTitle: string;
        dateLabel: string;
        timeLabel: string;
        helpText: string;
        requiredError: string;
        outsideArea: string;
    };
}

export interface DeliverySettings {
    appEnabled: boolean;
    timezone: string | null;
    version: number;
    general: GeneralSettings;
    pickup: MethodSwitches;
    local_delivery: LocalDeliverySettings;
    shipping: ShippingSettings;
    locations: PickupLocation[];
}

export interface MethodSwitches {
    enabled: boolean;
    displayName: string;
    datePicker: boolean;
    timePicker: boolean;
}

export interface Schedule {
    minNoticeDays: number;
    cutoffTime: string | null;
    bookingWindowDays: number;
    weekdays: number[];
    timeSlots: Record<string, [string, string][]>;
    blockedDates: { from: string; to: string; reason?: string }[];
}

export interface PickupLocationInput {
    name: string;
    address: string;
    phone: string | null;
    instructions: string | null;
    isActive: boolean;
    sortOrder: number;
    schedule: Schedule;
}

export type PickupLocation = PickupLocationInput & { id: number };

export type LocalDeliverySettings = MethodSwitches & {
    schedule: Schedule;
    postcodes: string[];
};

export type ShippingSchedule = Schedule & {
    dispatchDays: number[];
    transitDays: number;
};

export type ShippingSettings = MethodSwitches & { schedule: ShippingSchedule };