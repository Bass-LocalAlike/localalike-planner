import { PARTNERS_ORIGIN } from "../website/hosts";

// The machine-readable description of the partner API, served at /api/v1/openapi.json. Keep in step with http.ts.

const ref = (name: string) => ({ $ref: "#/components/schemas/" + name });
const list = (items: unknown) => ({ type: "array", items });
const text = (description?: string, more: Record<string, unknown> = {}) => ({ type: "string", ...(description ? { description } : {}), ...more });
const orNull = (schema: Record<string, unknown>) => ({ ...schema, type: [schema.type, "null"] });
const integer = (description?: string) => ({ type: "integer", ...(description ? { description } : {}) });
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, ...(required.length ? { required } : {}) });
const answer = (description: string, schema: unknown) => ({ description, content: { "application/json": { schema } } });
const errors = { "400": answer("The request cannot be done. Read `error` and `errorMessage`.", ref("Error")), "401": answer("No token was sent.", ref("Error")), "403": answer("The token is wrong, expired, revoked, or may not do this.", ref("Error")), "429": answer("Too many requests. Wait for the seconds in Retry-After.", ref("Error")) };
const capabilities = { name: "Octo-Capabilities", in: "header", description: "Send `octo/pricing` to get prices.", schema: text(undefined, { example: "octo/pricing" }) };
const operation = (operationId: string, summary: string, schema: unknown, options: { body?: unknown; optionalBody?: boolean; parameters?: unknown[] } = {}) => ({
  operationId, summary, parameters: [capabilities, ...(options.parameters || [])],
  ...(options.body ? { requestBody: { required: !options.optionalBody, content: { "application/json": { schema: options.body } } } } : {}),
  responses: { "200": answer("Done", schema), ...errors },
});
const uuid = { name: "uuid", in: "path", required: true, schema: text(undefined, { format: "uuid" }) };
const query = (name: string, description: string) => ({ name, in: "query", description, schema: text() });
const contact = object({ fullName: text(), firstName: text(), lastName: text(), emailAddress: text(undefined, { format: "email" }), phoneNumber: text(), locales: list(text()), postalCode: text(), country: text("Two letters, such as TH"), notes: text() });
const unitItems = list(object({ unitId: text(), uuid: text("Your own id for this unit. Optional.", { format: "uuid" }) }, ["unitId"]));

export const openApi = () => ({
  openapi: "3.1.0",
  info: { title: "Local Alike Partner API", version: "1.0.0", description: "Check availability and book Local Alike trips. Follows the OCTO standard with the `octo/pricing` capability. Amounts are whole numbers in satang (THB × 100)." },
  servers: [{ url: PARTNERS_ORIGIN + "/api/v1" }],
  security: [{ token: [] }],
  paths: {
    "/supplier": { get: operation("getSupplier", "Local Alike's details", ref("Supplier")) },
    "/products": { get: operation("listProducts", "Trips you can sell", list(ref("Product"))) },
    "/products/{id}": { get: operation("getProduct", "One trip", ref("Product"), { parameters: [{ name: "id", in: "path", required: true, schema: text() }] }) },
    "/availability/calendar": { post: operation("getCalendar", "Which days are open (up to 366 days)", list(ref("CalendarDay")), { body: ref("AvailabilityRequest") }) },
    "/availability": { post: operation("getAvailability", "Days with seats and prices (up to 92 days)", list(ref("Availability")), { body: ref("AvailabilityRequest") }) },
    "/bookings": {
      get: operation("listBookings", "Find your bookings (up to 100, newest first)", list(ref("Booking")), { parameters: [query("resellerReference", "Your reference"), query("supplierReference", "Our booking number"), query("localDate", "Travel day"), query("localDateStart", "First travel day; send with localDateEnd"), query("localDateEnd", "Last travel day"), query("productId", "Narrow to one trip"), query("optionId", "Narrow to one option")] }),
      post: operation("reserve", "Hold seats. The same uuid again returns the same booking.", ref("Booking"), { body: object({ uuid: text("Make one for each booking and send it again if you retry.", { format: "uuid" }), productId: text(), optionId: text(), availabilityId: text("From an availability answer"), unitItems, expirationMinutes: integer("Default 10. Up to 30 with a contract."), notes: text(), currency: text(undefined, { enum: ["THB"] }) }, ["productId", "optionId", "availabilityId", "unitItems"]) }),
    },
    "/bookings/{uuid}": {
      get: operation("getBooking", "One booking", ref("Booking"), { parameters: [uuid] }),
      patch: operation("updateBooking", "Change the contact, notes or your reference", ref("Booking"), { parameters: [uuid], body: object({ contact, notes: text(), resellerReference: text() }) }),
    },
    "/bookings/{uuid}/confirm": { post: operation("confirmBooking", "Confirm. With a contract: CONFIRMED. Otherwise: PENDING with localalike.paymentUrl for the traveller.", ref("Booking"), { parameters: [uuid], body: object({ contact, resellerReference: text("Your own booking number") }, ["contact"]) }) },
    "/bookings/{uuid}/extend": { post: operation("extendBooking", "Ask for more time. Read utcExpiresAt for the time you got.", ref("Booking"), { parameters: [uuid], optionalBody: true, body: object({ expirationMinutes: integer() }) }) },
    "/bookings/{uuid}/cancel": { post: operation("cancelBooking", "Cancel, or send a request to our team when it can no longer be cancelled here", ref("Booking"), { parameters: [uuid], optionalBody: true, body: object({ reason: text() }) }) },
  },
  components: {
    securitySchemes: { token: { type: "http", scheme: "bearer", description: "la_test_… or la_live_…" } },
    schemas: {
      Error: object({ error: text(undefined, { enum: ["INVALID_PRODUCT_ID", "INVALID_OPTION_ID", "INVALID_UNIT_ID", "INVALID_AVAILABILITY_ID", "INVALID_BOOKING_UUID", "BAD_REQUEST", "UNPROCESSABLE_ENTITY", "UNAUTHORIZED", "FORBIDDEN", "TOO_MANY_REQUESTS", "INTERNAL_SERVER_ERROR"] }), errorMessage: text() }, ["error", "errorMessage"]),
      Supplier: object({ id: text(), name: text(), endpoint: text(), contact: object({ website: orNull(text()), email: orNull(text()), telephone: orNull(text()), address: orNull(text()) }) }),
      Pricing: object({ original: integer("Before any group saving"), retail: integer("What the traveller pays"), net: orNull(integer("What you owe Local Alike. Null when the traveller pays through us.")), currency: text(undefined, { enum: ["THB"] }), currencyPrecision: integer("2: divide by 100"), includedTaxes: list(object({})) }),
      UnitPricing: { allOf: [ref("Pricing"), object({ unitId: text() })] },
      Unit: object({ id: text(), internalName: text(), reference: text(), type: text(undefined, { enum: ["ADULT", "YOUTH", "CHILD", "INFANT", "FAMILY", "SENIOR", "STUDENT", "MILITARY", "OTHER"] }), requiredContactFields: list(text()), restrictions: object({}), pricingFrom: list(ref("Pricing")) }),
      Option: object({ id: text(), default: { type: "boolean" }, internalName: text(), reference: text(), availabilityLocalStartTimes: list(text()), cancellationCutoff: text(), cancellationCutoffAmount: integer(), cancellationCutoffUnit: text(), requiredContactFields: list(text()), restrictions: object({ minUnits: integer(), maxUnits: integer() }), units: list(ref("Unit")) }),
      Product: object({ id: text(), internalName: text(), title: text(), reference: text(), locale: text(), timeZone: text(), allowFreesale: { type: "boolean" }, instantConfirmation: { type: "boolean" }, instantDelivery: { type: "boolean" }, availabilityRequired: { type: "boolean" }, availabilityType: text(undefined, { enum: ["OPENING_HOURS"] }), deliveryFormats: list(text()), deliveryMethods: list(text()), redemptionMethod: text(undefined, { enum: ["MANIFEST"] }), options: list(ref("Option")), defaultCurrency: text(), availableCurrencies: list(text()), pricingPer: text() }),
      AvailabilityRequest: object({ productId: text(), optionId: text(), localDateStart: text(undefined, { format: "date" }), localDateEnd: text(undefined, { format: "date" }), availabilityIds: list(text()), units: list(object({ id: text(), quantity: integer() }, ["id", "quantity"])), currency: text(undefined, { enum: ["THB"] }) }, ["productId", "optionId"]),
      CalendarDay: object({ localDate: text(undefined, { format: "date" }), available: { type: "boolean" }, status: ref("AvailabilityStatus"), vacancies: orNull(integer("Seats left. Null when the trip has no seat limit.")), capacity: orNull(integer()), openingHours: list(object({})), unitPricingFrom: list(ref("UnitPricing")), pricingFrom: { oneOf: [ref("Pricing"), { type: "null" }] } }),
      AvailabilityStatus: text(undefined, { enum: ["AVAILABLE", "FREESALE", "LIMITED", "SOLD_OUT", "CLOSED"] }),
      Availability: object({ id: text(), localDateTimeStart: text(undefined, { format: "date-time" }), localDateTimeEnd: text(undefined, { format: "date-time" }), utcCutoffAt: text(undefined, { format: "date-time" }), allDay: { type: "boolean" }, available: { type: "boolean" }, status: ref("AvailabilityStatus"), vacancies: orNull(integer()), capacity: orNull(integer()), maxUnits: integer(), openingHours: list(object({})), unitPricing: list(ref("UnitPricing")), pricing: { oneOf: [ref("Pricing"), { type: "null" }] } }),
      Contact: contact,
      Booking: object({
        id: text(), uuid: text(undefined, { format: "uuid" }), testMode: { type: "boolean" }, resellerReference: orNull(text()), supplierReference: text(), status: text(undefined, { enum: ["ON_HOLD", "PENDING", "CONFIRMED", "EXPIRED", "CANCELLED"] }),
        utcCreatedAt: text(), utcUpdatedAt: text(), utcExpiresAt: orNull(text()), utcRedeemedAt: orNull(text()), utcConfirmedAt: orNull(text()), productId: text(), optionId: text(), cancellable: { type: "boolean" },
        cancellation: { oneOf: [object({ refund: text(undefined, { enum: ["FULL", "NONE"] }), reason: orNull(text()), utcCancelledAt: text() }), { type: "null" }] }, freesale: { type: "boolean" }, availabilityId: text(), availability: object({}), contact: ref("Contact"), notes: orNull(text()), deliveryMethods: list(text()), voucher: { type: "null" },
        unitItems: list(object({ uuid: text(), unitId: text(), status: text() })), pricing: ref("Pricing"),
        localalike: object({ payment: text(undefined, { enum: ["traveller", "contract"] }), paymentUrl: orNull(text("Send this to the traveller")), amountOwed: integer("Satang you owe for this booking"), utcCancellationRequestedAt: orNull(text()) }),
      }),
    },
  },
});
