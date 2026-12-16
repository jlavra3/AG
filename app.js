/* ============================================================================
   DUKE FREIGHT MAP v2 — page logic. The data file is loaded in the page each
   visit and never saved. See model.js for the freight math and routing.js for
   the estimated map routes.
   ========================================================================== */
(function () {
"use strict";
const M = window.Model, C = window.CONFIG, RT = window.Routing;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fm = (v, d = 0) => !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fn = (v, d = 0) => !isFinite(v) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fd = d => d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const fdShort = d => d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
const range = (a, b) => !a ? "—" : (a.getFullYear() === b.getFullYear() ? `${fdShort(a)} – ${fd(b)}` : `${fd(a)} – ${fd(b)}`);
const pct = v => isFinite(v) ? Math.round(v * 100) + "%" : "—";
const plural = (n, w, pl) => `${fn(n)} ${n === 1 ? w : (pl || w + "s")}`;
const icon = (id, cls = "") => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

/* ---------------------------------------------------------------- state */
const S = {
  records: [], report: null, source: null, pm: {},
  plant: null, region: C.defaultRegion, marketId: null, order: 500, fit: "lane",
  A: {}, swOverride: {}, sort: { k: "best", dir: 1 }, showEst: null, view: "quote", pending: null
};
// Settings (not data) are remembered in this browser.
const PREF = "dukeFreightMap.v2.prefs";
function loadPrefs() { try { const p = JSON.parse(localStorage.getItem(PREF) || "{}"); Object.assign(S, { plant: p.plant || null, region: p.region || C.defaultRegion, marketId: p.marketId || null, order: p.order || 500, fit: p.fit || "lane", cmpName: p.cmpName || null, A: p.A || {}, swOverride: p.swOverride || {} }); } catch (e) {} }
function savePrefs() { try { localStorage.setItem(PREF, JSON.stringify({ plant: S.plant, region: S.region, marketId: S.marketId, order: S.order, fit: S.fit, cmpName: S.cmpName, A: S.A, swOverride: S.swOverride })); } catch (e) {} }

/* ---------------------------------------------------------------- data */
function useText(text, source) {
  const { records, report } = M.ingest(text);
  if (report.fatal) throw new Error(report.fatal);
  if (!records.length) throw new Error("The columns were found, but every row was left out.");
  S.records = records; S.report = report; S.source = source; S.pm = {};
  const plants = plantList();
  if (!S.plant || !plants.includes(S.plant)) S.plant = plants.includes(C.defaultPlant) ? C.defaultPlant : plants[0];
}
function unload() { S.records = []; S.report = null; S.source = null; S.pm = {}; S.pending = null; route(); renderAll(); }
function plantList() {
  const have = Object.keys(S.report ? S.report.byPlant : {});
  const order = Object.keys(C.plants);
  return have.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
}
function PM() { if (!S.pm[S.plant]) S.pm[S.plant] = M.buildPlant(S.records, S.plant); return S.pm[S.plant]; }

function applyBrand() {
  const B = C.brand || {}, col = B.colors || {}, root = document.documentElement.style;
  const map = { primary: "--brand-primary", onPrimary: "--brand-on-primary", accent: "--brand-accent", button: "--brand-button", onButton: "--brand-on-button" };
  for (const k in map) if (col[k]) root.setProperty(map[k], col[k]);
  if (B.name) { $("wordmark").textContent = B.name; $("logo").alt = B.name; }
  const files = (B.logos || []).slice(), img = $("logo");
  const next = () => { const f = files.shift(); if (!f) return; img.onerror = next; img.onload = () => { img.hidden = false; $("wordmark").hidden = true; }; img.src = f; };
  next();
}

function boot() { applyBrand(); loadPrefs(); $("order").value = S.order; wire(); renderColTables(); route(); renderAll(); }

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
    truckMpd: Math.max(50, pick("truckMpd", dflt("truckMilesPerDay", 500))),
    railMpd: Math.max(50, pick("railMpd", dflt("railMilesPerDay", 250))),
    railDays: Math.max(0, pick("railDays", dflt("railTerminalDays", 2))),
    noSiding: !!A.noSiding,
    swOverride: S.swOverride
  };
}

/* ---------------------------------------------------------------- markets + routes */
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
function routes(m) {
  const pm = PM();
  if (!pm.origin || !RT) return { road: null, rail: null };
  return { road: RT.estimate("road", pm.origin, m.ll) };
}
// rail paths for the map: one per switching route (cheapest first), through the switching city when known
function railPaths(m) {
  const pm = PM(); if (!pm.origin || !RT || !pm.railroad) return [];
  const list = m.railRoutes && m.railRoutes.length ? m.railRoutes.slice(0, 3) : [null];
  return list.map((r, i) => {
    let path = null;
    if (r && r.viaLL) { const a = RT.estimate("rail", pm.origin, r.viaLL), b = RT.estimate("rail", r.viaLL, m.ll); if (a && b) path = { pts: a.pts.concat(b.pts.slice(1)), miles: a.miles + b.miles, offNetStart: a.offNetStart }; }
    if (!path) path = RT.estimate("rail", pm.origin, m.ll);
    return path ? { ...path, route: r, primary: i === 0 } : null;
  }).filter(Boolean);
}
function via(r) { const s = RT ? RT.summary(r) : []; return s.length ? s.map(x => x.name).join(" → ") : ""; }

/* everything the quote page shows, in one place (also used for Copy summary) */
function laneFacts(m) {
  const pm = PM(), p = params(), q = M.quote(pm, m, p), rt = routes(m);
  const truckDays = Math.max(1, Math.ceil(m.mi / p.truckMpd));
  const rails = railPaths(m);
  const railMiles = isFinite(m.railMi) ? m.railMi : rails.length ? rails[0].miles : m.mi * 1.15;
  const railDays = Math.max(1, Math.ceil(p.railDays + railMiles / p.railMpd));
  const hasRail = isFinite(q.rMsf);
  const cars = M.carriersForLane(pm, m).filter(c => !c.est).map(c => ({ ...c, tot: c.base * (1 + p.baseChg) + p.fsc * m.mi + p.tarp })).sort((a, b) => a.tot - b.tot);
  let rLo = NaN, rHi = NaN;
  if (hasRail) {
    if (m.railBasis === "history") { const t = m.railRows.map(r => r.total * (1 + p.railChg) + q.swn * p.swCharge); rLo = Math.min(...t); rHi = Math.max(...t); }
    else { const e = Math.max(.15, pm.railFit.mape || .2); rLo = q.perCar * (1 - e); rHi = q.perCar * (1 + e); }
  }
  return { pm, p, q, rt, rails, truckDays, railDays, railMiles, hasRail, cars, rLo, rHi };
}

/* ---------------------------------------------------------------- render: shell */
function renderAll() {
  const has = !!S.report;
  document.body.classList.toggle("no-data", !has);
  if (!has) { $("welcomeResult").innerHTML = $("welcomeResult").innerHTML; return; }
  renderControls();
  const v = S.view;
  if (v === "quote") renderQuote();
  else if (v === "explore") renderExplore();
  else if (v === "compare") renderCompare();
  else if (v === "carriers") renderCarriers();
  else if (v === "ranking") renderRanking();
  else if (v === "assumptions") renderAssumptions();
  else if (v === "about") renderAbout();
  else if (v === "data") renderDataView();
  savePrefs();
}

function renderControls() {
  const ps = plantList();
  $("plant").innerHTML = ps.map(p => `<option value="${esc(p)}"${p === S.plant ? " selected" : ""}>${esc(C.plants[p] ? C.plants[p].label : p)}</option>`).join("");
  $("region").innerHTML = Object.keys(C.regions).map(r => `<button type="button" role="radio" aria-checked="${r === S.region}" data-region="${esc(r)}">${esc(r)}</button>`).join("");
  const m = market(), vis = visibleMarkets();
  const groups = [["Proposal target markets", vis.filter(x => x.key)], ["Priced from rate data", vis.filter(x => !x.key && x.basis !== "model")], ["Estimated (no rate data)", vis.filter(x => !x.key && x.basis === "model")]];
  $("dest").innerHTML = groups.filter(g => g[1].length).map(([lab, list]) => `<optgroup label="${lab}">${list.sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(x.id)}"${m && x.id === m.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`).join("");
  const p = params();
  const s = S.source, r = S.report;
  $("sourceBox").innerHTML = `<b>${esc(s.name)}</b>${fn(r.used)} rows · ${range(r.dateMin, r.dateMax)}<br>Change file`;
  $("sourceBox").title = "Data file loaded in this page. Click to load a different file.";
}

/* ---------------------------------------------------------------- render: lane quote */
function laneTitle(m) { return `${PM().label} → ${m.name}`; }

function renderQuote() {
  const m = market();
  if (!m) { $("laneName").textContent = "No destinations in this region"; $("verdict").innerHTML = ""; $("compare").innerHTML = ""; return; }
  const F = laneFacts(m), { pm, p, q, rt } = F, rr = pm.railroad;
  $("laneName").textContent = laneTitle(m);
  const facts = [];
  if (m.key) facts.push(`<span class="fact key">Proposal target market</span>`);
  facts.push(`<span class="fact${m.miSource === "est" ? " est" : ""}"><b>${fn(m.mi)}</b> road miles${m.miSource === "est" ? " (estimated)" : ""}</span>`);
  if (m.pop) facts.push(`<span class="fact">Metro population <b>${m.pop} M</b></span>`);
  if (m.basis !== "model" && m.firstDate) facts.push(`<span class="fact">Lane data ${range(m.firstDate, m.lastDate)}</span>`);
  $("laneChips").innerHTML = facts.join("");

  const { t: lowT, r: lowR } = lowestMsf(m, F);
  // ---- verdict: the answer in one sentence
  const best = q.cheaper, hasR = F.hasRail, diff = hasR ? Math.abs(q.tMsf - q.rMsf) : NaN;
  const bestName = best === "rail" ? "Rail" : "Truck", other = best === "rail" ? "truck" : "rail";
  const dayGap = hasR ? F.railDays - F.truckDays : 0;
  const speed = !hasR || dayGap === 0 ? "" : dayGap > 0 ? ` Truck is about ${plural(dayGap, "day")} faster.` : ` Rail is about ${plural(-dayGap, "day")} faster.`;
  $("verdict").innerHTML = `
    <div class="vicon">${icon(best === "rail" && hasR ? "i-train" : "i-truck")}</div>
    <div>
      <div class="vmain">${hasR ? `${bestName} is cheaper by ${fm(diff, 2)} per MSF` : `Truck only: ${fm(q.tMsf, 2)} per MSF`}</div>
      <div class="vsub">${hasR ? `That's <b>${pct(diff / Math.max(q.tMsf, q.rMsf))} less</b> than ${other}.` : `${esc(pm.label)} has no rail shipments in the data, so rail can't be priced.`}${speed}</div>
      <div class="vnote">Based on <b>median</b> rates: the typical price across carriers and rates, not the lowest quote.${isFinite(lowT) ? ` Lowest truck quote: ${fm(lowT, 2)}/MSF.` : ""}${hasR && isFinite(lowR) ? ` Lowest rail rate: ${fm(lowR, 2)}/MSF.` : ""}</div>
      ${hasR && m.railBasis === "model" ? `<div class="vwarn">The rail figure is a rough estimate: no ${esc(rr)} cars went to this market in the data. Check rail before quoting.</div>` : ""}
    </div>
    <div class="vkpi"><div class="k">Break-even delivered price</div><div class="v">${fm(q.breakEven, 2)}<small> /MSF</small></div><div class="k">at a ${fm(p.millNet, 2)}/MSF mill net</div></div>`;

  // ---- truck vs rail, row by row
  const tw = best === "truck" && hasR ? " win" : "", rw = best === "rail" && hasR ? " win" : "";
  const NA = `<td class="na${rw}">—</td>`;
  const railCell = (html, extra = "") => hasR ? `<td class="${rw.trim()} ${extra}">${html}</td>` : NA;
  const maxMsf = Math.max(q.tMsf, hasR ? q.rMsf : 0);
  const tParts = [["Base", q.perTruck.base, "var(--truck)"], ["Fuel surcharge", q.perTruck.fsc, "var(--fuel)"], ["Tarp", q.perTruck.tarp, "var(--tarp)"]];
  const railRate = hasR ? q.perCar - q.swn * p.swCharge : NaN;
  const rParts = hasR ? [["Rail freight", railRate * q.cars, "var(--rail)"], ["Switches", q.swn * p.swCharge * q.cars, "var(--fuel)"], ["Last-mile trucks", q.last, "var(--tarp)"]] : [];
  // parts as $/MSF of the order: truck = per-load parts × trucks ÷ Q; rail = car parts × cars ÷ Q, last mile ÷ Q
  const tMsfParts = tParts.map(([n, v, c]) => [n, v * q.trucks / p.order, c]);
  const rMsfParts = rParts.map(([n, v, c]) => [n, v / p.order, c]);
  const obar = (parts, est) => `<div class="obar${est ? " est" : ""}" aria-hidden="true">${parts.filter(x => x[1] > 0).map(([n, v, c]) => `<div style="width:${(v / maxMsf * 100).toFixed(2)}%;background:${c}" title="${n}: ${fm(v, 2)}/MSF"></div>`).join("")}</div>`;
  const plist = parts => `<div class="parts">${parts.map(([n, v, c]) => `<span><i style="background:${c}"></i>${n}<b>${fm(v, 2)}</b></span>`).join("")}</div>`;
  const medSub = (basisKind, low, est) => est ? `<span class="sub">estimate (no rates for this lane)</span>` : `<span class="sub"><b class="med">Median</b> of ${basisKind}${isFinite(low) ? ` · lowest ${fm(low, 2)}` : ""}</span>`;
  const srcT = m.basis === "model" ? `<span class="src model">Estimate</span><span class="sub">No rate data for this lane</span>` : `<span class="src ${basisClass(m.basis)}">${m.basis === "quote" ? "Carrier quotes" : "Loads shipped"}</span><span class="sub">${basisText(m)}${m.firstDate ? " · " + range(m.firstDate, m.lastDate) : ""}</span>`;
  const srcR = m.railBasis === "history" ? `<span class="src ship">Cars shipped</span><span class="sub">${plural(m.railN, "car")} to this market</span>` : `<span class="src model">Rough estimate</span><span class="sub">${esc(rr || "")} cost line, R² ${pm.railFit ? pm.railFit.r2.toFixed(2) : "—"}</span>`;
  const rows = [
    ["Freight cost per MSF", `<span class="big">${fm(q.tMsf, 2)}<small> /MSF</small></span>${medSub(m.basis === "quote" ? plural(m.laneCarriers.filter(c => c.source === "quote").length, "carrier quote") : plural(m.ships.length, "load") + " shipped", lowT, m.basis === "model")}`, `<span class="big">${fm(q.rMsf, 2)}<small> /MSF</small></span>${medSub(plural(m.railN, "rail rate"), lowR, m.railBasis === "model")}`, hasR ? `<b>${bestName} saves ${fm(diff, 2)}</b> per MSF (${pct(diff / Math.max(q.tMsf, q.rMsf))} less)` : ""],
    ["Cost breakdown per MSF", `${obar(tMsfParts, m.basis === "model")}${plist(tMsfParts.map(([n, v, c]) => [n === "Fuel surcharge" ? `Fuel surcharge (${fm(p.fsc, 2)}/mi)` : n, v, c]))}`, `${obar(rMsfParts, m.railBasis === "model")}${plist(rMsfParts.map(([n, v, c]) => [n === "Switches" ? `Switches (${q.swn} × ${fm(p.swCharge)}/car)` : n === "Last-mile trucks" ? `Last mile${p.noSiding ? "" : " (customer has siding)"}` : n, v, c]))}`, "Bars use the same $/MSF scale."],
    ["Cost per load", `${fm(q.perTruck.total)}<span class="sub">per truckload</span>`, `${fm(q.perCar)}<span class="sub">per railcar${q.swn ? ", incl. switches" : ""}</span>`, hasR ? `A railcar carries about ${fn(p.msfCar / p.msfTruck, 1)}× a truck` : ""],
    ["Loads needed", `${plural(q.trucks, "truck")}<span class="sub">${fn(p.msfTruck, 1)} MSF each</span>`, `${plural(q.cars, "railcar")}<span class="sub">${fn(p.msfCar, 1)} MSF each${p.noSiding ? ` + ${plural(q.trucks, "local truck")}` : ""}</span>`, ""],
    ["Break-even delivered price", `${fm(p.millNet + q.tMsf, 2)}<span class="sub">per MSF</span>`, `${fm(p.millNet + q.rMsf, 2)}<span class="sub">per MSF</span>`, `For a ${fm(p.millNet, 2)}/MSF mill net`],
    ["Distance", `${fn(m.mi)} mi<span class="sub">${m.miSource === "est" ? "road miles, estimated" : "road miles from rate data"}</span>`, isFinite(m.railMi) ? `${fn(m.railMi)} mi<span class="sub">rail miles from rate data</span>` : `~${fn(F.railMiles)} mi<span class="sub">rail corridor, mapped estimate</span>`, ""],
    ["Transit time", `~${plural(F.truckDays, "day")}<span class="sub">at ${fn(p.truckMpd)} mi/day</span>`, `~${plural(F.railDays, "day")}<span class="sub">assumed: ${fn(p.railDays, p.railDays % 1 ? 1 : 0)} terminal days + ${fn(p.railMpd)} mi/day</span>`, hasR && dayGap ? `<b>${dayGap > 0 ? "Truck" : "Rail"} ~${plural(Math.abs(dayGap), "day")} faster</b>` : ""],
    ["Priced from", srcT, srcR, ""],
    [m.railRoutes && m.railRoutes.length ? "Price range & rail routes" : "Price range", `${fm(truckMsf(F, q.lo), 2)} – ${fm(truckMsf(F, q.hi), 2)}<span class="sub">per MSF, ${m.laneCarriers.length >= 2 ? "across carriers on this lane" : "likely range"} (${fm(q.lo)} – ${fm(q.hi)} per load)</span>`, railRouteCell(m, F), m.railRoutes && m.railRoutes.length > 1 ? `<b>${esc(routeName(m.railRoutes[0]))}</b> is the cheapest switch route` : ""],
    ["", `<div class="cell-actions"><a class="btn ghost small" href="#carriers">Compare ${m.laneCarriers.length ? plural(m.laneCarriers.length, "carrier") : "carriers"} ${icon("i-arrow")}</a></div>`, `<div class="cell-actions"><a class="btn ghost small" href="#assumptions">Rail assumptions ${icon("i-arrow")}</a></div>`, ""]
  ];
  $("compare").innerHTML = `<colgroup><col class="lab"><col><col><col class="diff"></colgroup>
    <thead><tr><th></th>
      <th class="${tw.trim()}" scope="col"><div class="mode truck"><span class="ic">${icon("i-truck")}</span><div><div class="nm">Truck</div><div class="eq">53′ flatbed · full truckload</div></div>${tw ? `<span class="pill win">${icon("i-check")}Lower cost</span>` : ""}</div></th>
      <th class="${rw.trim()}" scope="col"><div class="mode rail"><span class="ic">${icon("i-train")}</span><div><div class="nm">Rail</div><div class="eq">${hasR ? esc(rr) + " · boxcar" : "No rail option for this plant"}</div></div>${rw ? `<span class="pill win">${icon("i-check")}Lower cost</span>` : ""}</div></th>
      <th class="dh" scope="col">Difference</th></tr></thead>
    <tbody>${rows.map(([lab, t, r, d], i) => `<tr${i === rows.length - 1 ? ' class="acts"' : ""}><th scope="row">${lab}</th><td class="${tw.trim()}">${t}</td>${hasR ? `<td class="${rw.trim()}">${r}</td>` : (i === 0 ? `<td class="na" rowspan="${rows.length}">${esc(pm.label)} has no rail shipments in this data file, so rail can't be priced.</td>` : "")}<td class="d">${d}</td></tr>`).join("")}</tbody>`;
  $("cmpNote").textContent = hasR ? "The cheaper option is highlighted. Estimates from the loaded rate data; actual rates vary by carrier and timing." : "Estimates from the loaded rate data.";

  // ---- routes beside the map
  const vR = via(rt.road);
  $("routeNotes").innerHTML = (rt.road ? `<div class="rn"><span class="sw"></span><div><b>Truck route (est.)</b> ≈ ${fn(rt.road.miles)} mi${vR ? `<span class="via">via ${esc(vR)}</span>` : ""}</div></div>` : "") +
    (hasR ? F.rails.map(r => `<div class="rn"><span class="sw rail${r.primary ? "" : " alt"}"></span><div><b>Rail${r.route ? " " + esc(routeName(r.route)) : ""} (est.)</b> ≈ ${fn(r.miles)} mi mapped${r.route ? ` · ${fm(railMsf(F, r.route.car * (1 + p.railChg) + q.swn * p.swCharge), 2)}/MSF` : ""}<span class="via">along main-line track${r.offNetStart > 5 ? `; nearest main line is ${fn(r.offNetStart)} mi from the plant` : ""}</span></div></div>`).join("") : "") +
    `<p class="note">Drawn from the Interstate/US-highway and main-line rail networks for the map only. Costs use the road miles in the rate data.</p>`;

  renderQuoteDetails(m, F);
  drawMap(m, F);
}

const routeName = r => r.via ? "VIA " + r.via : "Direct";
// lowest available price from the data (not used for the headline, which is the median), as $/MSF of this order
function lowestMsf(m, F) {
  const { p, q } = F;
  const t = m.basis !== "model" && m.laneCarriers.length ? truckMsf(F, Math.min(...m.laneCarriers.map(c => c.base * (1 + p.baseChg) + p.fsc * m.mi + p.tarp))) : NaN;
  const r = F.hasRail && m.railBasis === "history" && m.railRows.length ? railMsf(F, Math.min(...m.railRows.map(x => x.total)) * (1 + p.railChg) + q.swn * p.swCharge) : NaN;
  return { t, r };
}
// a price per truckload or per railcar, as $/MSF of the current order (whole loads, plus rail last mile)
const truckMsf = (F, perLoad) => perLoad * F.q.trucks / F.p.order;
const railMsf = (F, perCar) => (perCar * F.q.cars + F.q.last) / F.p.order;
// rail price for each switching route on this lane (per car and per MSF of the order)
function railRouteCell(m, F) {
  const { p, q } = F;
  if (!m.railRoutes || !m.railRoutes.length) return `${Math.round(F.rLo) !== Math.round(F.rHi) ? `${fm(railMsf(F, F.rLo), 2)} – ${fm(railMsf(F, F.rHi), 2)}` : fm(railMsf(F, F.rLo), 2)}<span class="sub">per MSF, estimated range (${fm(F.rLo)} – ${fm(F.rHi)} per railcar)</span>`;
  const rows = m.railRoutes.map((r, i) => {
    const car = r.car * (1 + p.railChg) + q.swn * p.swCharge, msf = (car * q.cars + q.last) / p.order;
    const adj = x => x * (1 + p.railChg) + q.swn * p.swCharge;
    return `<div class="rroute${i === 0 && m.railRoutes.length > 1 ? " best" : ""}"><div><b>${esc(routeName(r))}</b><span class="sub">${plural(r.n, "rate")}${r.lo !== r.hi ? ` · ${fm(railMsf(F, adj(r.lo)), 2)}–${fm(railMsf(F, adj(r.hi)), 2)}/MSF` : ""} · ${fn(r.mi)} rail mi${r.carriers && r.carriers.length ? " · " + esc(r.carriers.join(", ")) : ""}</span></div><div class="rp">${fm(msf, 2)}<span class="sub">/MSF · ${fm(car)}/car</span></div></div>`;
  }).join("");
  return `<div class="rroutes">${rows}</div>${m.railRoutes.length > 1 ? `<span class="sub">The rail price above is the median across all routes.</span>` : ""}`;
}

function renderQuoteDetails(m, F) {
  const { pm, p, q } = F, s = S.source, r = S.report;
  const groups = [
    [["Origin", pm.label], ["Destination", m.name], ["Road miles", fn(m.mi) + (m.miSource === "est" ? " (est.)" : "")]],
    [["Order", fn(p.order) + " MSF"], ["Target mill net", fm(p.millNet, 2) + "/MSF"], ["Break-even price", fm(q.breakEven, 2) + "/MSF"], ["Cheaper mode", F.hasRail ? (q.cheaper === "rail" ? "Rail" : "Truck") : "Truck (no rail)"]],
    [["Fuel surcharge", fm(p.fsc, 2) + "/mi"], ["Tarp", fm(p.tarp) + "/load"], ["Switch charge", F.hasRail ? fm(p.swCharge) + "/car" : "—"]],
    [["Data file", s.name], ["Data dates", range(r.dateMin, r.dateMax)], ["Prepared", fd(new Date())]]
  ];
  $("quoteDetails").innerHTML = groups.map(g => g.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join("")).join(`<div class="grp"></div>`);
}

function summaryText() {
  const m = market(); if (!m) return "";
  const F = laneFacts(m), { pm, p, q, rt } = F;
  const L = [];
  L.push(`Delivered freight estimate: ${laneTitle(m)}`);
  L.push(`Order: ${fn(p.order)} MSF (${plural(q.trucks, "truck")}${F.hasRail ? ` or ${plural(q.cars, "railcar")}` : ""}) · ${fn(m.mi)} road mi${m.miSource === "est" ? " (est.)" : ""}`);
  L.push("");
  L.push(`Truck: ${fm(q.tMsf, 2)}/MSF (median rate) · ${fm(q.perTruck.total)} per load · ~${plural(F.truckDays, "day")} · priced from ${m.basis === "model" ? "estimate" : basisText(m)}`);
  if (F.hasRail) L.push(`Rail (${pm.railroad}): ${fm(q.rMsf, 2)}/MSF · ${fm(q.perCar)} per car (median rate) · ~${plural(F.railDays, "day")} (assumed) · ${m.railBasis === "history" ? `from ${plural(m.railN, "car")} shipped` : "rough estimate"}`);
  if (F.hasRail && m.railRoutes && m.railRoutes.length) L.push("Rail by switch route: " + m.railRoutes.map(r => `${routeName(r)} ${fm(railMsf(F, r.car * (1 + p.railChg) + q.swn * p.swCharge), 2)}/MSF`).join("; ") + ".");
  L.push("");
  if (F.hasRail) L.push(`${q.cheaper === "rail" ? "Rail" : "Truck"} is cheaper by ${fm(Math.abs(q.tMsf - q.rMsf), 2)}/MSF (${pct(Math.abs(q.tMsf - q.rMsf) / Math.max(q.tMsf, q.rMsf))} less). Prices are median rates, not the lowest quote.`);
  L.push(`Break-even delivered price for a ${fm(p.millNet, 2)}/MSF mill net: ${fm(q.breakEven, 2)}/MSF.`);
  if (rt.road && via(rt.road)) L.push(`Estimated truck route: ${via(rt.road)}.`);
  L.push(`Data: ${S.source.name} (${range(S.report.dateMin, S.report.dateMax)}). Fuel surcharge ${fm(p.fsc, 2)}/mi. Prepared ${fd(new Date())}.`);
  return L.join("\n");
}

/* ---------------------------------------------------------------- map */
const RAD = Math.PI / 180, P0 = 29.5 * RAD, P1 = 45.5 * RAD, NN = (Math.sin(P0) + Math.sin(P1)) / 2, CC = 1 + Math.sin(P0) * (2 * NN - Math.sin(P0)), R0 = Math.sqrt(CC) / NN;
function rawAlb(l, ph) { const r = Math.sqrt(CC - 2 * NN * Math.sin(ph)) / NN; return [r * Math.sin(l * NN), R0 - r * Math.cos(l * NN)]; }
const CEN = rawAlb(-0.6 * RAD, 38.7 * RAD);
// Same projection as the state outlines (Albers USA lower 48, 975 x 610)
function proj(lat, lon) { const p = rawAlb((lon + 96) * RAD, lat * RAD); return [487.5 + 1300 * (p[0] - CEN[0]), 305 - 1300 * (p[1] - CEN[1])]; }
const ST_LABEL = { AL:[32.8,-86.8],AZ:[34.3,-111.7],AR:[34.9,-92.4],CA:[37.2,-119.5],CO:[39,-105.5],CT:[41.6,-72.7],DE:[39,-75.5],FL:[28.6,-82.4],GA:[32.7,-83.4],ID:[44.4,-114.6],IL:[40,-89.2],IN:[39.9,-86.3],IA:[42.1,-93.5],KS:[38.5,-98.4],KY:[37.5,-85.3],LA:[31,-92.4],ME:[45.4,-69.2],MD:[39.2,-76.8],MA:[42.3,-71.8],MI:[43.4,-84.7],MN:[46.3,-94.4],MS:[32.7,-89.7],MO:[38.4,-92.5],MT:[47,-109.6],NE:[41.5,-99.8],NV:[39.3,-116.6],NH:[43.7,-71.6],NJ:[40.2,-74.6],NM:[34.4,-106.1],NY:[42.9,-75.5],NC:[35.5,-79.4],ND:[47.5,-100.5],OH:[40.3,-82.8],OK:[35.6,-97.5],OR:[43.9,-120.6],PA:[40.9,-77.8],RI:[41.7,-71.5],SC:[33.9,-80.9],SD:[44.4,-100.2],TN:[35.9,-86.4],TX:[31.5,-99.3],UT:[39.3,-111.7],VT:[44,-72.7],VA:[37.5,-78.8],WA:[47.4,-120.5],WV:[38.6,-80.6],WI:[44.6,-89.9],WY:[43,-107.5] };
const SVGNS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
const pathOf = pts => pts.map((p, i) => { const [x, y] = proj(p[1], p[0]); return (i ? "L" : "M") + x.toFixed(1) + "," + y.toFixed(1); }).join("");
function pin(parent, x, y, k, fill, label, anchorRight, vb) {
  // keep the label inside the map: flip to the other side if it would run off an edge
  if (label && vb) { const tw = label.length * 8.2 * k + 13 * k; if (!anchorRight && x + tw > vb[0] + vb[2]) anchorRight = true; else if (anchorRight && x - tw < vb[0]) anchorRight = false; }
  const g = el("g", { class: "pin" }, parent), s = k;
  el("path", { d: `M${x},${y} c${-2 * s},${-6 * s} ${-9 * s},${-10 * s} ${-9 * s},${-17 * s} a${9 * s},${9 * s} 0 1 1 ${18 * s},0 c0,${7 * s} ${-7 * s},${11 * s} ${-9 * s},${17 * s}z`, fill, stroke: "var(--panel)", "stroke-width": 1.6 * s }, g);
  el("circle", { cx: x, cy: y - 17 * s, r: 3.6 * s, fill: "var(--panel)" }, g);
  if (label) el("text", { x: anchorRight ? x - 13 * s : x + 13 * s, y: y - 12 * s, "text-anchor": anchorRight ? "end" : "start", "font-size": 13 * k, "stroke-width": 4 * k }, g).textContent = label;
  return g;
}

/* ---------------- interactive maps (wheel / pinch / buttons to zoom, drag to move) ---------------- */
const MAPS = {
  quote:   { id: "map",  ar: 1.55, vb: null, def: null, key: "", wired: false },
  explore: { id: "emap", ar: 1.75, vb: null, def: null, key: "", wired: false, hover: null },
  compare: { id: "cmap", ar: 2, vb: null, def: null, key: "", wired: false }
};
function fitBox(pts, ar) {
  if (!pts.length) pts = [[0, 0], [975, 610]];
  let x0 = Math.min(...pts.map(q => q[0])), x1 = Math.max(...pts.map(q => q[0])), y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1]));
  let w = Math.max(x1 - x0, 140), h = Math.max(y1 - y0, 100);
  const padX = w * .12 + 30, padY = h * .14 + 34; x0 -= padX + (w - (x1 - x0)) / 2; y0 -= padY + (h - (y1 - y0)) / 2; w += padX * 2; h += padY * 2;
  if (w / h > ar) { const nh = w / ar; y0 -= (nh - h) / 2; h = nh; } else { const nw = h * ar; x0 -= (nw - w) / 2; w = nw; }
  return [x0, y0, w, h];
}
const curVB = st => st.vb || st.def;
function frame(st) { if (st.raf) return; st.raf = requestAnimationFrame(() => { st.raf = 0; if (st.redraw) st.redraw(); }); }
function zoomAt(st, p, f) {
  const v = curVB(st); if (!v) return;
  const w = Math.min(1500, Math.max(45, v[2] * f)); f = w / v[2];
  st.vb = [p[0] - (p[0] - v[0]) * f, p[1] - (p[1] - v[1]) * f, w, v[3] * f];
  frame(st);
}
function panBy(st, dx, dy) {
  const v = curVB(st); let x = v[0] + dx, y = v[1] + dy;
  const cx = Math.min(1100, Math.max(-125, x + v[2] / 2)), cy = Math.min(720, Math.max(-110, y + v[3] / 2)); // keep the US in reach
  st.vb = [cx - v[2] / 2, cy - v[3] / 2, v[2], v[3]]; frame(st);
}
function wireMap(st) {
  if (st.wired) return; st.wired = true;
  const svg = $(st.id), wrap = svg.parentElement;
  const ctl = document.createElement("div"); ctl.className = "map-ctl";
  ctl.innerHTML = `<button type="button" data-z="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out" title="Zoom out">−</button><button type="button" data-z="reset" aria-label="Reset view" title="Reset view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  wrap.appendChild(ctl);
  const hint = document.createElement("div"); hint.className = "map-hint"; hint.textContent = "Scroll or pinch to zoom · drag to move"; wrap.appendChild(hint);
  ctl.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const v = curVB(st), c = [v[0] + v[2] / 2, v[1] + v[3] / 2];
    if (b.dataset.z === "in") zoomAt(st, c, 1 / 1.6); else if (b.dataset.z === "out") zoomAt(st, c, 1.6); else { st.vb = null; frame(st); }
  });
  const toUnits = (cx, cy) => { const r = svg.getBoundingClientRect(), v = curVB(st); return [v[0] + (cx - r.left) / r.width * v[2], v[1] + (cy - r.top) / r.height * v[3]]; };
  svg.addEventListener("wheel", e => { e.preventDefault(); const d = e.deltaMode ? e.deltaY * 33 : e.deltaY; zoomAt(st, toUnits(e.clientX, e.clientY), Math.exp(Math.max(-.6, Math.min(.6, d * .0016)))); }, { passive: false });
  const ptr = new Map(); let moved = 0, pinch = 0;
  svg.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  addEventListener("pointermove", e => {
    if (!ptr.has(e.pointerId)) return;
    const prev = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 1) {
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 5) return;
      const r = svg.getBoundingClientRect(), v = curVB(st);
      svg.classList.add("dragging"); tip(); panBy(st, -dx / r.width * v[2], -dy / r.height * v[3]);
    } else if (ptr.size === 2 && pinch) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d > 0) { zoomAt(st, toUnits((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), pinch / d); pinch = d; moved += 10; }
    }
  });
  const up = e => { if (!ptr.delete(e.pointerId)) return; if (ptr.size < 2) pinch = 0; if (!ptr.size) svg.classList.remove("dragging"); };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  // a drag shouldn't count as a click on whatever is under the pointer
  svg.addEventListener("click", e => { if (moved >= 5) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true);
}

/* draws one map. o = { key, sel, markets, fitPts, routes:[{pts, cls}], vias:[{ll, label}], onPick(m), pickText, hoverRoute } */
function renderMap(st, o) {
  const svg = $(st.id), pm = PM(), p = params();
  if (!window.GEO || !svg) return;
  if (!st.static) wireMap(st);
  if (st.key !== o.key) { st.key = o.key; st.vb = null; }
  const rect = svg.getBoundingClientRect(); if (!st.static && rect.width && rect.height) st.ar = rect.width / rect.height; // fit the box the map actually has
  st.def = fitBox(o.fitPts, st.ar);
  st.redraw = () => renderMap(st, o);
  const [x0, y0, w, h] = curVB(st);
  const pxW = st.pxW || svg.getBoundingClientRect().width || 800, k = w / pxW, zoom = st.def[2] / w;
  svg.innerHTML = "";
  svg.setAttribute("viewBox", `${x0.toFixed(2)} ${y0.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
  const inView = (x, y) => x > x0 - 20 * k && x < x0 + w + 20 * k && y > y0 - 20 * k && y < y0 + h + 20 * k;

  const rs = regionStates(), gs = el("g", {}, svg);
  for (const s in GEO.states) el("path", { d: GEO.states[s], class: "state" + (rs && rs.includes(s) ? " in" : "") }, gs);
  for (const s in ST_LABEL) { const [x, y] = proj(...ST_LABEL[s]); if (inView(x, y)) el("text", { x, y, class: "stlabel", "text-anchor": "middle", "font-size": 11 * k }, gs).textContent = s; }

  const rg = el("g", {}, svg);
  const routes = (o.routes || []).concat(o.hoverRoute ? [o.hoverRoute] : []);
  for (const r of routes.filter(r => r.cls.includes("rail"))) { const d = pathOf(r.pts); el("path", { d, class: "route casing" }, rg); el("path", { d, class: "route " + r.cls }, rg); }
  for (const r of routes.filter(r => !r.cls.includes("rail"))) { const d = pathOf(r.pts); el("path", { d, class: "route casing" }, rg); el("path", { d, class: "route " + r.cls }, rg); }

  const o0 = pm.origin ? proj(pm.origin[0], pm.origin[1]) : null, d0 = o.sel ? proj(o.sel.ll[0], o.sel.ll[1]) : null;
  const rOf = m => (m.pop ? 3.5 + Math.sqrt(m.pop) * 3.2 : (m.basis === "model" ? 3.4 : 3 + Math.min(2.6, Math.sqrt(m.rows.length) / 4))) * k * Math.min(1.6, Math.sqrt(zoom));
  const placed = [];
  if (d0) placed.push([d0[0] - 12 * k, d0[1] - 30 * k, d0[0] + (o.sel.name.length * 8 + 16) * k, d0[1] + 2 * k]);
  if (o0 && !o.pins) placed.push([o0[0] - (pm.label.length * 8 + 30) * k, o0[1] - 30 * k, o0[0] + (pm.label.length * 8 + 30) * k, o0[1] + 2 * k]);
  for (const pp of o.pins || []) { const [x, y] = proj(pp.ll[0], pp.ll[1]); placed.push([x - (pp.label.length * 8 + 30) * k, y - 30 * k, x + (pp.label.length * 8 + 30) * k, y + 2 * k]); }
  const vias = (o.vias || []).filter(v => v.ll).map(v => ({ ...v, xy: proj(v.ll[0], v.ll[1]) }));
  for (const v of vias) placed.push([v.xy[0] - 6 * k, v.xy[1] - 6 * k, v.xy[0] + (v.label.length * 7.2 + 12) * k, v.xy[1] + 6 * k]);
  const others = o.markets.filter(m => !o.sel || m.id !== o.sel.id).map(m => ({ m, xy: proj(m.ll[0], m.ll[1]) })).filter(z => inView(...z.xy));
  for (const { m, xy } of others) { const r = rOf(m) + 1.5 * k; placed.push([xy[0] - r, xy[1] - r, xy[0] + r, xy[1] + r]); }
  const labels = new Map(), cap = Math.min(90, Math.round(24 * Math.max(1, zoom)));
  for (const { m, xy: [x, y] } of others.slice().sort((a, b) => (b.m.id === o.picked) - (a.m.id === o.picked) || (b.m.id === st.hover) - (a.m.id === st.hover) || b.m.key - a.m.key || (b.m.pop || 0) - (a.m.pop || 0) || b.m.rows.length - a.m.rows.length)) {
    const r = rOf(m), text = m.name.split(",")[0], tw = text.length * 7 * k, th = 13 * k, gap = r + 4 * k;
    const opts = [[x + gap, y + 4 * k, "start"], [x - gap, y + 4 * k, "end"], [x, y - gap - 2 * k, "middle"], [x, y + gap + 10 * k, "middle"]];
    const boxOf = ([lx, ly, an]) => { const bx0 = an === "start" ? lx : an === "end" ? lx - tw : lx - tw / 2; return [bx0, ly - th + 3 * k, bx0 + tw, ly + 3 * k]; };
    const pick = opts.find(q => { const b2 = boxOf(q); return !placed.some(b => !(b2[2] < b[0] || b2[0] > b[2] || b2[3] < b[1] || b2[1] > b[3])); });
    if (pick) { placed.push(boxOf(pick)); labels.set(m.id, [pick[0], pick[1], pick[2], text]); }
    if (labels.size >= cap) break;
  }
  const cg = el("g", {}, svg);
  for (const { m, xy: [x, y] } of others.sort((a, b) => rOf(b.m) - rOf(a.m))) {
    const qq = M.quote(pm, m, p), r = rOf(m), col = qq.cheaper === "rail" ? "var(--rail)" : "var(--truck)";
    const g = el("g", { class: "city" + (m.key ? " key" : "") + (m.basis === "model" ? " est" : "") + (m.id === st.hover ? " hov" : "") + (m.id === o.picked ? " picked" : ""), tabindex: 0, role: "button", "aria-label": `${m.name}: ${fm(qq.best, 2)} per MSF. ${(typeof o.pickText === "function" ? o.pickText(m) : o.pickText) || "Select this market"}.` }, cg);
    if (m.key) el("circle", { class: "ring", cx: x, cy: y, r: r + 3.5 * k }, g);
    const dot = el("circle", { cx: x, cy: y, r, fill: col, "fill-opacity": .8 }, g);
    if (m.basis === "model") dot.style.stroke = col;
    const L = labels.get(m.id);
    if (L) el("text", { x: L[0], y: L[1], "text-anchor": L[2], "font-size": 12 * k, "stroke-width": 3.5 * k }, g).textContent = L[3];
    const tipHtml = `<b>${esc(m.name)}</b><br>Truck ${fm(qq.tMsf, 2)}/MSF${isFinite(qq.rMsf) ? ` · Rail ${fm(qq.rMsf, 2)}/MSF` : ""}<br>${fn(m.mi)} road mi · ${m.basis === "model" ? "estimate" : basisText(m)}<br><i>${(typeof o.pickText === "function" ? o.pickText(m) : o.pickText) || "Click to select"}</i>`;
    g.addEventListener("mouseenter", e => { tip(tipHtml, e); if (o.onHover) o.onHover(m); });
    g.addEventListener("mousemove", e => tip(null, e)); g.addEventListener("mouseleave", () => tip());
    g.addEventListener("click", () => { tip(); o.onPick(m); });
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); o.onPick(m); } });
    g.addEventListener("focus", () => { if (o.onHover) o.onHover(m); });
  }
  // switching cities
  for (const v of vias) {
    const g = el("g", { class: "via" }, svg), s = 6 * k;
    el("rect", { x: v.xy[0] - s / 2, y: v.xy[1] - s / 2, width: s, height: s, transform: `rotate(45 ${v.xy[0]} ${v.xy[1]})` }, g);
    el("text", { x: v.xy[0] + 8 * k, y: v.xy[1] + 4 * k, "font-size": 11.5 * k, "stroke-width": 3.5 * k }, g).textContent = v.label;
  }
  const vb = [x0, y0, w, h], leftOfDest = o0 && d0 && d0[0] < o0[0];
  if (o.pins) { for (const pp of o.pins) { const [x, y] = proj(pp.ll[0], pp.ll[1]); pin(svg, x, y, k, pp.fill, pp.label, !!pp.right, vb); } }
  else {
    if (o0) pin(svg, o0[0], o0[1], k, "var(--pin-o)", pm.label, !!leftOfDest, vb);
    if (d0) pin(svg, d0[0], d0[1], k, "var(--pin-d)", o.sel.name, !!leftOfDest, vb);
  }
  const rb = !st.static && $(st.id).parentElement.querySelector(".map-ctl [data-z=reset]"); if (rb) rb.classList.toggle("on", !!st.vb);
}

const PIN_SVG = c => `<svg viewBox="0 0 20 26"><path d="M10 25C8 19 1 15 1 9a9 9 0 1 1 18 0c0 6-7 10-9 16z" fill="${c}"/></svg>`;
function legendHTML(mode) {
  const dots = `<span><i style="background:var(--truck)"></i>Truck cheaper</span><span><i style="background:var(--rail)"></i>Rail cheaper</span>
    <span><i style="border:2px solid var(--muted)"></i>Hollow: no rate data</span><span><i style="border:1.5px dashed var(--ink)"></i>Proposal target</span>`;
  const routes = `<span><i class="line" style="border-color:var(--truck)"></i>Truck route (est.)</span>`;
  if (mode === "explore") return `<span>${PIN_SVG("var(--pin-o)")}Origin plant</span>${dots}`;
  if (mode === "compare") return `<span>${PIN_SVG("var(--pin-o)")}Plant</span><span>${PIN_SVG("var(--pin-d)")}Destination</span>${routes}<span><i class="line" style="border-color:var(--good)"></i>Lowest-cost plant</span>`;
  return `<span>${PIN_SVG("var(--pin-o)")}Origin plant</span><span>${PIN_SVG("var(--pin-d)")}Destination</span>${routes}
    <span><i class="line" style="border-color:var(--rail);border-top-style:dashed"></i>Rail route (est.)</span><span><i class="dia"></i>Rail switching city</span>`;
}

function drawMap(sel, F) {
  const st = MAPS.quote, pm = PM();
  const routesList = [];
  if (F.hasRail) F.rails.forEach(r => routesList.push({ pts: r.pts, cls: "rail" + (r.primary ? "" : " alt") }));
  if (F.rt.road) routesList.push({ pts: F.rt.road.pts, cls: "truck" });
  const vias = F.hasRail ? F.rails.filter(r => r.route && r.route.viaLL).map(r => ({ ll: r.route.viaLL, label: "Switch: " + r.route.via.split(",")[0] })) : [];
  const laneFit = [proj(sel.ll[0], sel.ll[1])]; if (pm.origin) laneFit.push(proj(pm.origin[0], pm.origin[1]));
  for (const r of [F.rt.road, ...(F.hasRail ? F.rails : [])]) if (r) for (let i = 0; i < r.pts.length; i += 3) laneFit.push(proj(r.pts[i][1], r.pts[i][0]));
  for (const v of vias) laneFit.push(proj(v.ll[0], v.ll[1]));
  // just the lane: origin, destination, routes and switching cities (no other market dots)
  const opts = { sel, markets: [], fitPts: laneFit, routes: routesList, vias, onPick: () => {} };
  st.printOpts = { ...opts, key: "print" };
  renderMap(st, { ...opts, key: [S.plant, sel.id, S.region].join("|") });
  $("mapLegend").innerHTML = legendHTML("lane");
}
function tip(html, e) {
  const t = $("tip");
  if (html === undefined) { t.hidden = true; return; }
  if (html) t.innerHTML = html;
  t.hidden = false;
  if (e) { const x = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8), y = Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8); t.style.left = x + "px"; t.style.top = y + "px"; }
}
function selectMarket(id) { S.marketId = id; S.showEst = null; renderAll(); }
let toastT;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }

/* ---------------------------------------------------------------- render: map page */
function previewHTML(m) {
  const pm = PM();
  if (!m) return `<h2>Destination</h2><p class="note">Point at a destination to compare truck and rail here. Click or tap it to select it, then click again (or use <b>Open lane quote</b>) to open the full lane quote.</p>
    <p class="note"><b>${fn(visibleMarkets().length)}</b> destinations shown for ${esc(pm.label)}. Larger dots are bigger metro areas; dashed rings mark proposal target markets.</p>`;
  const F = laneFacts(m), { q, p } = F;
  const bar = (cls, v, max, win) => `<div class="mb ${cls}${win ? " win" : ""}"><div class="tr"><div style="width:${(v / max * 100).toFixed(1)}%"></div></div><span>${fm(v, 2)}</span></div>`;
  const max = Math.max(q.tMsf, F.hasRail ? q.rMsf : 0);
  const picked = MAPS.explore.picked === m.id;
  return `<div class="kicker">${picked ? `<span class="pv-sel">Selected</span>` : ""}${esc(pm.label)} →</div><h2 style="margin-bottom:4px">${esc(m.name)}</h2>
    <div class="facts" style="margin:0 0 14px">${m.key ? `<span class="fact key">Target market</span>` : ""}<span class="fact"><b>${fn(m.mi)}</b> road mi</span></div>
    <div class="pv-row"><span>Truck (median)</span>${bar("t" + (m.basis === "model" ? " est" : ""), q.tMsf, max, q.cheaper === "truck" && F.hasRail)}</div>
    <div class="pv-row"><span>Rail (median)</span>${F.hasRail ? bar("r" + (m.railBasis === "model" ? " est" : ""), q.rMsf, max, q.cheaper === "rail") : `<span class="note" style="margin:0">No rail for this plant</span>`}</div>
    ${m.basis === "model" || (F.hasRail && m.railBasis === "model") ? `<p class="note" style="margin:6px 0 0">Striped bar = estimate (no ${m.basis === "model" ? "truck" : "rail"}${m.basis === "model" && F.hasRail && m.railBasis === "model" ? " or rail" : ""} rates for this lane).</p>` : ""}
    ${F.hasRail ? `<p class="pv-verdict"><b>${q.cheaper === "rail" ? "Rail" : "Truck"}</b> is cheaper by <b>${fm(Math.abs(q.tMsf - q.rMsf), 2)}/MSF</b> on a ${fn(p.order)} MSF order.</p>` : ""}
    <dl class="qd"><dt>Break-even price</dt><dd>${fm(q.breakEven, 2)}/MSF</dd><dt>Truck priced from</dt><dd>${m.basis === "model" ? "Estimate" : basisText(m)}</dd>
      ${F.hasRail ? `<dt>Rail priced from</dt><dd>${m.railBasis === "history" ? plural(m.railN, "rate") : "Estimate"}</dd>` : ""}
      ${m.railRoutes && m.railRoutes.length ? `<dt>Rail routes</dt><dd>${m.railRoutes.map(r => esc(routeName(r))).join(", ")}</dd>` : ""}</dl>
    ${picked ? `<button class="btn block" type="button" id="xOpen" style="margin-top:16px;width:100%">Open lane quote ${icon("i-arrow")}</button>
    <p class="note" style="margin:8px 0 0;text-align:center">or click ${esc(m.name.split(",")[0])} on the map again · <a href="#" id="xClear">clear selection</a></p>`
      : `<p class="note" style="margin:16px 0 0">Click the dot to select it, then click again (or use <b>Open lane quote</b>) to open the full quote.</p>`}`;
}
function openLane(id) { S.marketId = id; S.showEst = null; location.hash = "#quote"; }
function renderExplore() {
  const pm = PM(), st = MAPS.explore;
  $("xPlant").innerHTML = plantList().map(p => `<button type="button" role="radio" aria-checked="${p === S.plant}" data-plant="${esc(p)}">${esc(C.plants[p] ? C.plants[p].label : p)}</button>`).join("");
  $("xRegion").innerHTML = Object.keys(C.regions).map(r => `<button type="button" role="radio" aria-checked="${r === S.region}" data-region="${esc(r)}">${esc(r)}</button>`).join("");
  const vis = visibleMarkets();
  const pick = vis.find(m => m.id === st.picked) || null; if (!pick) st.picked = null;
  $("xDest").innerHTML = `<option value="">Choose a destination…</option>` + vis.slice().sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(x.id)}"${x.id === st.picked ? " selected" : ""}>${esc(x.name)}</option>`).join("");
  const fitPts = vis.map(m => proj(m.ll[0], m.ll[1])); if (pm.origin) fitPts.push(proj(pm.origin[0], pm.origin[1]));
  const hov = vis.find(m => m.id === st.hover) || null;
  const road = m => m && pm.origin && RT ? RT.estimate("road", pm.origin, m.ll) : null;
  const routes = [];
  if (pick) { const r = road(pick); if (r) routes.push({ pts: r.pts, cls: "truck" }); }
  const hr = hov && hov !== pick ? road(hov) : null;
  renderMap(st, { key: [S.plant, S.region].join("|"), sel: null, picked: st.picked, markets: vis, fitPts, routes, hoverRoute: hr ? { pts: hr.pts, cls: "truck preview" } : null,
    pickText: m => m.id === st.picked ? "Click again to open the lane quote" : "Click to select",
    onPick: m => { if (st.picked === m.id) openLane(m.id); else { st.picked = m.id; showPreview(m); renderExplore(); } },
    onHover: m => { if (st.hover === m.id) return; st.hover = m.id; if (!st.picked) showPreview(m); renderExplore(); } });
  $("eLegend").innerHTML = legendHTML("explore") + `<span><i class="line" style="border-color:var(--truck)"></i>Truck route of the selected destination</span>`;
  showPreview(pick || hov);
}
function showPreview(m) {
  $("xPreview").innerHTML = previewHTML(m);
  const b = $("xOpen"); if (b) b.onclick = () => openLane(m.id);
  const c = $("xClear"); if (c) c.onclick = e => { e.preventDefault(); MAPS.explore.picked = null; renderExplore(); };
}

/* ---------------------------------------------------------------- one-page printable quote */
function buildPrint() {
  const out = $("printQuote");
  const m = S.report && S.view === "quote" ? market() : null;
  document.body.classList.toggle("printing-quote", !!m);
  if (!m) { out.innerHTML = ""; return; }
  const F = laneFacts(m), { pm, p, q } = F, hasR = F.hasRail, best = q.cheaper;
  const diff = hasR ? Math.abs(q.tMsf - q.rMsf) : NaN;
  const tw = hasR && best === "truck" ? ' class="w"' : "", rw = hasR && best === "rail" ? ' class="w"' : "";
  const row = (lab, t, r) => `<tr><th>${lab}</th><td${tw}>${t}</td><td${rw}>${hasR ? r : "—"}</td></tr>`;
  const truckSrc = m.basis === "model" ? "Estimate (no rate data for lane)" : basisText(m);
  const railSrc = !hasR ? "—" : m.railBasis === "history" ? `${plural(m.railN, "rail rate")}` : "Estimate (cost line)";
  const routesHTML = hasR && m.railRoutes && m.railRoutes.length
    ? `<table class="pq-mini"><thead><tr><th>Switch route</th><th>$/MSF</th><th>$/car</th></tr></thead><tbody>${m.railRoutes.map((r, i) => {
        const car = r.car * (1 + p.railChg) + q.swn * p.swCharge, msf = (car * q.cars + q.last) / p.order;
        return `<tr${i === 0 && m.railRoutes.length > 1 ? ' class="w"' : ""}><td>${esc(routeName(r))}<span>${plural(r.n, "rate")} · ${fn(r.mi)} rail mi</span></td><td>${fm(msf, 2)}</td><td>${fm(car)}</td></tr>`; }).join("")}</tbody></table>
       ${m.railRoutes.length > 1 ? `<p class="pq-fine">Rail price above is the median across routes; cheapest route highlighted.</p>` : ""}`
    : hasR ? `<p class="pq-fine">${fm(q.rMsf, 2)}/MSF, ${fm(q.perCar)} per railcar (${m.railBasis === "history" ? "median of rates" : "estimate, likely " + fm(railMsf(F, F.rLo), 2) + "–" + fm(railMsf(F, F.rHi), 2) + "/MSF"}). Switches: ${q.swn ? q.swn + " × " + fm(p.swCharge) : "none"}. Last mile: ${p.noSiding ? fm(q.last / p.order, 2) + "/MSF" : "customer has siding"}.</p>`
    : `<p class="pq-fine">${esc(pm.label)} has no rail rates in the data.</p>`;
  const verdict = hasR
    ? `<b>${best === "rail" ? "Rail" : "Truck"} is cheaper by ${fm(diff, 2)}/MSF</b> (${pct(diff / Math.max(q.tMsf, q.rMsf))} less).${F.railDays !== F.truckDays ? ` ${F.railDays > F.truckDays ? "Truck" : "Rail"} is about ${plural(Math.abs(F.railDays - F.truckDays), "day")} faster.` : ""}`
    : `<b>Truck: ${fm(q.tMsf, 2)}/MSF.</b> No rail option from ${esc(pm.label)}.`;
  const low = lowestMsf(m, F);
  // small route map: a copy of the on-screen lane map
  const mapHTML = MAPS.quote.printOpts ? `<svg class="pq-map" id="pqMap" role="img" aria-label="Route map"></svg>` : "";
  out.innerHTML = `
  <header class="pq-head">
    <img src="logo.png" alt="American Gypsum">
    <div class="pq-title"><div class="pq-doc">Delivered Freight Quote</div><div>Prepared ${fd(new Date())}</div></div>
  </header>
  <div class="pq-lane"><h1>${esc(pm.label)} → ${esc(m.name)}</h1>
    <div class="pq-sub">${fn(p.order)} MSF order · ${fn(m.mi)} road miles${m.miSource === "est" ? " (est.)" : ""}${m.key ? " · Proposal target market" : ""}</div></div>
  <div class="pq-rec">
    <div class="pq-rec-txt">${verdict}<div class="pq-med">Prices are <b>median</b> rates (typical across carriers), not the lowest quote.</div>${hasR && m.railBasis === "model" ? `<div class="pq-warn">Rail is a rough estimate (no rail rates to this market). Confirm before quoting.</div>` : ""}</div>
    <div class="pq-be"><span>Break-even delivered price</span><b>${fm(q.breakEven, 2)}/MSF</b><span>at ${fm(p.millNet, 2)}/MSF mill net</span></div>
  </div>
  <table class="pq-cmp">
    <thead><tr><th></th><th${tw}>Truck <span>53′ flatbed</span>${tw ? " ✓" : ""}</th><th${rw}>Rail <span>${hasR ? esc(pm.railroad) + " boxcar" : "not available"}</span>${rw ? " ✓" : ""}</th></tr></thead>
    <tbody>
      ${row("Freight cost per MSF (median)", `<b class="big">${fm(q.tMsf, 2)}</b>`, `<b class="big">${fm(q.rMsf, 2)}</b>`)}
      ${row("Lowest available", isFinite(low.t) ? `${fm(low.t, 2)}/MSF` : "— (estimate)", isFinite(low.r) ? `${fm(low.r, 2)}/MSF` : "— (estimate)")}
      ${row("Cost per load", `${fm(q.perTruck.total)} / truck`, `${fm(q.perCar)} / railcar`)}
      ${row("Loads needed", `${plural(q.trucks, "truck")} (${fn(p.msfTruck, 1)} MSF each)`, `${plural(q.cars, "railcar")} (${fn(p.msfCar, 1)} MSF each)`)}
      ${row("Break-even delivered price", `${fm(p.millNet + q.tMsf, 2)}/MSF`, `${fm(p.millNet + q.rMsf, 2)}/MSF`)}
      ${row("Distance", `${fn(m.mi)} road mi`, isFinite(m.railMi) ? `${fn(m.railMi)} rail mi` : `~${fn(F.railMiles)} rail mi (est.)`)}
      ${row("Transit (est.)", `~${plural(F.truckDays, "day")}`, `~${plural(F.railDays, "day")}`)}
      ${row("Priced from", esc(truckSrc), railSrc)}
    </tbody>
  </table>
  <div class="pq-cols">
    <section><h2>Truck cost breakdown</h2>
      <table class="pq-mini"><thead><tr><th></th><th>$/MSF</th><th>$/load</th></tr></thead><tbody>
        <tr><td>Base rate (median)</td><td>${fm(truckMsf(F, q.perTruck.base), 2)}</td><td>${fm(q.perTruck.base)}</td></tr>
        <tr><td>Fuel surcharge (${fm(p.fsc, 2)}/mi × ${fn(m.mi)} mi)</td><td>${fm(truckMsf(F, q.perTruck.fsc), 2)}</td><td>${fm(q.perTruck.fsc)}</td></tr>
        <tr><td>Tarp</td><td>${fm(truckMsf(F, q.perTruck.tarp), 2)}</td><td>${fm(q.perTruck.tarp)}</td></tr>
        <tr class="tot"><td>Total</td><td>${fm(q.tMsf, 2)}</td><td>${fm(q.perTruck.total)}</td></tr>
      </tbody></table>
      <p class="pq-fine">${m.laneCarriers.length >= 2 ? "Carrier range" : "Likely range"} ${fm(truckMsf(F, q.lo), 2)}–${fm(truckMsf(F, q.hi), 2)}/MSF (${fm(q.lo)}–${fm(q.hi)} per load)${F.cars.length ? `; lowest: ${esc(F.cars[0].name)} ${fm(truckMsf(F, F.cars[0].tot), 2)}/MSF` : ""}.</p>
    </section>
    <section><h2>Rail ${m.railRoutes && m.railRoutes.length ? "price by switch route" : "cost"}</h2>${routesHTML}</section>
  </div>
  ${mapHTML ? `<div class="pq-mapbox">${mapHTML}<div class="pq-maplegend"><span class="t"></span>Truck route (est.)${hasR ? ` <span class="r"></span>Rail route (est.)` : ""}${F.rt.road && via(F.rt.road) ? ` · Truck via ${esc(via(F.rt.road))}` : ""}</div></div>` : ""}
  <footer class="pq-foot">
    <p><b>Assumptions:</b> mill net ${fm(p.millNet, 2)}/MSF; fuel surcharge ${fm(p.fsc, 2)}/mi; tarp ${fm(p.tarp)}/load${p.baseChg ? `; truck base ${p.baseChg > 0 ? "+" : ""}${fn(p.baseChg * 100)}%` : ""}${p.railChg ? `; rail ${p.railChg > 0 ? "+" : ""}${fn(p.railChg * 100)}%` : ""}; ${fn(p.msfTruck, 1)} MSF/truck, ${fn(p.msfCar, 1)} MSF/railcar; ${p.noSiding ? `no rail siding (local truck ${fm(p.localTruck)})` : "customer has rail siding"}. Transit: truck ${fn(p.truckMpd)} mi/day; rail ${fn(p.railDays, p.railDays % 1 ? 1 : 0)} terminal days + ${fn(p.railMpd)} mi/day.</p>
    <p>Data: ${esc(S.source.name)}, ${range(S.report.dateMin, S.report.dateMax)}. Estimates from historical shipments and carrier rate quotes; not a carrier commitment. Actual rates vary by carrier, timing and availability.</p>
  </footer>`;
  // print map: 7.6in × 2.5in box, drawn for that shape and fitted to the lane
  // keep it to one Letter page: lay the quote out off-screen at print width, then shrink the map by any overflow
  let mapIn = 2.5;
  if (mapHTML) {
    const pageH = (11 - 0.9) * 96 - 6, s = out.style;
    s.cssText = "display:block;position:absolute;left:-10000px;top:0;width:7.6in;visibility:hidden";
    const over = out.scrollHeight - pageH;
    s.cssText = "";
    if (over > 0) mapIn = Math.max(1.4, 2.5 - over / 96);
    $("pqMap").style.height = mapIn + "in";
    renderMap({ id: "pqMap", ar: 7.6 / mapIn, pxW: 690, vb: null, def: null, key: "", static: true }, MAPS.quote.printOpts); // pxW < real width = slightly larger labels on paper
  }
}

/* ---------------------------------------------------------------- render: compare plants */
function withPlant(p, fn) { const old = S.plant; S.plant = p; try { return fn(); } finally { S.plant = old; } }
// every market name any plant can reach in the current region
function compareNames() {
  const names = new Map();
  for (const p of plantList()) withPlant(p, () => { for (const m of visibleMarkets()) { if (!names.has(m.name)) names.set(m.name, { name: m.name, key: m.key }); } });
  return [...names.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function compareRows() {
  return plantList().map(p => withPlant(p, () => {
    const pm = PM(), m = pm.markets.find(x => x.name === S.cmpName);
    if (!m) return { p, pm, m: null };
    const F = laneFacts(m), q = F.q;
    return { p, pm, m, F, q, best: q.best, mode: F.hasRail ? q.cheaper : "truck" };
  })).sort((a, b) => (a.m ? a.best : 1e12) - (b.m ? b.best : 1e12));
}
// pick a destination by market name for Lane Quote too; if the current plant has no data
// for it, switch to the cheapest plant that does
function setDestinationByName(name) {
  S.cmpName = name;
  let m = visibleMarkets().find(x => x.name === name);
  if (!m) { const best = compareRows().find(r => r.m); if (best) { S.plant = best.p; m = best.m; } }
  if (m) { S.marketId = m.id; S.showEst = null; }
}
function openPlantLane(p, id) { S.plant = p; S.marketId = id; S.showEst = null; location.hash = "#quote"; }
function renderCompare() {
  const names = compareNames();
  const cur = market();                              // shared with Lane Quote
  S.cmpName = cur ? cur.name : (names[0] || {}).name;
  const tg = names.filter(n => n.key), rest = names.filter(n => !n.key);
  $("cMarket").innerHTML = [["Proposal target markets", tg], ["Other markets", rest]].filter(g => g[1].length)
    .map(([lab, l]) => `<optgroup label="${lab}">${l.map(n => `<option${n.name === S.cmpName ? " selected" : ""}>${esc(n.name)}</option>`).join("")}</optgroup>`).join("");
  if (document.activeElement !== $("cOrder")) $("cOrder").value = S.order;
  $("cRegion").innerHTML = Object.keys(C.regions).map(r => `<button type="button" role="radio" aria-checked="${r === S.region}" data-region="${esc(r)}">${esc(r)}</button>`).join("");
  $("cmpTitle2").textContent = `Which plant serves ${S.cmpName} best?`;

  const rows = compareRows(), ok = rows.filter(r => r.m), win = ok[0], second = ok[1];
  const modeName = r => r.mode === "rail" ? "Rail" : "Truck";
  $("cVerdict").innerHTML = !win ? `<div><div class="vmain">No plant has a price for ${esc(S.cmpName)}.</div></div>` : `
    <div class="vicon">${icon(win.mode === "rail" ? "i-train" : "i-truck")}</div>
    <div>
      <div class="vmain">${esc(win.pm.label)} is the lowest-cost plant: ${modeName(win)} at ${fm(win.best, 2)} per MSF</div>
      <div class="vsub">${second ? `That's <b>${fm(second.best - win.best, 2)}/MSF</b> (${pct((second.best - win.best) / second.best)}) less than the next best, ${esc(second.pm.label)} by ${modeName(second).toLowerCase()} at ${fm(second.best, 2)}/MSF.` : "It's the only plant that can be priced to this market."}</div>
      <div class="vnote">Based on <b>median</b> rates for each plant: the typical price, not the lowest quote.</div>
      ${win.mode === "rail" && win.m.railBasis === "model" ? `<div class="vwarn">${esc(win.pm.label)}'s rail figure is a rough estimate (no rail rates to this market). Check rail before quoting.</div>` : ""}
    </div>
    <div class="vkpi"><div class="k">Break-even delivered price</div><div class="v">${fm(win.q.breakEven, 2)}<small> /MSF</small></div><div class="k">from ${esc(win.pm.label)}</div></div>`;

  const cols = rows;
  const maxMsf = Math.max(1, ...ok.map(r => Math.max(r.q.tMsf, isFinite(r.q.rMsf) ? r.q.rMsf : 0)));
  const cell = (r, html) => `<td class="${r === win ? "win" : ""}">${r.m ? html : ""}</td>`;
  const bar = (cls, v, isWin) => `<div class="mb ${cls}${isWin ? " win" : ""}"><div class="tr"><div style="width:${(v / maxMsf * 100).toFixed(1)}%"></div></div><span>${fm(v, 2)}</span></div>`;
  const line = (lab, f) => `<tr><th scope="row">${lab}</th>${cols.map(r => cell(r, r.m ? f(r) : "")).join("")}</tr>`;
  const src = r => r.m.basis === "model" ? `<span class="src model">Estimate</span>` : `<span class="src ${basisClass(r.m.basis)}">${basisText(r.m)}</span>`;
  const rsrc = r => !r.F.hasRail ? "—" : r.m.railBasis === "history" ? `<span class="src ship">${plural(r.m.railN, "rail rate")}</span>` : `<span class="src model">Estimate</span>`;
  $("cTable").innerHTML = `<colgroup><col class="lab">${cols.map(() => "<col>").join("")}</colgroup>
    <thead><tr><th></th>${cols.map((r, i) => `<th scope="col" class="${r === win ? "win" : ""}"><div class="mode"><div><div class="nm">${esc(r.pm.label)}</div><div class="eq">${r.m ? `#${i + 1} of ${ok.length}` : "No price for this market"}</div></div>${r === win ? `<span class="pill win">${icon("i-check")}Lowest cost</span>` : ""}</div></th>`).join("")}</tr></thead>
    <tbody>
      <tr><th scope="row">Best option</th>${cols.map(r => cell(r, r.m ? `<span class="big">${fm(r.best, 2)}<small> /MSF</small></span><span class="sub">median rate, by ${modeName(r).toLowerCase()}</span>` : "")).join("").replace(/<td class="">(?=<\/td>)/g, '<td class="na">Not in this plant\'s data. No shipments or quotes to this city')}</tr>
      ${line("Truck vs rail (median $/MSF)", r => bar("t" + (r.m.basis === "model" ? " est" : ""), r.q.tMsf, r.mode === "truck" && r.F.hasRail) + (r.F.hasRail ? bar("r" + (r.m.railBasis === "model" ? " est" : ""), r.q.rMsf, r.mode === "rail") : `<div class="mb r"><div></div><span style="color:var(--muted)">no rail</span></div>`))}
      ${line("More than lowest", r => r === win ? `<b style="color:var(--good)">Lowest</b>` : `+${fm(r.best - win.best, 2)}/MSF<span class="sub">${pct((r.best - win.best) / win.best)} more</span>`)}
      ${line("Loads needed (best mode)", r => r.mode === "rail" ? `${plural(r.q.cars, "railcar")}<span class="sub">${fn(r.F.p.msfCar, 1)} MSF each</span>` : `${plural(r.q.trucks, "truck")}<span class="sub">${fn(r.F.p.msfTruck, 1)} MSF each</span>`)}
      ${line("Break-even delivered price", r => `${fm(r.q.breakEven, 2)}<span class="sub">per MSF</span>`)}
      ${line("Distance", r => `${fn(r.m.mi)} road mi${r.m.miSource === "est" ? " (est.)" : ""}<span class="sub">${r.F.hasRail ? (isFinite(r.m.railMi) ? fn(r.m.railMi) + " rail mi" : "~" + fn(r.F.railMiles) + " rail mi (est.)") : "no rail"}</span>`)}
      ${line("Transit (est.)", r => `Truck ~${plural(r.F.truckDays, "day")}<span class="sub">${r.F.hasRail ? "Rail ~" + plural(r.F.railDays, "day") : ""}</span>`)}
      ${line("Truck priced from", src)}
      ${line("Rail priced from", rsrc)}
      ${line("Rail switch routes", r => !r.F.hasRail ? "—" : r.m.railRoutes && r.m.railRoutes.length ? r.m.railRoutes.map(x => `${esc(routeName(x))} <span class="sub" style="display:inline">${fm(withPlant(r.p, () => railMsf(r.F, x.car * (1 + r.F.p.railChg) + r.q.swn * r.F.p.swCharge)), 2)}/MSF</span>`).join("<br>") : "Direct (estimate)")}
      <tr class="acts"><th></th>${cols.map(r => `<td class="${r === win ? "win" : ""}">${r.m ? `<button class="btn ghost small" type="button" data-open="${esc(r.p)}" data-id="${esc(r.m.id)}">Open lane quote ${icon("i-arrow")}</button>` : ""}</td>`).join("")}</tr>
    </tbody>`;

  // map: every plant's truck route to the market, lowest-cost plant in green
  const dest = ok[0] ? ok[0].m : null, st = MAPS.compare;
  if (dest) {
    const routesList = [], pins = [], fitPts = [proj(dest.ll[0], dest.ll[1])];
    for (const r of ok.slice().reverse()) {
      if (!r.pm.origin) continue;
      const rd = RT && RT.estimate("road", r.pm.origin, r.m.ll);
      if (rd) { routesList.push({ pts: rd.pts, cls: "truck" + (r === win ? " best" : " other") }); for (let i = 0; i < rd.pts.length; i += 4) fitPts.push(proj(rd.pts[i][1], rd.pts[i][0])); }
      pins.push({ ll: r.pm.origin, label: r.pm.label + (r === win ? " ✓" : ""), fill: r === win ? "var(--good)" : "var(--pin-o)" });
      fitPts.push(proj(r.pm.origin[0], r.pm.origin[1]));
    }
    pins.push({ ll: dest.ll, label: S.cmpName, fill: "var(--pin-d)" });
    renderMap(st, { key: "cmp|" + S.cmpName + "|" + S.region, sel: null, markets: [], fitPts, routes: routesList, vias: [], pins, onPick: () => {} });
  }
  $("cLegend").innerHTML = legendHTML("compare");
}

/* ---------------------------------------------------------------- render: carriers */
function renderCarriers() {
  const pm = PM(), m = market(), p = params();
  if (!m) return;
  $("carLane").textContent = laneTitle(m);
  const list = M.carriersForLane(pm, m).map(c => {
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
  $("rankTitle").textContent = `${pm.label} · ${S.region} · ${fn(p.order)} MSF order`;
  const rows = vis.map(m => { const q = M.quote(pm, m, p); return { m, name: m.name, mi: m.mi, tMsf: q.tMsf, rMsf: q.rMsf, cheaper: q.cheaper, save: isFinite(q.rMsf) ? q.tMsf - q.rMsf : NaN, breakEven: q.breakEven, best: q.best, basis: m.basis === "quote" ? 0 : m.basis === "shipment" ? 1 : 2, pop: m.pop || 0 }; });
  const max = Math.max(1, ...rows.map(r => Math.max(r.tMsf, isFinite(r.rMsf) ? r.rMsf : 0)));
  const { k, dir } = S.sort;
  rows.sort((a, b) => { const x = a[k], y = b[k]; if (typeof x === "string") return dir * x.localeCompare(y); return dir * ((isFinite(x) ? x : 1e12) - (isFinite(y) ? y : 1e12)); });
  document.querySelectorAll("#rank th").forEach(th => { if (th.dataset.k === k) th.setAttribute("aria-sort", dir > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort"); });
  const bar = (cls, v, win) => `<div class="mb ${cls}${win ? " win" : ""}"><div class="tr"><div style="width:${isFinite(v) ? (v / max * 100).toFixed(1) : 0}%"></div></div><span>${fm(v, 2)}</span></div>`;
  $("rank").tBodies[0].innerHTML = rows.map(r => `<tr data-id="${esc(r.m.id)}" class="${r.m.id === S.marketId ? "sel" : ""}" tabindex="0">
    <td class="l"><span class="${r.m.key ? "key" : ""}">${esc(r.name)}</span></td><td>${fn(r.mi)}${r.m.miSource === "est" ? "*" : ""}</td>
    <td class="l bars">${bar("t" + (r.m.basis === "model" ? " est" : ""), r.tMsf, r.cheaper === "truck")}${isFinite(r.rMsf) ? bar("r" + (r.m.railBasis === "model" ? " est" : ""), r.rMsf, r.cheaper === "rail") : `<div class="mb r"><div></div><span style="color:var(--muted)">no rail</span></div>`}</td>
    <td class="l ${r.cheaper === "rail" ? "c-rail" : "c-truck"}">${r.cheaper === "rail" ? "Rail" : "Truck"}</td>
    <td>${fm(r.save, 2)}</td><td>${fm(r.breakEven, 2)}</td>
    <td class="l basis ${r.m.basis === "model" ? "model" : ""}">${r.m.basis === "model" ? "Estimate" : basisText(r.m)}</td>
    <td>${r.m.pop ? r.m.pop.toFixed(2) + " M" : "—"}</td></tr>`).join("") ||
    `<tr><td class="l" colspan="8">No destinations for this plant in this region.</td></tr>`;
}

/* ---------------------------------------------------------------- render: assumptions */
const AFIELDS = ["millNet", "fsc", "tarp", "baseChg", "msfTruck", "truckMpd", "railChg", "swCharge", "msfCar", "localTruck", "railMpd", "railDays"];
function renderAssumptions() {
  const p = params(), pm = PM(), D = pm.defaults, m = market();
  const shown = { millNet: p.millNet, fsc: p.fsc, tarp: p.tarp, baseChg: p.baseChg * 100, msfTruck: p.msfTruck, truckMpd: p.truckMpd, railChg: p.railChg * 100, swCharge: p.swCharge, msfCar: p.msfCar, localTruck: p.localTruck, railMpd: p.railMpd, railDays: p.railDays };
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
    $("swNote").innerHTML = `Number of times the railcar is handed to another railroad on the selected lane (${esc(m.name)}). ${m.railBasis === "history" ? "This market has rail rates, so switching is already in the price and this starts at 0." : `There are no rail rates to this market, so it starts at ${m.swAuto}.`}`;
  }
}

/* ---------------------------------------------------------------- render: about the tool */
const CREDITS = "Developed by Purdue University students Jose Cochon, Rodrigo Dangond, Jack Huckenpoehler, Jacob Lavra, Dominic Monacelli, Justin Vargas as part of the Industrial Engineering senior capstone program.";
function renderAbout() {
  const pm = PM(), p = params(), r = S.report, bf = pm.baseFit;
  const ratio = p.msfCar / p.msfTruck;
  const faq = [
    ["Is our data uploaded anywhere?",
     "No. The CSV is read inside your web browser on your own computer. Nothing is sent to a server, and the data is cleared when you close or reload the page. Only your settings on the Assumptions page are remembered on this computer."],
    ["Why doesn't the price match a carrier's quote exactly?",
     `The tool keeps each carrier's <b>base rate</b>, but applies <b>one current fuel surcharge</b> (${fm(p.fsc, 2)}/mile now) and the plant's standard tarp to every lane, so all lanes are on today's fuel price. A lane's typical price is also the <b>middle (median)</b> carrier, not the cheapest. The Carriers page shows every carrier's own rate.`],
    ["What does “Estimate” mean, and how close is it?",
     `When there are no quotes or shipments for a lane, the tool predicts the price from distance, using the plant's other lanes and nearby lanes in the same region. For ${esc(pm.label)}, truck estimates are typically within about ${pct(bf.mape)} of actual rates. Rail estimates are rougher, so check rail before quoting a lane marked as an estimate.`],
    ["Why is rail usually cheaper?",
     `A railcar carries about ${fn(ratio, 1)} times as much as a truck (${fn(p.msfCar, 0)} vs ${fn(p.msfTruck, 1)} MSF), so the cost per MSF is lower. Rail is slower, though, and the default assumes the customer has a rail siding. If they don't, tick <b>Customer has no rail siding</b> on the Assumptions page to add local delivery trucks.`],
    ["Why does the price per MSF jump when I change the order size?",
     "Trucks and railcars are counted in whole loads and rounded up. A 500 MSF order needs 19 trucks, and the last one is only partly full, so a slightly smaller or larger order can change the cost per MSF."],
    ["What are rail switch routes?",
     "Some rail moves are handed from one railroad to another at a switching city, for example “VIA Chicago, IL”. Each route has its own price; the Lane Quote lists them cheapest first."],
    ["Why does a plant show no price for some cities?",
     "A city only appears for a plant if that plant has shipped or received quotes there, or if it is one of the defined target markets. Target markets are priced for every plant."],
    ["What is the break-even delivered price?",
     `The lowest price per MSF you can charge the customer and still earn the target mill net (${fm(p.millNet, 2)}/MSF) after paying freight: <b>mill net + freight per MSF</b>.`],
    ["Do the map routes affect the price?",
     "No. Routes are drawn from public highway and rail maps so you can see the likely path. Prices always use the miles recorded in the rate data."],
    ["How do we update the data?",
     "Export the latest History and Current Rates report as a CSV and load it on the start screen (or on the Data File page). The Data File page shows what was found, including how many quotes and shipments each plant has."]
  ];
  $("about").innerHTML = `
  <section class="panel about-intro">
    <h2>What the tool does</h2>
    <p>The Sales Logistics Tool estimates what it costs to deliver wallboard from an American Gypsum plant to a customer's market, by <b>truck</b> and by <b>rail</b>, using the company's own shipment history and carrier rate quotes. For any lane it shows which mode is cheaper, how much you save, and the <b>delivered price</b> needed to hit the target mill net.</p>
  </section>

  <h2 class="about-h">How it works, in four steps</h2>
  <div class="steps">
    <div class="panel step"><span class="num">1</span><h3>Load the data</h3><p>Load the History and Current Rates export. Each row is either a <b>carrier quote</b> (no customer or load size) or a <b>shipped load</b>. Customer pickups are left out.</p></div>
    <div class="panel step"><span class="num">2</span><h3>Price the truck</h3><p><b>Truck cost per load = base rate + fuel surcharge × miles + tarp.</b> The base rate comes from carrier quotes for the lane, otherwise from past shipments, otherwise it's estimated.</p></div>
    <div class="panel step"><span class="num">3</span><h3>Price the rail</h3><p>Rail uses the <b>actual rail rates</b> to that market, by switch route. Lanes with no rail rates are estimated from distance.</p></div>
    <div class="panel step"><span class="num">4</span><h3>Compare and decide</h3><p>It works out how many trucks or railcars the order needs, the total and the <b>cost per MSF</b>, picks the cheaper mode, and adds the mill net to get the <b>break-even delivered price</b>.</p></div>
  </div>

  <div class="about-grid">
    <section class="panel">
      <h2>Where each number comes from</h2>
      <div class="table-wrap"><table class="about-tbl">
        <thead><tr><th>Number</th><th>Comes from</th><th>When it's an estimate</th></tr></thead>
        <tbody>
          <tr><td>Truck base rate</td><td>Carrier quotes for the market (the middle carrier). If none, past loads shipped there.</td><td>No quotes or loads: predicted from distance using the plant's other lanes.</td></tr>
          <tr><td>Fuel surcharge</td><td>The typical surcharge in the last two weeks of data (${fm(pm.defaults.fsc, 2)}/mile for ${esc(pm.label)}).</td><td>You can change it on the Assumptions page.</td></tr>
          <tr><td>Tarp</td><td>The plant's typical tarp charge (${fm(pm.defaults.tarp)}).</td><td>—</td></tr>
          <tr><td>Rail rate</td><td>Actual rail rates to the market, shown by switch route.</td><td>No rail rates: predicted from distance (rough).</td></tr>
          <tr><td>Distance</td><td>Road and rail miles recorded in the data.</td><td>No data: straight-line distance × ${isFinite(pm.circ) ? fn(pm.circ, 2) : "—"} (how much longer roads are).</td></tr>
          <tr><td>Transit time</td><td>Rule of thumb: truck ${fn(p.truckMpd)} miles/day; rail ${fn(p.railDays, p.railDays % 1 ? 1 : 0)} days at terminals + ${fn(p.railMpd)} miles/day.</td><td>Always an estimate. The data has no transit times.</td></tr>
        </tbody>
      </table></div>
    </section>
    <section class="panel">
      <h2>Reading the screens</h2>
      <ul class="keylist">
        <li><span class="k"><i class="sw t"></i></span><span><b>Solid bar:</b> priced from real quotes, shipments or rail rates.</span></li>
        <li><span class="k"><i class="sw t est"></i></span><span><b>Striped bar:</b> an estimate, because there are no rates for that lane.</span></li>
        <li><span class="k"><i class="dot hollow"></i></span><span><b>Hollow dot</b> on the map: a market with no rate data (estimated).</span></li>
        <li><span class="k"><i class="hl"></i></span><span><b>Green highlight:</b> the cheaper option, or the lowest-cost plant.</span></li>
        <li><span class="k"><i class="dot ring"></i></span><span><b>Dashed ring:</b> a proposal target market.</span></li>
        <li><span class="k"><i class="ln"></i></span><span><b>Solid line</b> on a map: estimated truck route. <b>Dashed line:</b> estimated rail route.</span></li>
        <li><span class="k"><span class="src model">Estimate</span></span><span>Labels like this show what a price is based on.</span></li>
      </ul>
    </section>
  </div>

  <section class="panel">
    <h2>Common questions</h2>
    <div class="faq">${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>
  </section>

  <div class="about-grid">
    <section class="panel">
      <h2>Data in use</h2>
      <dl class="qd"><dt>File</dt><dd>${esc(S.source.name)}</dd><dt>Dates</dt><dd>${range(r.dateMin, r.dateMax)}</dd><dt>Rows used</dt><dd>${fn(r.used)}</dd>
        <dt>${esc(pm.label)} truck quotes / shipments</dt><dd>${fn(pm.truck.filter(x => x.kind === "quote").length)} / ${fn(pm.truck.filter(x => x.kind === "shipment").length)}</dd>
        <dt>${esc(pm.label)} rail rates</dt><dd>${fn(pm.rail.length)}</dd></dl>
      <p class="note" style="margin-top:10px">Want the full math? The project's methodology document lists every equation.</p>
    </section>
    <section class="panel credits">
      <h2>About this project</h2>
      <p>${CREDITS}</p>
      <p class="note">Map data: Natural Earth and U.S. Census (public domain). Fonts are included with the tool, so it runs without an internet connection.</p>
    </section>
  </div>`;
}

/* ---------------------------------------------------------------- data file */
function reportSummary(r, title) {
  const plants = Object.entries(r.byPlant).sort((a, b) => (b[1].truck + b[1].rail) - (a[1].truck + a[1].rail));
  const skipped = Object.entries(r.skipped);
  return `${title ? `<h3>${title}</h3>` : ""}<dl class="kv"><dt>Rows used</dt><dd><b>${fn(r.used)}</b></dd><dt>Dates</dt><dd>${range(r.dateMin, r.dateMax)}</dd>
    ${skipped.length ? `<dt>Left out</dt><dd>${skipped.map(([k, v]) => `${fn(v)} · ${esc(k)}`).join("<br>")}</dd>` : ""}</dl>
    <div class="table-wrap"><table class="mini"><thead><tr><th class="l">Plant</th><th>Truck shipments</th><th>Truck quotes</th><th>Railcars</th></tr></thead><tbody>
    ${plants.map(([p, v]) => `<tr><td class="l">${esc(C.plants[p] ? C.plants[p].label : p)}${C.plants[p] ? "" : " ⚠"}</td><td>${fn(v.truck - v.quotes)}</td><td>${fn(v.quotes)}</td><td>${fn(v.rail)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
const warnList = r => r.warnings.length ? `<div class="msg warn"><b>Notes</b><ul>${r.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>` : "";
function renderDataView() {
  const s = S.source, r = S.report;
  $("currentSource").innerHTML = `<h2>Currently loaded</h2>
    <dl class="kv"><dt>File</dt><dd><b>${esc(s.name)}</b></dd><dt>Loaded</dt><dd>${s.loadedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} today, in this page only</dd></dl>
    ${reportSummary(r)}${warnList(r)}
    <div class="btns"><button class="btn ghost" id="unloadBtn" type="button">Unload file</button></div>`;
  $("unloadBtn").onclick = unload;
}
function renderColTables() {
  const html = `<thead><tr><th>Column</th><th>Needed?</th><th>Used for</th></tr></thead><tbody>` + [
    ["plant", "Origin plant (matched to config.js)"], ["mode", "TL = truck, RAIL = rail, CPU = customer pickup (left out)"], ["via", "Rail switching city, e.g. “VIA Chicago, IL”. Rail prices are shown per switch route; blank = direct"], ["carrier", "Carrier comparison"],
    ["city", "Destination city"], ["state", "Destination state (full name or code; common misspellings fixed)"], ["zip", "Places a city on the map when its name isn't recognised"],
    ["miles", "Road miles"], ["base", "Line-haul base rate per load"], ["fsc", "Fuel surcharge per mile"], ["tarp", "Tarping charge per load"], ["total", "Total freight cost per load"],
    ["date", "Date ranges and the current fuel surcharge"], ["customer", "Blank = rate quote, filled = shipment"], ["sqft", "MSF per truck / railcar (÷ 1,000)"], ["weight", "Not used yet"]
  ].map(([k, u]) => `<tr><td>${esc(M.COLUMNS[k].label)}</td><td>${M.COLUMNS[k].req ? "Required" : "Optional"}</td><td>${esc(u)}</td></tr>`).join("") + `</tbody>`;
  document.querySelectorAll(".colTable").forEach(t => t.innerHTML = html);
}

// Start screen: load straight away if the file is usable.
async function readFile(file) {
  if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") throw new Error(`${file.name} isn't a CSV. In Excel, use File › Save As › CSV (Comma delimited), then choose that file.`);
  const text = M.decodeBytes(await file.arrayBuffer());
  return { text, ...M.ingest(text) };
}
async function loadFromWelcome(file) {
  const out = $("welcomeResult"); if (!file) return;
  out.innerHTML = `<p class="note">Reading ${esc(file.name)}…</p>`;
  try {
    const f = await readFile(file);
    if (f.report.fatal) { out.innerHTML = `<div class="msg err"><b>This file can't be used.</b> ${esc(f.report.fatal)}</div>`; return; }
    useText(f.text, { name: file.name, loadedAt: new Date() });
    out.innerHTML = ""; $("file0").value = "";
    if (!location.hash || location.hash === "#data") location.hash = "#explore"; else { route(); }
    renderAll();
    toast(`Loaded ${file.name}: ${fn(S.report.used)} rows`);
  } catch (e) { out.innerHTML = `<div class="msg err"><b>Couldn't load the file.</b> ${esc(e.message)}</div>`; }
}
// Data File page: preview, then confirm before replacing the loaded file.
async function previewFile(file) {
  const out = $("uploadResult"); if (!file) return;
  out.innerHTML = `<p class="note">Reading ${esc(file.name)}…</p>`;
  try {
    const f = await readFile(file);
    if (f.report.fatal) { out.innerHTML = `<div class="msg err"><b>This file can't be used.</b> ${esc(f.report.fatal)}</div>`; return; }
    if (!f.records.length) { out.innerHTML = `<div class="msg err"><b>No usable rows.</b> The columns were found, but every row was left out.</div>${reportSummary(f.report)}`; return; }
    S.pending = { text: f.text, name: file.name };
    const cur = S.report, d = f.report.used - cur.used;
    out.innerHTML = `<div class="msg ok"><b>${esc(file.name)} looks good.</b> Check the summary, then click <b>Use this file</b>.</div>
      <p class="mini">Compared with the loaded file: ${d >= 0 ? "+" : "−"}${fn(Math.abs(d))} rows${f.report.dateMax && cur.dateMax ? `, data runs to <b>${fd(f.report.dateMax)}</b> (was ${fd(cur.dateMax)})` : ""}.</p>
      ${reportSummary(f.report, "What's in it")}
      ${!f.report.byPlant[C.defaultPlant] ? `<div class="msg warn">There are no ${esc(C.defaultPlant)} rows in this file.</div>` : ""}
      ${warnList(f.report)}
      <div class="btns"><button class="btn" id="useBtn" type="button">Use this file</button><button class="btn ghost" id="cancelBtn" type="button">Cancel</button></div>`;
    $("useBtn").onclick = () => { try { useText(S.pending.text, { name: S.pending.name, loadedAt: new Date() }); const n = S.pending.name; S.pending = null; $("file").value = ""; renderAll(); $("uploadResult").innerHTML = `<div class="msg ok"><b>Now using ${esc(n)}.</b></div>`; toast(`Loaded ${n}`); } catch (e) { $("uploadResult").innerHTML = `<div class="msg err">${esc(e.message)}</div>`; } };
    $("cancelBtn").onclick = () => { S.pending = null; out.innerHTML = ""; $("file").value = ""; };
  } catch (e) { out.innerHTML = `<div class="msg err"><b>Couldn't read the file.</b> ${esc(e.message)}</div>`; }
}

/* ---------------------------------------------------------------- routing + events */
const VIEWS = ["explore", "quote", "compare", "carriers", "ranking", "assumptions", "about", "data"];
function route() {
  let v = (location.hash || "#explore").slice(1);
  if (v === "method") v = "about"; // old link name
  S.view = VIEWS.includes(v) ? v : "explore";
  for (const id of VIEWS) $("view-" + id).hidden = id !== S.view;
  document.querySelectorAll(".nav a").forEach(a => { if (a.dataset.view === S.view && S.report) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  document.title = S.report ? `${$("view-" + S.view).dataset.title} · Sales Logistics Tool` : "Load data · Sales Logistics Tool";
  $("controls").classList.toggle("hide", S.view === "data" || S.view === "explore" || S.view === "compare");
  $("sidebar").classList.remove("open"); $("menuBtn").setAttribute("aria-expanded", "false");
}
function wireDrop(dropId, inputId, handler) {
  const drop = $(dropId);
  $(inputId).addEventListener("change", e => handler(e.target.files[0]));
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => handler(e.dataTransfer.files[0]));
}
function wire() {
  addEventListener("hashchange", () => { route(); renderAll(); window.scrollTo(0, 0); });
  $("menuBtn").addEventListener("click", () => { const o = $("sidebar").classList.toggle("open"); $("menuBtn").setAttribute("aria-expanded", o); });
  $("plant").addEventListener("change", e => { const name = (market() || {}).name; S.plant = e.target.value; const m = PM().markets.find(x => x.name === name); S.marketId = m ? m.id : null; S.showEst = null; renderAll(); });
  $("region").addEventListener("click", e => { const b = e.target.closest("button[data-region]"); if (!b) return; S.region = b.dataset.region; renderAll(); });
  $("xPlant").addEventListener("click", e => { const b = e.target.closest("button[data-plant]"); if (!b) return; const name = (market() || {}).name; S.plant = b.dataset.plant; const m = PM().markets.find(x => x.name === name); S.marketId = m ? m.id : null; MAPS.explore.hover = null; MAPS.explore.picked = null; renderAll(); });
  $("xRegion").addEventListener("click", e => { const b = e.target.closest("button[data-region]"); if (!b) return; S.region = b.dataset.region; MAPS.explore.hover = null; renderAll(); });
  $("cMarket").addEventListener("change", e => { setDestinationByName(e.target.value); renderAll(); });
  $("cOrder").addEventListener("input", e => { const v = parseFloat(e.target.value); if (v > 0) { S.order = v; $("order").value = v; renderAll(); } });
  $("cRegion").addEventListener("click", e => { const b = e.target.closest("button[data-region]"); if (!b) return; S.region = b.dataset.region; renderAll(); });
  $("cTable").addEventListener("click", e => { const b = e.target.closest("button[data-open]"); if (b) openPlantLane(b.dataset.open, b.dataset.id); });
  $("xDest").addEventListener("change", e => { MAPS.explore.picked = e.target.value || null; renderExplore(); });
  $("emap").addEventListener("mouseleave", () => { if (MAPS.explore.hover) { MAPS.explore.hover = null; renderExplore(); } });
  $("dest").addEventListener("change", e => selectMarket(e.target.value));
  $("order").addEventListener("input", e => { const v = parseFloat(e.target.value); if (v > 0) { S.order = v; renderAll(); } });
  for (const f of AFIELDS) $(f).addEventListener("input", e => { const v = parseFloat(e.target.value); if (isFinite(v)) S.A[f] = v; else delete S.A[f]; renderAll(); });
  $("noSiding").addEventListener("change", e => { S.A.noSiding = e.target.checked; renderAll(); });
  $("swLane").addEventListener("input", e => { const m = market(); if (!m) return; const v = parseInt(e.target.value, 10); if (v >= 0) S.swOverride[m.id] = v; else delete S.swOverride[m.id]; renderAll(); });
  $("resetAssump").addEventListener("click", () => { S.A = {}; S.swOverride = {}; renderAll(); });
  document.querySelectorAll("#rank th").forEach(th => th.addEventListener("click", () => { const k = th.dataset.k; S.sort = { k, dir: S.sort.k === k ? -S.sort.dir : (k === "pop" ? -1 : 1) }; renderRanking(); }));
  const openRow = tr => { if (!tr || !tr.dataset.id) return; S.marketId = tr.dataset.id; S.showEst = null; location.hash = "#quote"; };
  $("rank").tBodies[0].addEventListener("click", e => openRow(e.target.closest("tr")));
  $("rank").tBodies[0].addEventListener("keydown", e => { if (e.key === "Enter") openRow(e.target.closest("tr")); });
  $("copyBtn").addEventListener("click", async () => {
    const t = summaryText();
    try { await navigator.clipboard.writeText(t); toast("Quote summary copied"); }
    catch (e) { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast("Quote summary copied"); } catch (e2) { toast("Couldn't copy. Your browser blocked it."); } ta.remove(); }
  });
  $("printBtn").addEventListener("click", () => { buildPrint(); window.print(); });
  addEventListener("beforeprint", buildPrint);          // Ctrl+P too
  addEventListener("afterprint", () => document.body.classList.remove("printing-quote"));
  wireDrop("drop0", "file0", loadFromWelcome);
  wireDrop("drop", "file", previewFile);
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (S.view === "quote" && S.report) renderQuote(); if (S.view === "explore" && S.report) renderExplore(); if (S.view === "compare" && S.report) renderCompare(); }, 150); });
}

boot();
})();
