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
        pickupLocationLabel: string;
        chooseLocation: string;
        zipLabel: string;
        loading: string;
        noDates: string;
        loadError: string;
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

// [from, to] or [from, to, order limit]
export type Slot = [string, string] | [string, string, number | null];

export interface MethodSwitches {
    enabled: boolean;
    displayName: string;
    datePicker: boolean;
    timePicker: boolean;
    // slot = fixed ranges, with an optional order limit. time = an exact time, every few minutes.
    timeMode: 'slot' | 'time';
}

export interface Schedule {
    minNoticeDays: number;
    cutoffTime: string | null;
    bookingWindowDays: number;
    dailyOrderLimit: number | null; // most orders for one day; null = no limit
    weekdays: number[];
    timeStepMinutes: number;
    timeSlots: Record<string, Slot[]>;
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

export interface OrderScheduleItem {
    orderId: string;
    orderName: string | null;
    method: DeliveryMethod;
    date: string | null; // YYYY-MM-DD
    slotStart: string | null; // HH:MM
    slotEnd: string | null;
    locationName: string | null;
    cancelled: boolean;
}

export interface OrderScheduleList {
    items: OrderScheduleItem[];
    total: number;
    page: number;
    pageSize: number;
    shopDomain: string;
}