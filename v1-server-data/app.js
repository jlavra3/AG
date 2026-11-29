/* ============================================================================
   DUKE FREIGHT MAP — page logic (views, map, upload). See model.js for the math.
   ========================================================================== */
(function () {
"use strict";
const M = window.Model, C = window.CONFIG;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fm = (v, d = 0) => !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fn = (v, d = 0) => !isFinite(v) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fd = d => d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const fdShort = d => d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
const range = (a, b) => !a ? "—" : (a.getFullYear() === b.getFullYear() ? `${fdShort(a)} – ${fd(b)}` : `${fd(a)} – ${fd(b)}`);
const pct = v => isFinite(v) ? Math.round(v * 100) + "%" : "—";
const plural = (n, w, pl) => `${fn(n)} ${n === 1 ? w : (pl || w + "s")}`;

/* ---------------------------------------------------------------- state */
const S = {
  text: null, records: [], report: null, source: null, pm: {},
  plant: null, region: C.defaultRegion, marketId: null, order: 500,
  A: {}, swOverride: {}, sort: { k: "best", dir: 1 }, showEst: null, view: "quote", pending: null
};
const PREF = "dukeFreightMap.prefs.v2";
function loadPrefs() { try { const p = JSON.parse(localStorage.getItem(PREF) || "{}"); Object.assign(S, { plant: p.plant || null, region: p.region || C.defaultRegion, marketId: p.marketId || null, order: p.order || 500, A: p.A || {}, swOverride: p.swOverride || {} }); } catch (e) {} }
function savePrefs() { try { localStorage.setItem(PREF, JSON.stringify({ plant: S.plant, region: S.region, marketId: S.marketId, order: S.order, A: S.A, swOverride: S.swOverride })); } catch (e) {} }

/* ---------------------------------------------------------------- browser storage for uploads (IndexedDB) */
const DB = "duke-freight-map", STORE = "files";
function idb() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbGet(k) { try { const db = await idb(); return await new Promise((res, rej) => { const t = db.transaction(STORE).objectStore(STORE).get(k); t.onsuccess = () => res(t.result || null); t.onerror = () => rej(t.error); }); } catch (e) { return null; } }
async function idbPut(k, v) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(STORE, "readwrite"); t.objectStore(STORE).put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function idbDel(k) { try { const db = await idb(); return await new Promise(res => { const t = db.transaction(STORE, "readwrite"); t.objectStore(STORE).delete(k); t.oncomplete = () => res(); t.onerror = () => res(); }); } catch (e) {} }

/* ---------------------------------------------------------------- data */
function useText(text, source) {
  const { records, report } = M.ingest(text);
  if (report.fatal) throw new Error(report.fatal);
  S.text = text; S.records = records; S.report = report; S.source = source; S.pm = {};
  const plants = plantList();
  if (!S.plant || !plants.includes(S.plant)) S.plant = plants.includes(C.defaultPlant) ? C.defaultPlant : plants[0];
}
function plantList() {
  const have = Object.keys(S.report ? S.report.byPlant : {});
  const order = Object.keys(C.plants);
  return have.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
}
function PM() { if (!S.pm[S.plant]) S.pm[S.plant] = M.buildPlant(S.records, S.plant); return S.pm[S.plant]; }

async function fetchServerFile() {
  const res = await fetch(C.dataFile, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${C.dataFile}: HTTP ${res.status}`);
  const text = M.decodeBytes(await res.arrayBuffer());
  const lm = res.headers.get("last-modified");
  return { text, source: { type: "server", name: C.dataFile, modified: lm ? new Date(lm) : null } };
}

function applyBrand() {
  const B = C.brand || {}, col = B.colors || {}, root = document.documentElement.style;
  const map = { primary: "--brand-primary", onPrimary: "--brand-on-primary", accent: "--brand-accent", button: "--brand-button", onButton: "--brand-on-button" };
  for (const k in map) if (col[k]) root.setProperty(map[k], col[k]);
  if (B.name) { $("wordmark").textContent = B.name; $("logo").alt = B.name; }
  const files = (B.logos || []).slice(), img = $("logo");
  const next = () => { const f = files.shift(); if (!f) return; img.onerror = next; img.onload = () => { img.hidden = false; $("wordmark").hidden = true; }; img.src = f; };
  next();
}

async function boot() {
  applyBrand();
  loadPrefs();
  $("order").value = S.order;
  wire();
  let ok = false;
  const up = await idbGet("upload");
  if (up && up.text) {
    try { useText(up.text, { type: "upload", name: up.name, savedAt: new Date(up.savedAt) }); ok = true; }
    catch (e) { banner(`The file uploaded in this browser couldn't be read (${esc(e.message)}). Switched back to the server file.`); await idbDel("upload"); }
  }
  if (!ok) {
    try { const f = await fetchServerFile(); useText(f.text, f.source); ok = true; }
    catch (e) {
      banner(`<b>No data loaded.</b> The site couldn't open <code>${esc(C.dataFile)}</code> (${esc(e.message)}). If you opened <code>index.html</code> straight from your computer, the browser blocks that. Either open the site from its web address, or upload the CSV on the <a href="#data">Update Data</a> page.`);
      location.hash = "#data";
    }
  }
  route();
  if (ok) renderAll(); else { renderSource(); renderDataView(); }
}

/* ---------------------------------------------------------------- assumptions */
function dflt(key, dataVal) { const v = C.defaults[key]; return v === "auto" || v == null ? dataVal : v; }
function params() {
  const D = PM().defaults, A = S.A;
  const pick = (k, d) => (A[k] != null && isFinite(A[k])) ? A[k] : d;
  return {
    order: Math.max(1, S.order || 500),
    millNet: pick("millNet", dflt("millNet", 226.08)),
    fsc: pick("fsc", dflt("fscPerMile", isFinite(D.fsc) ? D.fsc : 1)),
    tarp: pick("tarp", dflt("tarp", isFinite(D.tarp) ? D.tarp : 70)),
    baseChg: pick("baseChg", dflt("truckBaseChangePct", 0)) / 100,
    railChg: pick("railChg", dflt("railChangePct", 0)) / 100,
    swCharge: pick("swCharge", dflt("switchCharge", 450)),
    msfTruck: Math.max(1, pick("msfTruck", dflt("msfTruck", isFinite(D.msfTruck) ? +D.msfTruck.toFixed(1) : 28))),
    msfCar: Math.max(1, pick("msfCar", dflt("msfCar", isFinite(D.msfCar) ? +D.msfCar.toFixed(1) : 110))),
    localTruck: pick("localTruck", dflt("localTruck", isFinite(D.localTruck) ? Math.round(D.localTruck) : 550)),
    noSiding: !!A.noSiding,
    swOverride: S.swOverride
  };
}

/* ---------------------------------------------------------------- markets */
function regionStates() { return C.regions[S.region] || null; }
function visibleMarkets() { const rs = regionStates(); return PM().markets.filter(m => !rs || rs.includes(m.st)); }
function market() {
  const vis = visibleMarkets();
  let m = vis.find(x => x.id === S.marketId);
  if (!m) m = vis.find(x => x.name === C.defaultMarket) || vis.slice().sort((a, b) => b.rows.length - a.rows.length)[0];
  if (m) S.marketId = m.id;
  return m || null;
}
function basisText(m, short) {
  if (m.basis === "quote") { const n = m.laneCarriers.filter(c => c.source === "quote").length; return short ? plural(n, "quote") : `${plural(n, "carrier quote")}`; }
  if (m.basis === "shipment") return short ? plural(m.ships.length, "load") : `${plural(m.ships.length, "load")} shipped`;
  return "Estimate";
}
function basisClass(b) { return b === "quote" ? "quote" : b === "shipment" ? "ship" : "model"; }

/* ---------------------------------------------------------------- render: shell */
function renderAll() {
  if (!S.report) return;
  renderSidebar(); renderSource();
  const v = S.view;
  if (v === "quote") renderQuote();
  else if (v === "carriers") renderCarriers();
  else if (v === "ranking") renderRanking();
  else if (v === "assumptions") renderAssumptions();
  else if (v === "method") renderMethod();
  else if (v === "data") renderDataView();
  savePrefs();
}

function renderSidebar() {
  const ps = plantList();
  $("plant").innerHTML = ps.map(p => `<option value="${esc(p)}"${p === S.plant ? " selected" : ""}>${esc(C.plants[p] ? C.plants[p].label : p)}</option>`).join("");
  $("region").innerHTML = Object.keys(C.regions).map(r => `<option${r === S.region ? " selected" : ""}>${esc(r)}</option>`).join("");
  const m = market();
  const vis = visibleMarkets();
  const groups = [["Proposal target markets", vis.filter(x => x.key)], ["Priced from rate data", vis.filter(x => !x.key && x.basis !== "model")], ["Estimated (no rate data)", vis.filter(x => !x.key && x.basis === "model")]];
  $("dest").innerHTML = groups.filter(g => g[1].length).map(([lab, list]) => `<optgroup label="${lab}">${list.sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(x.id)}"${m && x.id === m.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`).join("");
  const p = params();
  $("orderHint").textContent = `≈ ${plural(Math.ceil(p.order / p.msfTruck), "truck")}` + (PM().railroad ? ` or ${plural(Math.ceil(p.order / p.msfCar), "railcar")}` : "");
}

function renderSource() {
  const s = S.source, r = S.report;
  if (!s || !r) { $("sourceBox").innerHTML = `<span class="pill up">No data</span><br>Upload a CSV on Update Data.`; return; }
  $("sourceBox").innerHTML = `<span class="pill ${s.type === "upload" ? "up" : ""}">${s.type === "upload" ? "Uploaded file" : "Data"}</span><br>
    <b>${esc(s.name)}</b> · ${range(r.dateMin, r.dateMax)}`;
  $("sourceBox").title = `${fn(r.used)} rows. Click to update the data.`;
}

function banner(html) { const b = $("banner"); if (!html) { b.hidden = true; return; } b.innerHTML = html; b.hidden = false; }

/* ---------------------------------------------------------------- render: lane quote */
function laneTitle(m) { return `${PM().label} → ${m.name}`; }

function renderQuote() {
  const pm = PM(), m = market(), p = params();
  if (!m) { $("laneName").textContent = "No destinations in this region"; return; }
  const q = M.quote(pm, m, p);
  $("laneName").textContent = laneTitle(m);
  const chips = [];
  chips.push(`<span class="chip${m.miSource === "est" ? " est" : ""}"><b class="num">${fn(m.mi)}</b> road mi ${m.miSource === "est" ? "(estimated)" : "(from rate data)"}</span>`);
  if (m.basis !== "model" && m.firstDate) chips.push(`<span class="chip">Data ${range(m.firstDate, m.lastDate)}</span>`);
  if (m.key) chips.push(`<span class="chip"><b>Proposal target market</b></span>`);
  if (m.pop) chips.push(`<span class="chip">Metro pop. ${m.pop} M</span>`);
  $("laneChips").innerHTML = chips.join("");

  // truck card
  $("tBasis").className = "tag " + basisClass(m.basis);
  $("tBasis").textContent = m.basis === "model" ? "Estimate · no rate data" : "From " + basisText(m);
  $("tMsf").innerHTML = `${fm(q.tMsf, 2)}<small> /MSF</small>`;
  $("tLoad").textContent = `${fm(q.perTruck.total)} per truckload · ${m.laneCarriers.length >= 2 ? "carriers" : "range"} ${fm(q.lo)}–${fm(q.hi)}`;
  const parts = [["Base", q.perTruck.base, "var(--truck)"], ["Fuel surcharge", q.perTruck.fsc, "var(--fuel)"], ["Tarp", q.perTruck.tarp, "var(--tarp)"]];
  $("tStack").innerHTML = parts.map(([n, v, c]) => `<div style="width:${(v / q.perTruck.total * 100).toFixed(2)}%;background:${c}" title="${n}: ${fm(v)}"></div>`).join("");
  $("tKey").innerHTML = parts.map(([n, v, c]) => `<span><i style="background:${c}"></i>${n} <b>${fm(v)}</b></span>`).join("");
  const cars = M.carriersForLane(pm, m).filter(c => !c.est).map(c => ({ ...c, tot: c.base * (1 + p.baseChg) + p.fsc * m.mi + p.tarp })).sort((a, b) => a.tot - b.tot);
  const rows = [];
  if (m.basis === "quote") rows.push(["Typical", "median of carrier quotes"]);
  else if (m.basis === "shipment") rows.push(["Typical", "median of loads shipped"]);
  else rows.push(["Typical", `plant line × regional ${isFinite(m.regional) ? m.regional.toFixed(2) : "1.00"}`]);
  if (cars.length) rows.push(["Lowest on lane", `${esc(cars[0].name)} · ${fm(cars[0].tot)}`]);
  rows.push(["Fuel surcharge", `${fm(p.fsc, 2)}/mi × ${fn(m.mi)} mi`], ["Trucks", fn(q.trucks)], ["Order total", fm(q.tTot)], ["Driving days", "~" + q.days]);
  $("tDl").innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd class="${/[a-z]{3}/i.test(b) && !/^\$/.test(b) ? "txt" : ""}">${b}</dd>`).join("");

  // rail card
  const rr = pm.railroad;
  $("rTitle").textContent = rr ? `Rail · ${rr}` : "Rail";
  if (!isFinite(q.perCar)) {
    $("rBasis").className = "tag"; $("rBasis").textContent = "No rail data";
    $("rMsf").innerHTML = "—"; $("rLoad").textContent = `${pm.label} has no rail shipments in this data file.`; $("rDl").innerHTML = "";
  } else {
    $("rBasis").className = "tag " + (m.railBasis === "history" ? "ship" : "model");
    $("rBasis").textContent = m.railBasis === "history" ? `From ${plural(m.railN, "car")} shipped` : `Estimate · R² ${pm.railFit.r2.toFixed(2)}`;
    $("rMsf").innerHTML = `${fm(q.rMsf, 2)}<small> /MSF</small>`;
    let lo, hi;
    if (m.railBasis === "history") { const t = m.railRows.map(r => r.total * (1 + p.railChg) + q.swn * p.swCharge); lo = Math.min(...t); hi = Math.max(...t); }
    else { const e = Math.max(.15, pm.railFit.mape || .2); lo = q.perCar * (1 - e); hi = q.perCar * (1 + e); }
    $("rLoad").textContent = `${fm(q.perCar)} per railcar` + (Math.round(lo) !== Math.round(hi) ? ` · range ${fm(lo)}–${fm(hi)}` : "");
    const rows2 = [["Railcars", fn(q.cars)], ["Switches", q.swn ? `${q.swn} × ${fm(p.swCharge)}` : "none assumed"], ["Last mile", p.noSiding ? `${q.trucks} local trucks · ${fm(q.last)}` : "customer has siding"], ["Order total", fm(q.rTot)]];
    $("rDl").innerHTML = rows2.map(([a, b]) => `<dt>${a}</dt><dd class="${/[a-z]{4}/.test(b) ? "txt" : ""}">${b}</dd>`).join("");
  }

  // verdict
  const v = $("verdict");
  if (isFinite(q.rMsf)) {
    const diff = Math.abs(q.tMsf - q.rMsf), w = q.cheaper;
    v.className = "verdict " + w;
    v.innerHTML = `<div class="head">${w === "rail" ? "Rail" : "Truck"} is cheaper by ${fm(diff, 2)}/MSF</div>
      That's ${fm(diff * p.order)} on this ${fn(p.order)} MSF order. To earn a mill net of ${fm(p.millNet, 2)}/MSF, the delivered price must be at least <b class="num">${fm(q.breakEven, 2)}/MSF</b>.
      ${m.railBasis === "model" ? `<div class="note" style="margin:8px 0 0">The rail figure is a rough estimate. No ${esc(rr)} cars went to this market in the data.</div>` : ""}`;
  } else {
    v.className = "verdict truck";
    v.innerHTML = `<div class="head">Truck: ${fm(q.tMsf, 2)}/MSF</div>To earn a mill net of ${fm(p.millNet, 2)}/MSF, the delivered price must be at least <b class="num">${fm(q.breakEven, 2)}/MSF</b>.`;
  }
  drawMap();
}

/* ---------------------------------------------------------------- map */
const RAD = Math.PI / 180, P0 = 29.5 * RAD, P1 = 45.5 * RAD, NN = (Math.sin(P0) + Math.sin(P1)) / 2, CC = 1 + Math.sin(P0) * (2 * NN - Math.sin(P0)), R0 = Math.sqrt(CC) / NN;
function rawAlb(l, ph) { const r = Math.sqrt(CC - 2 * NN * Math.sin(ph)) / NN; return [r * Math.sin(l * NN), R0 - r * Math.cos(l * NN)]; }
const CEN = rawAlb(-0.6 * RAD, 38.7 * RAD);
// Same projection as the state outlines (Albers USA lower 48, 975 x 610)
function proj(lat, lon) { const p = rawAlb((lon + 96) * RAD, lat * RAD); return [487.5 + 1300 * (p[0] - CEN[0]), 305 - 1300 * (p[1] - CEN[1])]; }
const ST_LABEL = { AL:[32.8,-86.8],AZ:[34.3,-111.7],AR:[34.9,-92.4],CA:[37.2,-119.5],CO:[39,-105.5],CT:[41.6,-72.7],DE:[39,-75.5],FL:[28.6,-82.4],GA:[32.7,-83.4],ID:[44.4,-114.6],IL:[40,-89.2],IN:[39.9,-86.3],IA:[42.1,-93.5],KS:[38.5,-98.4],KY:[37.5,-85.3],LA:[31,-92.4],ME:[45.4,-69.2],MD:[39.2,-76.8],MA:[42.3,-71.8],MI:[43.4,-84.7],MN:[46.3,-94.4],MS:[32.7,-89.7],MO:[38.4,-92.5],MT:[47,-109.6],NE:[41.5,-99.8],NV:[39.3,-116.6],NH:[43.7,-71.6],NJ:[40.2,-74.6],NM:[34.4,-106.1],NY:[42.9,-75.5],NC:[35.5,-79.4],ND:[47.5,-100.5],OH:[40.3,-82.8],OK:[35.6,-97.5],OR:[43.9,-120.6],PA:[40.9,-77.8],RI:[41.7,-71.5],SC:[33.9,-80.9],SD:[44.4,-100.2],TN:[35.9,-86.4],TX:[31.5,-99.3],UT:[39.3,-111.7],VT:[44,-72.7],VA:[37.5,-78.8],WA:[47.4,-120.5],WV:[38.6,-80.6],WI:[44.6,-89.9],WY:[43,-107.5] };
const SVGNS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

function drawMap() {
  const svg = $("map"), pm = PM(), p = params(), sel = market(), vis = visibleMarkets();
  svg.innerHTML = "";
  if (!window.GEO) return;
  // fit to visible markets + plant
  const pts = vis.map(m => proj(m.ll[0], m.ll[1]));
  const o = pm.origin ? proj(pm.origin[0], pm.origin[1]) : null;
  if (o) pts.push(o);
  let x0 = Math.min(...pts.map(q => q[0])), x1 = Math.max(...pts.map(q => q[0])), y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1]));
  if (!pts.length) { x0 = 0; y0 = 0; x1 = 975; y1 = 610; }
  let w = Math.max(x1 - x0, 120), h = Math.max(y1 - y0, 90);
  const padX = w * .1 + 30, padY = h * .1 + 24; x0 -= padX; x1 = x0 + w + padX * 2; y0 -= padY; y1 = y0 + h + padY * 2; w = x1 - x0; h = y1 - y0;
  const AR = 1.35;
  if (w / h > AR) { const nh = w / AR; y0 -= (nh - h) / 2; h = nh; } else { const nw = h * AR; x0 -= (nw - w) / 2; w = nw; }
  svg.setAttribute("viewBox", `${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
  const px = svg.clientWidth || 800, k = w / px; // user units per screen pixel

  const rs = regionStates();
  el("rect", { x: x0, y: y0, width: w, height: h, fill: "var(--water)" }, svg);
  const gs = el("g", {}, svg);
  for (const st in GEO.states) el("path", { d: GEO.states[st], class: "state" + (rs && rs.includes(st) ? " in" : "") }, gs);
  for (const st in ST_LABEL) {
    const [x, y] = proj(...ST_LABEL[st]); if (x < x0 || x > x0 + w || y < y0 || y > y0 + h) continue;
    el("text", { x, y, class: "stlabel", "text-anchor": "middle", "font-size": 11 * k }, gs).textContent = st;
  }

  // routes
  const q = sel ? M.quote(pm, sel, p) : null;
  if (o && sel) {
    const [dx, dy] = proj(sel.ll[0], sel.ll[1]);
    const mx = (o[0] + dx) / 2, my = (o[1] + dy) / 2, nx = -(dy - o[1]), ny = dx - o[0], L = Math.hypot(nx, ny) || 1, off = .12 * Math.hypot(dx - o[0], dy - o[1]);
    el("path", { class: "route", d: `M${o[0]},${o[1]} Q${mx + nx / L * off},${my + ny / L * off} ${dx},${dy}`, stroke: "var(--truck)" }, svg);
    if (isFinite(q.rMsf)) el("path", { class: "route", d: `M${o[0]},${o[1]} Q${mx - nx / L * off},${my - ny / L * off} ${dx},${dy}`, stroke: "var(--rail)", "stroke-dasharray": "8 6" }, svg);
  }

  // cities: biggest first so small ones sit on top
  const cg = el("g", {}, svg);
  const rOf = m => (m.pop ? 4 + Math.sqrt(m.pop) * 3.6 : (m.basis === "model" ? 3.6 : 3.2 + Math.min(3, Math.sqrt(m.rows.length) / 4))) * k;
  const placed = [];
  const list = vis.slice().sort((a, b) => rOf(b) - rOf(a));
  const labelOrder = vis.slice().sort((a, b) => (b.id === S.marketId) - (a.id === S.marketId) || b.key - a.key || (b.pop || 0) - (a.pop || 0) || b.rows.length - a.rows.length);
  const labelSet = new Map();
  if (o) placed.push([o[0] - 10 * k, o[1] - 14 * k, o[0] + (pm.label.length + 7) * 8 * k, o[1] + 10 * k]);
  for (const m of vis) { const [x, y] = proj(m.ll[0], m.ll[1]), r = rOf(m) + 1.5 * k; placed.push([x - r, y - r, x + r, y + r]); }
  for (const m of labelOrder) {
    const [x, y] = proj(m.ll[0], m.ll[1]), r = rOf(m), text = m.name.split(",")[0];
    const tw = text.length * 7.1 * k, th = 13 * k, gap = r + 4 * k;
    const opts = [[x + gap, y + 4 * k, "start"], [x - gap, y + 4 * k, "end"], [x, y - gap - 2 * k, "middle"], [x, y + gap + 10 * k, "middle"]];
    const must = m.id === S.marketId || m.key;
    const boxOf = ([lx, ly, an]) => { const bx0 = an === "start" ? lx : an === "end" ? lx - tw : lx - tw / 2; return [bx0, ly - th + 3 * k, bx0 + tw, ly + 3 * k]; };
    let pick = opts.find(o2 => { const b2 = boxOf(o2); return !placed.some(b => !(b2[2] < b[0] || b2[0] > b[2] || b2[3] < b[1] || b2[1] > b[3])); });
    if (!pick && must) pick = opts[0];
    if (pick) { placed.push(boxOf(pick)); labelSet.set(m.id, [pick[0], pick[1], pick[2], text]); }
    if (labelSet.size > 26 && !m.key) break;
  }
  for (const m of list) {
    const [x, y] = proj(m.ll[0], m.ll[1]), qq = M.quote(pm, m, p), r = rOf(m);
    const col = qq.cheaper === "rail" ? "var(--rail)" : "var(--truck)";
    const g = el("g", { class: "city" + (m.key ? " key" : "") + (m.id === S.marketId ? " sel" : "") + (m.basis === "model" ? " est" : ""), tabindex: 0, role: "button", "aria-label": `${m.name}: ${fm(qq.best, 2)} per MSF` }, cg);
    if (m.key) el("circle", { class: "ring", cx: x, cy: y, r: r + 3.5 * k }, g);
    const dot = el("circle", { cx: x, cy: y, r, fill: col, "fill-opacity": m.id === S.marketId ? 1 : .82 }, g);
    if (m.basis === "model") dot.style.stroke = col;
    const L = labelSet.get(m.id);
    if (L) el("text", { x: L[0], y: L[1], "text-anchor": L[2], "font-size": 12 * k, "stroke-width": 3.5 * k }, g).textContent = L[3];
    const tipHtml = `<b>${esc(m.name)}</b><br>Truck ${fm(qq.tMsf, 2)}/MSF${isFinite(qq.rMsf) ? ` · Rail ${fm(qq.rMsf, 2)}/MSF` : ""}<br>${fn(m.mi)} mi · ${m.basis === "model" ? "estimate" : basisText(m)}`;
    g.addEventListener("mouseenter", e => tip(tipHtml, e)); g.addEventListener("mousemove", e => tip(null, e)); g.addEventListener("mouseleave", () => tip());
    g.addEventListener("click", () => selectMarket(m.id));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectMarket(m.id); } });
  }
  // plant
  if (o) {
    const og = el("g", { class: "origin" }, svg), s = 8 * k;
    el("rect", { x: o[0] - s, y: o[1] - s, width: 2 * s, height: 2 * s, transform: `rotate(45 ${o[0]} ${o[1]})`, fill: "var(--ink)" }, og);
    el("text", { x: o[0] + 14 * k, y: o[1] + 5 * k, "font-size": 15 * k, "stroke-width": 4 * k }, og).textContent = pm.label + " plant";
  }
  $("mapLegend").innerHTML = `<span><i class="line" style="border-color:var(--truck)"></i>Truck</span><span><i class="line" style="border-color:var(--rail);border-top-style:dashed"></i>Rail</span>
    <span><i style="background:var(--truck)"></i>Truck cheaper</span><span><i style="background:var(--rail)"></i>Rail cheaper</span>
    <span><i style="border:2px solid var(--muted)"></i>Hollow = estimate, no rate data</span><span><i style="border:1.5px dashed var(--ink)"></i>Proposal target</span><span>Dot size: metro population</span>`;
}
function tip(html, e) {
  const t = $("tip");
  if (html === undefined) { t.hidden = true; return; }
  if (html) t.innerHTML = html;
  t.hidden = false;
  if (e) { const x = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8), y = Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8); t.style.left = x + "px"; t.style.top = y + "px"; }
}
function selectMarket(id) { S.marketId = id; renderAll(); }

/* ---------------------------------------------------------------- render: carriers */
function renderCarriers() {
  const pm = PM(), m = market(), p = params();
  if (!m) return;
  $("carLane").textContent = laneTitle(m);
  let list = M.carriersForLane(pm, m).map(c => {
    const base = c.base * (1 + p.baseChg), fsc = p.fsc * m.mi, tot = base + fsc + p.tarp;
    return { ...c, b: base, f: fsc, t: p.tarp, tot, msf: tot * Math.ceil(p.order / p.msfTruck) / p.order };
  });
  const laneN = list.filter(c => !c.est).length;
  if (S.showEst == null) S.showEst = laneN < 3;
  const shown = list.filter(c => S.showEst || !c.est).sort((a, b) => a.tot - b.tot);
  const max = Math.max(...shown.map(c => c.tot), 1);
  const low = shown.find(c => !c.est);
  $("carLede").innerHTML = `${laneN ? `${plural(laneN, "carrier")} ${laneN === 1 ? "has" : "have"} a rate on this lane in the data.` : "No carrier has a rate on this lane in the data."}
    Every bar uses the same fuel surcharge (${fm(p.fsc, 2)}/mi × ${fn(m.mi)} mi) and tarp (${fm(p.tarp)}), so the differences come from base rates.
    Carriers without a lane rate are estimated from their <b>rate index</b>: their usual base rate relative to ${esc(pm.label)}'s average, applied to this lane.
    <label class="check" style="margin-top:10px"><input type="checkbox" id="showEst"${S.showEst ? " checked" : ""}> Include carriers without a rate on this lane (${list.filter(c => c.est).length})</label>`;
  $("showEst").addEventListener("change", e => { S.showEst = e.target.checked; renderCarriers(); });
  $("carLegend").innerHTML = `<span><i style="background:var(--truck)"></i>Base</span><span><i style="background:var(--fuel)"></i>Fuel surcharge</span><span><i style="background:var(--tarp)"></i>Tarp</span><span><i class="hatch"></i>Estimated from rate index</span><span style="opacity:.55">Faded: never ran a load this long from ${esc(pm.label)}</span>`;
  const src = c => c.source === "quote" ? `Quote${c.last ? " · " + fdShort(c.last) : ""}` : c.source === "shipment" ? `${plural(c.n, "load")} shipped${c.last ? " · last " + fdShort(c.last) : ""}` : `Index ${c.idx.toFixed(2)}${c.beyond ? ` · longest load ${fn(c.maxMi)} mi` : ""}`;
  $("carList").innerHTML = `<div class="car-row car-head"><div>Carrier</div><div class="bar">Cost per truckload</div><div class="v">$/load</div><div class="v msf">$/MSF</div></div>` +
    (shown.length ? shown.map(c => `<div class="car-row${c.est ? " est" : ""}${c.beyond ? " beyond" : ""}${c === low ? " low" : ""}">
      <div class="nm">${esc(c.name)}<small>${src(c)}</small></div>
      <div class="bar" style="width:${(c.tot / max * 100).toFixed(1)}%" title="Base ${fm(c.b)} · FSC ${fm(c.f)} · Tarp ${fm(c.t)}">
        <div class="b" style="width:${(c.b / c.tot * 100).toFixed(2)}%;background:var(--truck)"></div><div style="width:${(c.f / c.tot * 100).toFixed(2)}%;background:var(--fuel)"></div><div style="width:${(c.t / c.tot * 100).toFixed(2)}%;background:var(--tarp)"></div></div>
      <div class="v">${fm(c.tot)}</div><div class="v msf">${fm(c.msf, 2)}</div></div>`).join("")
      : `<p class="note">No carriers to show. Tick the box above to include estimates.</p>`);
}

/* ---------------------------------------------------------------- render: ranking */
function renderRanking() {
  const pm = PM(), p = params(), vis = visibleMarkets();
  $("rankTitle").textContent = `${pm.label} · ${S.region} · ${fn(p.order)} MSF`;
  const rows = vis.map(m => { const q = M.quote(pm, m, p); return { m, name: m.name, mi: m.mi, tMsf: q.tMsf, rMsf: q.rMsf, cheaper: q.cheaper, save: isFinite(q.rMsf) ? q.tMsf - q.rMsf : NaN, breakEven: q.breakEven, best: q.best, basis: m.basis === "quote" ? 0 : m.basis === "shipment" ? 1 : 2, pop: m.pop || 0 }; });
  const { k, dir } = S.sort;
  rows.sort((a, b) => { const x = a[k], y = b[k]; if (typeof x === "string") return dir * x.localeCompare(y); return dir * ((isFinite(x) ? x : 1e12) - (isFinite(y) ? y : 1e12)); });
  document.querySelectorAll("#rank th").forEach(th => { if (th.dataset.k === k) th.setAttribute("aria-sort", dir > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort"); });
  $("rank").tBodies[0].innerHTML = rows.map(r => `<tr data-id="${esc(r.m.id)}" class="${r.m.id === S.marketId ? "sel" : ""}" tabindex="0">
    <td class="l ${r.m.key ? "key" : ""}">${esc(r.name)}</td><td>${fn(r.mi)}${r.m.miSource === "est" ? "*" : ""}</td>
    <td>${fm(r.tMsf, 2)}</td><td class="${r.m.railBasis === "model" ? "est" : ""}">${fm(r.rMsf, 2)}</td>
    <td class="l ${r.cheaper === "rail" ? "c-rail" : "c-truck"}">${r.cheaper === "rail" ? "Rail" : "Truck"}</td>
    <td>${fm(r.save, 2)}</td><td>${fm(r.breakEven, 2)}</td>
    <td class="l basis ${r.m.basis === "model" ? "model" : ""}">${r.m.basis === "model" ? "Estimate" : basisText(r.m)}</td>
    <td>${r.m.pop ? r.m.pop.toFixed(2) + " M" : "—"}</td></tr>`).join("") ||
    `<tr><td class="l" colspan="9">No destinations for this plant in this region.</td></tr>`;
}

/* ---------------------------------------------------------------- render: assumptions */
const AFIELDS = ["millNet", "fsc", "tarp", "baseChg", "msfTruck", "railChg", "swCharge", "msfCar", "localTruck"];
function renderAssumptions() {
  const p = params(), pm = PM(), D = pm.defaults, m = market();
  const shown = { millNet: p.millNet, fsc: p.fsc, tarp: p.tarp, baseChg: p.baseChg * 100, msfTruck: p.msfTruck, railChg: p.railChg * 100, swCharge: p.swCharge, msfCar: p.msfCar, localTruck: p.localTruck };
  for (const f of AFIELDS) if (document.activeElement !== $(f)) $(f).value = +(+shown[f]).toFixed(f === "fsc" ? 2 : f === "msfTruck" || f === "msfCar" ? 1 : 2);
  $("noSiding").checked = p.noSiding;
  const cut = pm.lastDate ? new Date(pm.lastDate.getTime() - 14 * 864e5) : null;
  $("fscNote").innerHTML = `From data: <b>${fm(D.fsc, 2)}/mi</b>, the median on ${esc(pm.label)} truckloads ${cut ? range(cut, pm.lastDate) : ""}. Fuel surcharges track diesel, so update this when fuel moves.`;
  $("tarpNote").innerHTML = `From data: <b>${fm(D.tarp)}</b>, the median tarp charge on ${esc(pm.label)} truckloads.`;
  $("msfTruckNote").innerHTML = `From data: <b>${fn(D.msfTruck, 1)}</b>, the average ${esc(pm.label)} truckload.`;
  $("msfCarNote").innerHTML = isFinite(D.msfCar) ? `From data: <b>${fn(D.msfCar, 1)}</b>, the average ${esc(pm.label)} railcar.` : "No rail loads for this plant in the data.";
  $("localNote").innerHTML = `From data: <b>${fm(D.localTruck)}</b>, the median truckload under 60 miles. Added per ${fn(p.msfTruck, 1)} MSF when the customer has no siding.`;
  if (m) {
    const swn = S.swOverride[m.id] != null ? S.swOverride[m.id] : m.swAuto;
    if (document.activeElement !== $("swLane")) $("swLane").value = swn;
    $("swNote").innerHTML = `${esc(m.name)}: ${m.railBasis === "history" ? `rail history exists, so the switch cost is already in the rate (default 0)` : `default ${m.swAuto} (whether the railroad reaches the city is assumed. Confirm with the client)`}.`;
  }
}

/* ---------------------------------------------------------------- render: method */
function renderMethod() {
  const pm = PM(), p = params(), vis = visibleMarkets(), r = S.report;
  const cnt = b => vis.filter(m => m.basis === b).length;
  const bf = pm.baseFit, rf = pm.railFit;
  const railHist = vis.filter(m => m.railBasis === "history");
  const quotesN = pm.truck.filter(x => x.kind === "quote").length, shipsN = pm.truck.filter(x => x.kind === "shipment").length;
  $("method").innerHTML = `
  <div class="panel"><h2>Truck: cost per load</h2>
    <div class="formula">Freight cost = Base + FSC ($/mi) × miles + Tarp</div>
    <p>The client's file splits every load into those three parts. Base rates hold fairly steady, but the fuel surcharge moves with diesel. So the site keeps each lane's base rate and applies <b>one current fuel surcharge</b> (${fm(p.fsc, 2)}/mi) and tarp (${fm(p.tarp)}) to every lane. You can change both on the Assumptions page.</p>
    <p>Each lane's base rate comes from the best data available:</p>
    <ol style="padding-left:18px;margin:0 0 10px">
      <li><b>Carrier rate quotes</b> to that market (median across carriers). These are current prices.</li>
      <li>Otherwise, <b>loads actually shipped</b> there (median base).</li>
      <li>Otherwise, an <b>estimate</b> from the plant-wide line below × a regional adjustment.</li>
    </ol>
    <dl class="stat"><dt>Markets shown (${esc(S.region)})</dt><dd>${vis.length}</dd><dt>Priced from quotes</dt><dd>${cnt("quote")}</dd><dt>Priced from shipments</dt><dd>${cnt("shipment")}</dd><dt>Estimated</dt><dd>${cnt("model")}</dd></dl>
  </div>
  <div class="panel"><h2>Estimating lanes with no data</h2>
    <div class="formula">Base ≈ ${fm(bf.a)} + ${fm(bf.b, 3)} × miles</div>
    <p>Fitted to ${plural(bf.n, "destination")} ${esc(pm.label)} trucked to (100+ miles, weighted by loads). Quotes and shipments are both included.</p>
    <dl class="stat"><dt>R²</dt><dd>${bf.r2.toFixed(2)}</dd><dt>Average error per destination</dt><dd>${pct(bf.mape)}</dd></dl>
    <p><b>Regional adjustment:</b> lanes within ${C.regionalRadiusMiles} miles of the market are compared with the line. If they run 10% above it (e.g. few return loads), the estimate is raised 10%.</p>
    <p><b>Miles:</b> taken from the rate data where it exists. Elsewhere it's straight-line distance × ${isFinite(pm.circ) ? pm.circ.toFixed(2) : "—"}, the median road-to-straight-line ratio on ${esc(pm.label)}'s lanes.</p>
  </div>
  <div class="panel"><h2>Rail</h2>
    ${rf ? `<div class="formula">Cost per car ≈ ${fm(rf.a)} + ${fm(rf.b, 3)} × miles</div>
    <p>Fitted to ${plural(rf.n, "rail lane")} on ${esc(pm.railroad)} from every plant. This fit is rough (R² ${rf.r2.toFixed(2)}, average error ${pct(rf.mape)}). Where ${esc(pm.label)} has actually shipped railcars to a market, the median actual cost per car is used instead.</p>
    <p>${railHist.length ? `Rail history in this region: ${railHist.map(m => `${esc(m.name)} (${plural(m.railN, "car")}, ${fm(m.railCar)}/car)`).join("; ")}.` : "No rail history in this region."}</p>
    <p>Switch charges (${fm(p.swCharge)} per switch) are added for cities the railroad is assumed not to reach directly. Both the charge and the city list are placeholders.</p>`
      : `<p>${esc(pm.label)} has no rail shipments in this data file, so rail isn't shown.</p>`}
  </div>
  <div class="panel"><h2>Delivered price</h2>
    <div class="formula">Break-even delivered price = mill net + freight per MSF</div>
    <p>Freight per MSF = cost per truck (or railcar) × number needed for the order ÷ order MSF. Trucks and cars are rounded up. One truck ≈ ${fn(p.msfTruck, 1)} MSF and one railcar ≈ ${fn(p.msfCar, 1)} MSF.</p>
    <p>If the customer has no rail siding, rail also pays a local truck from the rail yard for every ${fn(p.msfTruck, 1)} MSF.</p>
  </div>
  <div class="panel"><h2>Data in use</h2>
    <dl class="stat"><dt>File</dt><dd>${esc(S.source.name)}</dd><dt>Rows used (all plants)</dt><dd>${fn(r.used)}</dd><dt>Dates</dt><dd>${range(r.dateMin, r.dateMax)}</dd>
      <dt>${esc(pm.label)} truck shipments</dt><dd>${fn(shipsN)}</dd><dt>${esc(pm.label)} truck rate quotes</dt><dd>${fn(quotesN)}</dd><dt>${esc(pm.label)} railcars</dt><dd>${fn(pm.rail.length)}</dd></dl>
    <p class="note">A row with no Ship-To Name and no square footage counts as a rate quote. Quotes are listed once per ZIP code, so each carrier's quotes are reduced to one median rate per market.</p>
  </div>
  <div class="panel"><h2>Known limitations</h2><ul>
    <li>Markets group every destination within ${C.marketRadiusMiles} miles of the market centre (e.g. Olathe → Kansas City). Edit the list in <code>config.js</code>.</li>
    <li>The rail switch charge and which cities each railroad serves are assumptions. Confirm them with the client.</li>
    <li>Some carrier quotes cover far more ZIP codes than others. Medians stop that from skewing the results.</li>
    <li>${fn(r.dupes)} rows are exact duplicates. They're kept because they're probably separate loads.</li>
    <li>Metro populations are approximate (2020 Census) and only a rough demand signal.</li>
    <li><b>Confidential:</b> <code>rates.csv</code> holds carrier names and rates. Anyone who can open the site can download it. Keep the site behind university login or limit who gets the link.</li>
  </ul></div>`;
}

/* ---------------------------------------------------------------- render: update data */
function reportSummary(r, title) {
  const plants = Object.entries(r.byPlant).sort((a, b) => (b[1].truck + b[1].rail) - (a[1].truck + a[1].rail));
  const skipped = Object.entries(r.skipped);
  return `${title ? `<h3>${title}</h3>` : ""}<dl class="kv"><dt>Rows used</dt><dd><b class="num">${fn(r.used)}</b></dd><dt>Dates</dt><dd>${range(r.dateMin, r.dateMax)}</dd>
    ${skipped.length ? `<dt>Left out</dt><dd>${skipped.map(([k, v]) => `${fn(v)} · ${esc(k)}`).join("<br>")}</dd>` : ""}</dl>
    <div class="table-wrap"><table class="mini"><thead><tr><th class="l">Plant</th><th>Truck shipments</th><th>Truck quotes</th><th>Railcars</th></tr></thead><tbody>
    ${plants.map(([p, v]) => { return `<tr><td class="l">${esc(C.plants[p] ? C.plants[p].label : p)}${C.plants[p] ? "" : " ⚠"}</td><td>${fn(v.truck - v.quotes)}</td><td>${fn(v.quotes)}</td><td>${fn(v.rail)}</td></tr>`; }).join("")}
    </tbody></table></div>`;
}
function renderDataView() {
  const s = S.source, r = S.report;
  $("currentSource").innerHTML = !s ? `<h2>Currently using</h2><p>No data loaded yet. Upload a CSV to start.</p>` : `<h2>Currently using</h2>
    <dl class="kv"><dt>File</dt><dd><b>${esc(s.name)}</b></dd>
    <dt>Source</dt><dd>${s.type === "upload" ? `Uploaded in this browser on ${fd(s.savedAt)}` : `Server file${s.modified ? ` (updated ${fd(s.modified)})` : ""}`}</dd></dl>
    ${reportSummary(r)}
    ${r.warnings.length ? `<div class="msg warn"><b>Notes</b><ul>${r.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
    <div class="btns"><button class="btn ghost" id="dlBtn">Download as rates.csv</button>${s.type === "upload" ? `<button class="btn ghost" id="revertBtn">Switch back to server file</button>` : ""}</div>`;
  if ($("dlBtn")) $("dlBtn").onclick = () => download(S.text, "rates.csv");
  if ($("revertBtn")) $("revertBtn").onclick = revert;

  $("colTable").innerHTML = `<thead><tr><th>Column</th><th>Needed?</th><th>Used for</th></tr></thead><tbody>` + [
    ["plant", "Origin plant (matched to config.js)"], ["mode", "TL = truck, RAIL = rail, CPU = customer pickup (left out)"], ["carrier", "Carrier comparison"],
    ["city", "Destination city"], ["state", "Destination state (full name or code; common misspellings fixed)"], ["zip", "Places a city on the map when its name isn't recognised"],
    ["miles", "Road miles"], ["base", "Line-haul base rate per load"], ["fsc", "Fuel surcharge per mile"], ["tarp", "Tarping charge per load"], ["total", "Total freight cost per load"],
    ["date", "Date ranges and the current fuel surcharge"], ["customer", "Blank = rate quote, filled = shipment"], ["sqft", "MSF per truck / railcar (÷ 1,000)"], ["weight", "Not used yet"]
  ].map(([k, u]) => `<tr><td>${esc(M.COLUMNS[k].label)}</td><td>${M.COLUMNS[k].req ? "Required" : "Optional"}</td><td>${esc(u)}</td></tr>`).join("") + `</tbody>`;
}

function download(text, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

async function handleFile(file) {
  const out = $("uploadResult");
  if (!file) return;
  if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") { out.innerHTML = `<div class="msg err"><b>${esc(file.name)}</b> isn't a CSV. In Excel, use File › Save As › CSV (Comma delimited), then upload that file.</div>`; return; }
  out.innerHTML = `<p class="note">Reading ${esc(file.name)}…</p>`;
  try {
    const text = M.decodeBytes(await file.arrayBuffer());
    const { records, report } = M.ingest(text);
    if (report.fatal) { out.innerHTML = `<div class="msg err"><b>This file can't be used.</b> ${esc(report.fatal)}</div>`; return; }
    if (!records.length) { out.innerHTML = `<div class="msg err"><b>No usable rows.</b> The columns were found, but every row was left out.</div>${reportSummary(report)}`; return; }
    S.pending = { text, name: file.name };
    const cur = S.report;
    let cmp = "";
    if (cur) {
      const d = report.used - cur.used;
      cmp = `<p class="mini">Compared with the current data: ${d >= 0 ? "+" : "−"}${fn(Math.abs(d))} rows${report.dateMax && cur.dateMax ? `, data now runs to <b>${fd(report.dateMax)}</b> (was ${fd(cur.dateMax)})` : ""}.</p>`;
    }
    const noDuke = !report.byPlant[C.defaultPlant];
    out.innerHTML = `<div class="msg ok"><b>${esc(file.name)} looks good.</b> Check the summary, then click <b>Use this file</b>.</div>
      ${cmp}${reportSummary(report, "What's in it")}
      ${noDuke ? `<div class="msg warn">There are no ${esc(C.defaultPlant)} rows in this file.</div>` : ""}
      ${report.warnings.length ? `<div class="msg warn"><b>Notes</b><ul>${report.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
      <div class="btns"><button class="btn" id="useBtn">Use this file</button><button class="btn ghost" id="cancelBtn">Cancel</button></div>`;
    $("useBtn").onclick = applyPending;
    $("cancelBtn").onclick = () => { S.pending = null; out.innerHTML = ""; $("file").value = ""; };
  } catch (e) {
    out.innerHTML = `<div class="msg err"><b>Couldn't read the file.</b> ${esc(e.message)}</div>`;
  }
}
async function applyPending() {
  const pnd = S.pending; if (!pnd) return;
  const out = $("uploadResult");
  try {
    useText(pnd.text, { type: "upload", name: pnd.name, savedAt: new Date() });
    let saved = true;
    try { await idbPut("upload", { text: pnd.text, name: pnd.name, savedAt: Date.now() }); } catch (e) { saved = false; }
    S.pending = null; $("file").value = ""; banner("");
    renderAll();
    out.innerHTML = `<div class="msg ok"><b>Now using ${esc(pnd.name)}.</b> ${saved ? "It's saved in this browser and will load next time you open the site here." : "This browser wouldn't let the site save it (private window?), so it's only in use until you close the tab."} To make it the default for everyone, download it and replace <code>rates.csv</code> on the server (steps below).</div>`;
  } catch (e) { out.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}
async function revert() {
  try {
    const f = await fetchServerFile();
    await idbDel("upload");
    useText(f.text, f.source); banner(""); renderAll();
    $("uploadResult").innerHTML = `<div class="msg ok">Switched back to the server's <code>${esc(C.dataFile)}</code>.</div>`;
  } catch (e) {
    $("uploadResult").innerHTML = `<div class="msg err">Couldn't load the server file (${esc(e.message)}). Kept the uploaded file.</div>`;
  }
}

/* ---------------------------------------------------------------- routing + events */
const VIEWS = ["quote", "carriers", "ranking", "assumptions", "method", "data"];
function route() {
  const v = (location.hash || "#quote").slice(1);
  S.view = VIEWS.includes(v) ? v : "quote";
  for (const id of VIEWS) $("view-" + id).hidden = id !== S.view;
  document.querySelectorAll(".nav a").forEach(a => { if (a.dataset.view === S.view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  document.title = `${$("view-" + S.view).dataset.title} · Duke Freight Map`;
  $("controls").classList.toggle("hide", S.view === "data");
  $("sidebar").classList.remove("open"); $("menuBtn").setAttribute("aria-expanded", "false");
}

function wire() {
  addEventListener("hashchange", () => { route(); renderAll(); window.scrollTo(0, 0); });
  $("menuBtn").addEventListener("click", () => { const o = $("sidebar").classList.toggle("open"); $("menuBtn").setAttribute("aria-expanded", o); });
  $("plant").addEventListener("change", e => { const name = (market() || {}).name; S.plant = e.target.value; const m = PM().markets.find(x => x.name === name); S.marketId = m ? m.id : null; S.showEst = null; renderAll(); });
  $("region").addEventListener("change", e => { S.region = e.target.value; renderAll(); });
  $("dest").addEventListener("change", e => { S.marketId = e.target.value; S.showEst = null; renderAll(); });
  $("order").addEventListener("input", e => { const v = parseFloat(e.target.value); if (v > 0) { S.order = v; renderAll(); } });
  for (const f of AFIELDS) $(f).addEventListener("input", e => { const v = parseFloat(e.target.value); if (isFinite(v)) S.A[f] = v; else delete S.A[f]; renderAll(); });
  $("noSiding").addEventListener("change", e => { S.A.noSiding = e.target.checked; renderAll(); });
  $("swLane").addEventListener("input", e => { const m = market(); if (!m) return; const v = parseInt(e.target.value, 10); if (v >= 0) S.swOverride[m.id] = v; else delete S.swOverride[m.id]; renderAll(); });
  $("resetAssump").addEventListener("click", () => { S.A = {}; S.swOverride = {}; renderAll(); });
  document.querySelectorAll("#rank th").forEach(th => th.addEventListener("click", () => { const k = th.dataset.k === "cheaper" ? "cheaper" : th.dataset.k; S.sort = { k, dir: S.sort.k === k ? -S.sort.dir : (k === "pop" ? -1 : 1) }; renderRanking(); }));
  const openRow = tr => { if (!tr || !tr.dataset.id) return; S.marketId = tr.dataset.id; location.hash = "#quote"; };
  $("rank").tBodies[0].addEventListener("click", e => openRow(e.target.closest("tr")));
  $("rank").tBodies[0].addEventListener("keydown", e => { if (e.key === "Enter") openRow(e.target.closest("tr")); });
  const drop = $("drop");
  $("file").addEventListener("change", e => handleFile(e.target.files[0]));
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => handleFile(e.dataTransfer.files[0]));
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (S.view === "quote" && S.report) drawMap(); }, 150); });
}

boot();
})();
