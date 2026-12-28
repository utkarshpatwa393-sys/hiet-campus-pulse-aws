const STORAGE_KEY = "hiet-campus-pulse:state:v1";
const API_URL_KEY = "hiet-campus-pulse:api-url";

const DEFAULT_STATE = {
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

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function getApiBase() {
  return (localStorage.getItem(API_URL_KEY) || "").replace(/\/+$/, "");
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.seats) && Array.isArray(parsed?.messFeedback) && Array.isArray(parsed?.wifiReports)) {
      return parsed;
    }
  } catch {
    // Fallback to clean seed state if storage is malformed or restricted.
  }
  return cloneDefaults();
}

function saveLocalState(nextState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage quota / private mode failures cleanly.
  }
  return nextState;
}

let state = loadLocalState();

async function syncFromRemote() {
  const apiBase = getApiBase();
  const statusEl = document.getElementById("sync-status");
  if (!apiBase) {
    statusEl.textContent = "AWS Serverless Ready · Browser Cache Active";
    return;
  }
  try {
    const res = await fetch(`${apiBase}/api/campus-state`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    if (payload?.ok && payload.data) {
      state = saveLocalState(payload.data);
      statusEl.textContent = "Connected to AWS API Gateway + Lambda";
      renderAll();
    }
  } catch {
    statusEl.textContent = "AWS Endpoint Unreachable · Using Cached State";
  }
}

async function mutateAction(endpoint, body, localUpdater) {
  const apiBase = getApiBase();
  if (apiBase) {
    try {
      const res = await fetch(`${apiBase}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await res.json();
      if (res.ok && payload?.data) {
        state = saveLocalState(payload.data);
        renderAll();
        return;
      }
    } catch {
      // Fall back cleanly to local update if remote call fails.
    }
  }
  state = saveLocalState(localUpdater(state));
  renderAll();
}

function renderKPIs() {
  const openSeats = state.seats.filter((s) => !s.occupied).length;
  document.getElementById("kpi-seats").textContent = `${openSeats} / ${state.seats.length}`;
  document.getElementById("kpi-seats-meta").textContent = `${state.seats.length - openSeats} currently occupied`;

  const avg =
    state.messFeedback.length > 0
      ? (state.messFeedback.reduce((acc, item) => acc + item.rating, 0) / state.messFeedback.length).toFixed(1)
      : "N/A";
  document.getElementById("kpi-mess").textContent = avg === "N/A" ? avg : `${avg} / 5`;
  document.getElementById("kpi-mess-meta").textContent = `${state.messFeedback.length} student reviews`;

  document.getElementById("kpi-wifi").textContent = String(state.wifiReports.length);
  document.getElementById("kpi-wifi-meta").textContent = "5 campus zones tracked";
}

function renderSeats() {
  const zoneFilter = document.getElementById("filter-zone").value;
  const onlyAvailable = document.getElementById("filter-available").checked;
  const onlyPower = document.getElementById("filter-power").checked;
  const grid = document.getElementById("seat-grid");
  grid.replaceChildren();

  const filtered = state.seats.filter((seat) => {
    if (zoneFilter !== "all" && seat.zone !== zoneFilter) return false;
    if (onlyAvailable && seat.occupied) return false;
    if (onlyPower && !seat.power) return false;
    return true;
  });

  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No seats match the active filters.";
    grid.append(empty);
    return;
  }

  for (const seat of filtered) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seat-card";
    btn.dataset.occupied = String(seat.occupied);
    btn.setAttribute(
      "aria-label",
      `Seat ${seat.id} in ${seat.zone}, ${seat.occupied ? `occupied by ${seat.occupant}` : "available"}`,
    );

    const top = document.createElement("div");
    top.className = "seat-top";
    const title = document.createElement("span");
    title.textContent = seat.id;
    const badge = document.createElement("span");
    badge.className = `seat-status ${seat.occupied ? "taken" : "open"}`;
    badge.textContent = seat.occupied ? "Occupied" : "Open";
    top.append(title, badge);

    const zone = document.createElement("div");
    zone.className = "seat-zone";
    zone.textContent = seat.zone;

    const meta = document.createElement("div");
    meta.className = "feed-meta";
    const perks = [seat.power ? "Power Outlet" : "No Outlet", seat.ac ? "AC" : "Fan Zone"];
    if (seat.occupied && seat.occupant) perks.push(`By: ${seat.occupant}`);
    meta.textContent = perks.join(" · ");

    btn.append(top, zone, meta);
    btn.addEventListener("click", () => {
      const studentName = document.getElementById("student-name").value.trim() || "HIET Student";
      mutateAction("/api/seats/toggle", { seatId: seat.id, studentName }, (cur) => ({
        ...cur,
        seats: cur.seats.map((s) =>
          s.id === seat.id
            ? { ...s, occupied: !s.occupied, occupant: !s.occupied ? studentName : null }
            : s,
        ),
      }));
    });
    grid.append(btn);
  }
}

function renderMess() {
  const summaryEl = document.getElementById("mess-summary");
  summaryEl.replaceChildren();
  const meals = ["Breakfast", "Lunch", "Snacks", "Dinner"];
  for (const meal of meals) {
    const items = state.messFeedback.filter((f) => f.meal === meal);
    const avg = items.length ? items.reduce((a, b) => a + b.rating, 0) / items.length : 0;

    const row = document.createElement("div");
    row.className = "bar-row";
    const label = document.createElement("span");
    label.textContent = meal;
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${(avg / 5) * 100}%`;
    track.append(fill);
    const score = document.createElement("span");
    score.textContent = items.length ? `${avg.toFixed(1)}★` : "—";
    row.append(label, track, score);
    summaryEl.append(row);
  }

  const feedEl = document.getElementById("mess-feed");
  feedEl.replaceChildren();
  for (const entry of state.messFeedback) {
    const li = document.createElement("li");
    li.className = "feed-item";

    const head = document.createElement("div");
    head.className = "feed-head";
    const left = document.createElement("span");
    left.textContent = `${entry.meal} · ${"★".repeat(entry.rating)}${"☆".repeat(5 - entry.rating)}`;
    const right = document.createElement("span");
    right.textContent = entry.tags?.join(", ") || "General";
    head.append(left, right);

    const comment = document.createElement("p");
    comment.style.margin = "0.35rem 0 0";
    comment.textContent = entry.comment;

    const meta = document.createElement("div");
    meta.className = "feed-meta";
    meta.textContent = new Date(entry.createdAt).toLocaleString();

    li.append(head, comment, meta);
    feedEl.append(li);
  }
}

function renderWifi() {
  const feedEl = document.getElementById("wifi-feed");
  feedEl.replaceChildren();
  for (const item of state.wifiReports) {
    const li = document.createElement("li");
    li.className = "feed-item";

    const head = document.createElement("div");
    head.className = "feed-head";
    const left = document.createElement("span");
    left.textContent = `${item.block} (${item.floor})`;
    const right = document.createElement("span");
    right.textContent = `${item.severity} · ${item.speedMbps} Mbps`;
    head.append(left, right);

    const notes = document.createElement("p");
    notes.style.margin = "0.35rem 0 0";
    notes.textContent = item.notes;

    const meta = document.createElement("div");
    meta.className = "feed-meta";
    meta.textContent = `Logged ${new Date(item.createdAt).toLocaleString()}`;

    li.append(head, notes, meta);
    feedEl.append(li);
  }
}

function renderAll() {
  renderKPIs();
  renderSeats();
  renderMess();
  renderWifi();
}

function setupTabs() {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const t of tabs) {
        const selected = t === tab;
        t.setAttribute("aria-selected", String(selected));
        const panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !selected;
      }
    });
  }
}

function setupAccessibleFormSync() {
  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.classList.add("visually-hidden");
  document.body.append(announcer);
  let announceTimer;
  const announced = new WeakSet();
  const flagged = new WeakSet();

  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const dirty = new WeakMap();

  const syncAria = (el, announce = false) => {
    if (!el.matches?.("input, select, textarea")) return;
    const invalid = supportsUserInvalid
      ? el.matches(":user-invalid")
      : Boolean(dirty.get(el)?.interacted && !el.validity.valid);

    if (!supportsUserInvalid) {
      el.classList.toggle("user-invalid-fallback", invalid);
    }

    if (invalid) {
      if (announce && !announced.has(el)) {
        const errNode = el.dataset.error ? document.getElementById(el.dataset.error) : null;
        if (errNode) {
          clearTimeout(announceTimer);
          announcer.textContent = "";
          announceTimer = setTimeout(() => {
            announcer.textContent = errNode.textContent.replace(/\s+/g, " ").trim();
          }, 300);
        }
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
    }
  };

  document.querySelectorAll("input, select, textarea").forEach((el) => syncAria(el));
  document.addEventListener("blur", (e) => {
    dirty.set(e.target, { interacted: true });
    syncAria(e.target, true);
  }, true);
  document.addEventListener("input", (e) => {
    if (e.target.hasAttribute("aria-invalid")) syncAria(e.target);
  });
  document.addEventListener("change", (e) => {
    dirty.set(e.target, { interacted: true });
    syncAria(e.target, true);
  }, true);
  document.addEventListener("invalid", (e) => {
    dirty.set(e.target, { interacted: true });
    announced.add(e.target);
    syncAria(e.target);
  }, true);
  document.addEventListener("reset", (e) => {
    setTimeout(() => [...e.target.elements].forEach((el) => {
      dirty.delete(el);
      el.classList.remove("user-invalid-fallback");
      syncAria(el);
    }));
  }, true);
}

function setupFormsAndDialog() {
  document.getElementById("filter-zone").addEventListener("change", renderSeats);
  document.getElementById("filter-available").addEventListener("change", renderSeats);
  document.getElementById("filter-power").addEventListener("change", renderSeats);

  document.getElementById("mess-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;

    const meal = document.getElementById("mess-meal").value;
    const rating = Number(document.getElementById("mess-rating").value);
    const comment = document.getElementById("mess-comment").value.trim();
    const tags = Array.from(form.querySelectorAll('input[name="messTag"]:checked')).map((el) => el.value);

    const entry = {
      id: `mf-${Date.now()}`,
      meal,
      rating,
      tags,
      comment,
      createdAt: new Date().toISOString(),
    };
    mutateAction("/api/mess/feedback", { meal, rating, tags, comment }, (cur) => ({
      ...cur,
      messFeedback: [entry, ...cur.messFeedback],
    }));
    form.reset();
    document.getElementById("mess-rating").value = "4";
  });

  document.getElementById("wifi-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;

    const block = document.getElementById("wifi-block").value;
    const floor = document.getElementById("wifi-floor").value.trim();
    const severity = document.getElementById("wifi-severity").value;
    const speedMbps = Number(document.getElementById("wifi-speed").value);
    const notes = document.getElementById("wifi-notes").value.trim();

    const report = {
      id: `wf-${Date.now()}`,
      block,
      floor,
      severity,
      speedMbps: Math.round(speedMbps),
      notes,
      createdAt: new Date().toISOString(),
    };
    mutateAction("/api/wifi/report", { block, floor, severity, speedMbps, notes }, (cur) => ({
      ...cur,
      wifiReports: [report, ...cur.wifiReports],
    }));
    form.reset();
    document.getElementById("wifi-speed").value = "12";
  });

  const dialog = document.getElementById("arch-dialog");
  const endpointInput = document.getElementById("api-endpoint-input");
  endpointInput.value = getApiBase();

  document.getElementById("open-arch-btn").addEventListener("click", () => {
    dialog.showModal();
  });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e)) dialog.close();
    });
  }

  document.getElementById("save-api-btn").addEventListener("click", () => {
    if (!endpointInput.reportValidity()) return;
    localStorage.setItem(API_URL_KEY, endpointInput.value.trim());
    dialog.close();
    syncFromRemote();
  });

  document.getElementById("reset-demo-btn").addEventListener("click", () => {
    localStorage.removeItem(API_URL_KEY);
    endpointInput.value = "";
    state = saveLocalState(cloneDefaults());
    renderAll();
    syncFromRemote();
    dialog.close();
  });
}

setupTabs();
setupAccessibleFormSync();
setupFormsAndDialog();
renderAll();
syncFromRemote();
