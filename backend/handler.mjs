/**
 * HIET Campus Pulse - AWS Lambda HTTP API Handler (AWS Free Tier)
 * Supports both in-memory store (local / tests) and Amazon DynamoDB when
 * `TABLE_NAME` and DynamoDB client dependencies are configured.
 */

const VALID_MEALS = new Set(["Breakfast", "Lunch", "Snacks", "Dinner"]);
const VALID_BLOCKS = new Set([
  "Hostel Block A",
  "Hostel Block B",
  "Hostel Block C",
  "Academic Block",
  "Central Library",
]);
const VALID_SEVERITIES = new Set(["Slow", "Intermittent", "Offline"]);

export function createInitialState() {
  return {
    seats: [
      { id: "L-101", zone: "Ground Reading Hall", occupied: false, power: true, ac: true, occupant: null },
      { id: "L-102", zone: "Ground Reading Hall", occupied: true, power: true, ac: true, occupant: "Student #241" },
      { id: "L-103", zone: "Ground Reading Hall", occupied: false, power: false, ac: true, occupant: null },
      { id: "L-104", zone: "Ground Reading Hall", occupied: false, power: true, ac: true, occupant: null },
      { id: "S-201", zone: "Silent Study Pods", occupied: true, power: true, ac: true, occupant: "Student #118" },
      { id: "S-202", zone: "Silent Study Pods", occupied: false, power: true, ac: true, occupant: null },
      { id: "S-203", zone: "Silent Study Pods", occupied: false, power: true, ac: true, occupant: null },
      { id: "S-204", zone: "Silent Study Pods", occupied: true, power: true, ac: false, occupant: "Student #307" },
      { id: "C-301", zone: "Cloud & AI Lab", occupied: false, power: true, ac: true, occupant: null },
      { id: "C-302", zone: "Cloud & AI Lab", occupied: false, power: true, ac: true, occupant: null },
      { id: "C-303", zone: "Cloud & AI Lab", occupied: true, power: true, ac: true, occupant: "Student #092" },
      { id: "C-304", zone: "Cloud & AI Lab", occupied: false, power: true, ac: true, occupant: null },
    ],
    messFeedback: [
      {
        id: "mf-1",
        meal: "Lunch",
        rating: 4,
        tags: ["Hot & Fresh", "Hygienic"],
        comment: "Dal tadka and jeera rice were served hot on time.",
        createdAt: "2026-12-28T08:15:00Z",
      },
      {
        id: "mf-2",
        meal: "Breakfast",
        rating: 3,
        tags: ["Queue Long"],
        comment: "Aloo paratha was good, counter 2 needs faster refill.",
        createdAt: "2026-12-28T03:30:00Z",
      },
    ],
    wifiReports: [
      {
        id: "wf-1",
        block: "Hostel Block B",
        floor: "2nd Floor",
        severity: "Intermittent",
        speedMbps: 14,
        notes: "Frequent packet drops near rooms 208-214 during evening lectures.",
        createdAt: "2026-12-28T13:10:00Z",
      },
      {
        id: "wf-2",
        block: "Central Library",
        floor: "1st Floor",
        severity: "Slow",
        speedMbps: 42,
        notes: "Stable connection; slight slowdown during 4 PM peak.",
        createdAt: "2026-12-28T10:45:00Z",
      },
    ],
  };
}

let inMemoryStore = createInitialState();

export function resetInMemoryStore() {
  inMemoryStore = createInitialState();
  return inMemoryStore;
}

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    },
    body: JSON.stringify(payload),
  };
}

function parseBody(rawBody) {
  if (!rawBody) return {};
  if (typeof rawBody === "object") return rawBody;
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}

export function createCampusHandler(storeAdapter) {
  const store = storeAdapter || {
    async load() {
      return inMemoryStore;
    },
    async save(next) {
      inMemoryStore = next;
      return next;
    },
  };

  return async function handleEvent(event) {
    const method = (event?.requestContext?.http?.method || event?.httpMethod || "GET").toUpperCase();
    const rawPath = event?.rawPath || event?.path || "/api/campus-state";

    if (method === "OPTIONS") {
      return jsonResponse(204, {});
    }

    const state = await store.load();

    if (method === "GET" && rawPath.endsWith("/api/campus-state")) {
      return jsonResponse(200, { ok: true, data: state });
    }

    const body = parseBody(event?.body);
    if (body === null) {
      return jsonResponse(400, { ok: false, error: "Invalid JSON request body." });
    }

    if (method === "POST" && rawPath.endsWith("/api/seats/toggle")) {
      const seatId = typeof body.seatId === "string" ? body.seatId.trim() : "";
      const studentName =
        typeof body.studentName === "string" && body.studentName.trim()
          ? body.studentName.trim().slice(0, 48)
          : "HIET Student";

      const idx = state.seats.findIndex((s) => s.id === seatId);
      if (idx === -1) {
        return jsonResponse(404, { ok: false, error: "Seat not found." });
      }

      const target = state.seats[idx];
      const nextOccupied = !target.occupied;
      const updatedSeats = state.seats.map((s, i) =>
        i === idx
          ? { ...s, occupied: nextOccupied, occupant: nextOccupied ? studentName : null }
          : s,
      );
      const nextState = { ...state, seats: updatedSeats };
      await store.save(nextState);
      return jsonResponse(200, {
        ok: true,
        seat: updatedSeats[idx],
        data: nextState,
      });
    }

    if (method === "POST" && rawPath.endsWith("/api/mess/feedback")) {
      const meal = typeof body.meal === "string" ? body.meal.trim() : "";
      const rating = Number(body.rating);
      const comment = typeof body.comment === "string" ? body.comment.trim() : "";
      const tags = Array.isArray(body.tags)
        ? body.tags.filter((t) => typeof t === "string" && t.trim()).slice(0, 5)
        : [];

      if (!VALID_MEALS.has(meal)) {
        return jsonResponse(400, { ok: false, error: "Select a valid meal slot." });
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return jsonResponse(400, { ok: false, error: "Rating must be an integer between 1 and 5." });
      }
      if (comment.length < 8 || comment.length > 300) {
        return jsonResponse(400, {
          ok: false,
          error: "Feedback comment must be between 8 and 300 characters.",
        });
      }

      const entry = {
        id: `mf-${Date.now()}`,
        meal,
        rating,
        tags,
        comment,
        createdAt: new Date().toISOString(),
      };
      const nextState = {
        ...state,
        messFeedback: [entry, ...state.messFeedback].slice(0, 50),
      };
      await store.save(nextState);
      return jsonResponse(201, { ok: true, entry, data: nextState });
    }

    if (method === "POST" && rawPath.endsWith("/api/wifi/report")) {
      const block = typeof body.block === "string" ? body.block.trim() : "";
      const floor = typeof body.floor === "string" ? body.floor.trim() : "";
      const severity = typeof body.severity === "string" ? body.severity.trim() : "";
      const speedMbps = Number(body.speedMbps);
      const notes = typeof body.notes === "string" ? body.notes.trim() : "";

      if (!VALID_BLOCKS.has(block)) {
        return jsonResponse(400, { ok: false, error: "Select a valid campus block." });
      }
      if (!floor || floor.length > 30) {
        return jsonResponse(400, { ok: false, error: "Floor label is required (max 30 chars)." });
      }
      if (!VALID_SEVERITIES.has(severity)) {
        return jsonResponse(400, { ok: false, error: "Select a valid severity level." });
      }
      if (!Number.isFinite(speedMbps) || speedMbps < 0 || speedMbps > 1000) {
        return jsonResponse(400, { ok: false, error: "Speed Mbps must be between 0 and 1000." });
      }
      if (notes.length < 5 || notes.length > 240) {
        return jsonResponse(400, {
          ok: false,
          error: "Issue notes must be between 5 and 240 characters.",
        });
      }

      const report = {
        id: `wf-${Date.now()}`,
        block,
        floor,
        severity,
        speedMbps: Math.round(speedMbps),
        notes,
        createdAt: new Date().toISOString(),
      };
      const nextState = {
        ...state,
        wifiReports: [report, ...state.wifiReports].slice(0, 50),
      };
      await store.save(nextState);
      return jsonResponse(201, { ok: true, report, data: nextState });
    }

    return jsonResponse(404, { ok: false, error: "Route not found." });
  };
}

export function createDynamoAdapter(tableName) {
  let docClientPromise = null;
  async function getDocClient() {
    if (!docClientPromise) {
      docClientPromise = (async () => {
        const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
        const { DynamoDBDocumentClient, GetCommand, PutCommand } = await import("@aws-sdk/lib-dynamodb");
        const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
        return { doc, GetCommand, PutCommand };
      })();
    }
    return docClientPromise;
  }

  const KEY = { pk: "CAMPUS#HIET", sk: "STATE#v1" };
  return {
    async load() {
      const { doc, GetCommand } = await getDocClient();
      const res = await doc.send(new GetCommand({ TableName: tableName, Key: KEY }));
      return res?.Item?.state || createInitialState();
    },
    async save(nextState) {
      const { doc, PutCommand } = await getDocClient();
      await doc.send(
        new PutCommand({
          TableName: tableName,
          Item: { ...KEY, state: nextState, updatedAt: new Date().toISOString() },
        }),
      );
      return nextState;
    },
  };
}

export const handler = createCampusHandler(
  process.env.TABLE_NAME ? createDynamoAdapter(process.env.TABLE_NAME) : undefined,
);
