import assert from "node:assert/strict";
import { shiprocketConfigFrom, stageFromWebhook } from "./shiprocket.ts";

assert.equal(shiprocketConfigFrom({}), null, "empty configuration disables booking without creating demo tracking");

assert.throws(
  () => shiprocketConfigFrom({ SHIPROCKET_EMAIL: "ops@example.com" }),
  /must be set together/,
  "partial credentials must fail rather than create a stuck shipment",
);

const configured = shiprocketConfigFrom({
  SHIPROCKET_EMAIL: " ops@example.com ",
  SHIPROCKET_PASSWORD: "secret",
  SHIPROCKET_WEBHOOK_SECRET: "webhook-token",
  SHIPROCKET_BASE_URL: "https://courier.example/v1/",
  SHIPROCKET_PICKUP_LOCATION_NAME: " GalleryZone HQ ",
});
assert.deepEqual(configured, {
  email: "ops@example.com",
  password: "secret",
  webhookSecret: "webhook-token",
  baseUrl: "https://courier.example/v1",
  pickupLocationName: "GalleryZone HQ",
});

const known: Array<[string, string]> = [
  ["AWB Assigned", "pickup"],
  ["AWB_ASSIGNED", "pickup"],
  ["PICKUP QUEUED", "pickup"],
  ["Pickup Scheduled", "pickup"],
  ["Out For Pickup", "pickup"],
  ["Picked Up", "in_transit"],
  ["SHIPPED", "in_transit"],
  ["In Transit", "in_transit"],
  ["Reached At Destination Hub", "in_transit"],
  ["Out For Delivery", "out_for_delivery"],
  ["OUT_FOR_DELIVERY", "out_for_delivery"],
  [" Delivered ", "delivered"],
];
for (const [status, stage] of known) {
  assert.equal(stageFromWebhook(status), stage, `"${status}" should map to ${stage}`);
}

for (const status of [
  "RTO INITIATED",
  "RTO Delivered",
  "NDR",
  "UNDELIVERED",
  "LOST",
  "DAMAGED",
  "CANCELED",
  "something new",
  "",
  "constructor",
  "__proto__",
]) {
  assert.equal(stageFromWebhook(status), null, `"${status}" must not map to a stage`);
}

console.log("shiprocket config check passed");
