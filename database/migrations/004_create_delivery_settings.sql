-- ============================================================================
-- 004: Delivery settings (Phase 1). Run after 001_create_stores.sql.
--
--   delivery_settings : all settings of a shop (1 row per shop)
--   pickup_locations  : pickup places, each with its own schedule
--   order_schedules   : the customer's choice on each order
--
-- "App on or off" uses stores.storefront_enabled. Time zone uses stores.timezone.
-- Weekdays: 0 = Sunday, 1 = Monday ... 6 = Saturday.
-- Times are "HH:MM" (24 hour) in the shop's time zone. Dates are "YYYY-MM-DD".
-- MySQL only checks that JSON is valid. The BACKEND must check every value.
-- The examples below are comments. They insert no data.
-- ============================================================================


/* ---------------------------------------------------------------------------
JSON KEYS: delivery_settings.general

  methodOrder          order in which the methods are shown
  defaultMethod        preselected method, or null for none
  selectionRequired    customer must choose before checkout
  hideExpressButtons   hide Buy now / Shop Pay until a choice is made
  autoSelectFirst      preselect the first free date and time
  dateFormat           how dates are shown
  timeFormat           "12h" or "24h"
  weekStart            first day of the calendar week (0 to 6)
  accentColor          main color of the widget
  widgetPlacement      where the widget may show: cartPage, cartDrawer, productPage (at least one is true)
  texts.widgetTitle    title above the widget
  texts.dateLabel      label of the date field
  texts.timeLabel      label of the time field
  texts.helpText       small help message
  texts.requiredError  shown when nothing is chosen
  texts.outsideArea    shown when the ZIP or PIN code is not served

EXAMPLE general:
{
  "methodOrder": ["pickup", "local_delivery", "shipping"],
  "defaultMethod": "pickup",
  "selectionRequired": true,
  "hideExpressButtons": true,
  "autoSelectFirst": true,
  "dateFormat": "DD/MM/YYYY",
  "timeFormat": "12h",
  "weekStart": 1,
  "accentColor": "#008060",
  "widgetPlacement": { "cartPage": true, "cartDrawer": false, "productPage": false },
  "texts": {
    "widgetTitle": "How do you want your order?",
    "dateLabel": "Choose a date",
    "timeLabel": "Choose a time",
    "helpText": "Dates depend on the method you choose",
    "requiredError": "Please choose a date and time",
    "outsideArea": "Sorry, we do not deliver to this area"
  }
}
--------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
JSON KEYS: method switches (in pickup, local_delivery and shipping)

  enabled              the method is offered
  displayName          name shown to the customer
  datePicker           customer chooses a date
  timePicker           customer chooses a time (needs datePicker = true)
  timeMode             "slot" = a fixed range, can have an order limit (default)
                       "time" = an exact time, every timeStepMinutes, inside the open hours

JSON KEYS: schedule (local_delivery.schedule, shipping.schedule,
                     pickup_locations.schedule)

  minNoticeDays        earliest date is this many days from today
                       (for shipping: processing days before dispatch)
  cutoffTime           orders after this time count from the next day, or null
  bookingWindowDays    how many days ahead a customer can book
  weekdays             open days (for shipping: days the courier delivers)
  timeStepMinutes      time mode only: offer a time every this many minutes (5 to 240, default 30)
  timeSlots            weekday number -> list of [start, end] or [start, end, order limit].
                       Slot mode: the slots. Time mode: the open hours. Limit null or missing = no limit.
                       A slot that reached its limit is not offered (cancelled orders do not count)
  blockedDates         closed dates; one day has from = to
  blockedDates.reason  note for the merchant (optional)
  dailyOrderLimit      most orders for one day, all slots together. null or missing = no limit.
                       A day that reached the limit is not offered (cancelled orders do not count)
  dispatchDays         SHIPPING ONLY: days parcels go to the courier
  transitDays          SHIPPING ONLY: days the courier takes

JSON KEYS: local_delivery only

  postcodes            ZIP or PIN codes served (capital letters, no spaces)

EXAMPLE pickup (the schedule is in pickup_locations):
{
  "enabled": true,
  "displayName": "Store Pickup",
  "datePicker": true,
  "timePicker": true
}

EXAMPLE local_delivery:
{
  "enabled": true,
  "displayName": "Local Delivery",
  "datePicker": true,
  "timePicker": true,
  "schedule": {
    "minNoticeDays": 1,
    "cutoffTime": "16:00",
    "bookingWindowDays": 30,
    "weekdays": [1, 2, 3, 4, 5, 6],
    "timeSlots": {
      "1": [["10:00", "13:00"], ["15:00", "18:00"]],
      "2": [["10:00", "13:00"], ["15:00", "18:00"]],
      "3": [["10:00", "13:00"], ["15:00", "18:00"]],
      "4": [["10:00", "13:00"], ["15:00", "18:00"]],
      "5": [["10:00", "13:00"], ["15:00", "18:00"]],
      "6": [["10:00", "14:00"]]
    },
    "blockedDates": [{ "from": "2026-12-25", "to": "2026-12-25", "reason": "Christmas" }]
  },
  "postcodes": ["380001", "380015"]
}

EXAMPLE shipping:
{
  "enabled": true,
  "displayName": "Shipping",
  "datePicker": true,
  "timePicker": true,
  "schedule": {
    "minNoticeDays": 1,
    "cutoffTime": "14:00",
    "bookingWindowDays": 45,
    "dispatchDays": [1, 2, 3, 4, 5],
    "transitDays": 3,
    "weekdays": [1, 2, 3, 4, 5, 6],
    "timeSlots": {
      "1": [["09:00", "18:00"]],
      "2": [["09:00", "18:00"]],
      "3": [["09:00", "18:00"]],
      "4": [["09:00", "18:00"]],
      "5": [["09:00", "18:00"]],
      "6": [["09:00", "13:00"]]
    },
    "blockedDates": [{ "from": "2027-01-26", "to": "2027-01-26", "reason": "Holiday" }]
  }
}
--------------------------------------------------------------------------- */

-- 1. All settings of a shop: one JSON column per admin page
CREATE TABLE IF NOT EXISTS delivery_settings (
  store_id BIGINT UNSIGNED NOT NULL COMMENT 'Which shop',
  general JSON NOT NULL COMMENT 'Settings for all methods',
  pickup JSON NOT NULL COMMENT 'Pickup switches and name',
  local_delivery JSON NOT NULL COMMENT 'Switches, name, schedule, postcodes',
  shipping JSON NOT NULL COMMENT 'Switches, name, schedule',
  version INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Stops one save from replacing another',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (store_id),
  CONSTRAINT fk_settings_store FOREIGN KEY (store_id) REFERENCES stores (store_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE=utf8mb4_unicode_ci;


/* ---------------------------------------------------------------------------
EXAMPLE pickup_locations row:
  name         = 'Main Store'
  address      = '12 Example Road, Ahmedabad 380001'
  phone        = '+91 90000 00000'
  instructions = 'Please bring your order number'
  is_active    = 1,  sort_order = 0
  schedule     =
{
  "minNoticeDays": 0,
  "cutoffTime": "17:00",
  "bookingWindowDays": 14,
  "weekdays": [1, 2, 3, 4, 5, 6],
  "timeSlots": {
    "1": [["11:00", "14:00"], ["16:00", "19:00"]],
    "2": [["11:00", "14:00"], ["16:00", "19:00"]],
    "3": [["11:00", "14:00"], ["16:00", "19:00"]],
    "4": [["11:00", "14:00"], ["16:00", "19:00"]],
    "5": [["11:00", "14:00"], ["16:00", "19:00"]],
    "6": [["11:00", "15:00"]]
  },
  "blockedDates": [{ "from": "2026-12-25", "to": "2026-12-25", "reason": "Christmas" }]
}
--------------------------------------------------------------------------- */

-- 2. Pickup locations
CREATE TABLE IF NOT EXISTS pickup_locations (
  location_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  store_id BIGINT UNSIGNED NOT NULL COMMENT 'Which shop',
  name VARCHAR(120) NOT NULL COMMENT 'Shown to the customer',
  address VARCHAR(500) NOT NULL COMMENT 'Where to collect',
  phone VARCHAR(30) NULL COMMENT 'Location contact number',
  instructions VARCHAR(500) NULL COMMENT 'Pickup instructions',
  is_active BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'Turn one location on or off',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Order in the list',
  schedule JSON NOT NULL COMMENT 'Days, slots, notice, cut-off, blocked dates',
  PRIMARY KEY (location_id),
  KEY idx_locations_store (store_id),
  CONSTRAINT fk_locations_store FOREIGN KEY (store_id) REFERENCES stores (store_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE=utf8mb4_unicode_ci;


/* ---------------------------------------------------------------------------
EXAMPLE order_schedules rows:
  method          order  chosen_date  slot            location
  pickup          #1001  2026-12-16   16:00 - 19:00   1, 'Main Store'
  local_delivery  #1002  2026-12-17   10:00 - 13:00   NULL
  shipping        #1003  2026-12-21   09:00 - 18:00   NULL
--------------------------------------------------------------------------- */

-- 3. The customer's choice on each order. No customer name, email or address.
CREATE TABLE IF NOT EXISTS order_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  store_id BIGINT UNSIGNED NOT NULL COMMENT 'Which shop',
  shopify_order_id BIGINT UNSIGNED NOT NULL COMMENT 'Order id from Shopify',
  order_name VARCHAR(50) NULL COMMENT 'For example #1001',
  method ENUM('pickup', 'local_delivery', 'shipping') NOT NULL COMMENT 'Chosen method',
  chosen_date DATE NULL COMMENT 'Chosen date; NULL if date picker is off',
  slot_start TIME NULL COMMENT 'NULL if time picker is off',
  slot_end TIME NULL COMMENT 'NULL if time picker is off',
  location_id BIGINT UNSIGNED NULL COMMENT 'Pickup only',
  location_name VARCHAR(120) NULL COMMENT 'Copy, so old orders stay readable',
  order_updated_at DATETIME NOT NULL COMMENT 'Ignore webhooks older than this',
  cancelled_at DATETIME NULL COMMENT 'Set when the order is cancelled',
  PRIMARY KEY (id),
  UNIQUE KEY uq_order (store_id, shopify_order_id),
  KEY idx_order_date (store_id, chosen_date),
  CONSTRAINT fk_orders_store FOREIGN KEY (store_id) REFERENCES stores (store_id) ON DELETE CASCADE,
  CONSTRAINT fk_orders_location FOREIGN KEY (location_id) REFERENCES pickup_locations (location_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE=utf8mb4_unicode_ci;