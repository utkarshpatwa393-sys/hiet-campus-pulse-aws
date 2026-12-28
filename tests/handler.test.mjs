import test from "node:test";
import assert from "node:assert/strict";
import {
  createCampusHandler,
  createInitialState,
  resetInMemoryStore,
} from "../backend/handler.mjs";

function makeEvent(method, rawPath, body = undefined) {
  return {
    requestContext: { http: { method } },
    rawPath,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  };
}

test("GET /api/campus-state returns initial seeded campus data and CORS headers", async () => {
  resetInMemoryStore();
  const handle = createCampusHandler();
  const res = await handle(makeEvent("GET", "/api/campus-state"));
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Access-Control-Allow-Origin"], "*");
  const parsed = JSON.parse(res.body);
  assert.equal(parsed.ok, true);
  assert.ok(Array.isArray(parsed.data.seats) && parsed.data.seats.length >= 10);
  assert.ok(Array.isArray(parsed.data.messFeedback));
  assert.ok(Array.isArray(parsed.data.wifiReports));
});

test("POST /api/seats/toggle checks in and releases seats and rejects unknown seat IDs", async () => {
  resetInMemoryStore();
  const handle = createCampusHandler();

  const reserveRes = await handle(
    makeEvent("POST", "/api/seats/toggle", { seatId: "L-101", studentName: "Utkarsh Patwa" }),
  );
  assert.equal(reserveRes.statusCode, 200);
  const reserved = JSON.parse(reserveRes.body);
  assert.equal(reserved.seat.occupied, true);
  assert.equal(reserved.seat.occupant, "Utkarsh Patwa");

  const releaseRes = await handle(makeEvent("POST", "/api/seats/toggle", { seatId: "L-101" }));
  assert.equal(releaseRes.statusCode, 200);
  const released = JSON.parse(releaseRes.body);
  assert.equal(released.seat.occupied, false);
  assert.equal(released.seat.occupant, null);

  const missingRes = await handle(makeEvent("POST", "/api/seats/toggle", { seatId: "UNKNOWN-99" }));
  assert.equal(missingRes.statusCode, 404);
});

test("POST /api/mess/feedback validates input strictly and stores valid feedback", async () => {
  resetInMemoryStore();
  const handle = createCampusHandler();

  const invalidMeal = await handle(
    makeEvent("POST", "/api/mess/feedback", {
      meal: "Midnight",
      rating: 4,
      comment: "Great tea and biscuits",
    }),
  );
  assert.equal(invalidMeal.statusCode, 400);

  const shortComment = await handle(
    makeEvent("POST", "/api/mess/feedback", {
      meal: "Dinner",
      rating: 5,
      comment: "good",
    }),
  );
  assert.equal(shortComment.statusCode, 400);

  const validRes = await handle(
    makeEvent("POST", "/api/mess/feedback", {
      meal: "Dinner",
      rating: 5,
      tags: ["Hot & Fresh", "Fast Service"],
      comment: "Paneer butter masala and roti quality was really fresh today.",
    }),
  );
  assert.equal(validRes.statusCode, 201);
  const body = JSON.parse(validRes.body);
  assert.equal(body.entry.meal, "Dinner");
  assert.equal(body.entry.rating, 5);
  assert.equal(body.data.messFeedback[0].id, body.entry.id);
});

test("POST /api/wifi/report validates block/speed/notes and logs outage report", async () => {
  resetInMemoryStore();
  const handle = createCampusHandler();

  const badBlock = await handle(
    makeEvent("POST", "/api/wifi/report", {
      block: "Invalid Block",
      floor: "1st Floor",
      severity: "Offline",
      speedMbps: 0,
      notes: "No Wi-Fi signal in hallway.",
    }),
  );
  assert.equal(badBlock.statusCode, 400);

  const validRes = await handle(
    makeEvent("POST", "/api/wifi/report", {
      block: "Academic Block",
      floor: "3rd Floor",
      severity: "Intermittent",
      speedMbps: 18.6,
      notes: "Frequent disconnects in CS-AIML Lab 3.",
    }),
  );
  assert.equal(validRes.statusCode, 201);
  const body = JSON.parse(validRes.body);
  assert.equal(body.report.block, "Academic Block");
  assert.equal(body.report.speedMbps, 19);
});

test("custom store adapter persists state across calls and rejects malformed JSON", async () => {
  let stored = createInitialState();
  const customHandle = createCampusHandler({
    async load() {
      return stored;
    },
    async save(next) {
      stored = next;
      return next;
    },
  });

  const badJson = await customHandle(makeEvent("POST", "/api/mess/feedback", "{broken"));
  assert.equal(badJson.statusCode, 400);

  await customHandle(makeEvent("POST", "/api/seats/toggle", { seatId: "C-301", studentName: "Aarav" }));
  const check = await customHandle(makeEvent("GET", "/api/campus-state"));
  const state = JSON.parse(check.body).data;
  const c301 = state.seats.find((s) => s.id === "C-301");
  assert.equal(c301.occupied, true);
  assert.equal(c301.occupant, "Aarav");
});
