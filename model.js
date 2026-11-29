/* ============================================================================
   DATA + RATE MODEL
   Reads the client's freight CSV, cleans it, and works out every number the
   site shows. Nothing here needs editing for routine data updates.
   ========================================================================== */
(function () {
"use strict";

/* ---------------------------------------------------------------- text + CSV */

// Excel exports from the client are Windows-1252 (curly apostrophes etc.).
// Try strict UTF-8 first, fall back to Windows-1252.
function decodeBytes(buf) {
  const bytes = new Uint8Array(buf);
  let start = (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) ? 3 : 0;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(start)); }
  catch (e) { return new TextDecoder("windows-1252").decode(bytes); }
}

function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false, i = 0; const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } q = false; i++; continue; }
      f += ch; i++; continue;
    }
    if (ch === '"') { q = true; i++; continue; }
    if (ch === ",") { row.push(f); f = ""; i++; continue; }
    if (ch === "\r") { i++; continue; }
    if (ch === "\n") { row.push(f); rows.push(row); row = []; f = ""; i++; continue; }
    f += ch; i++;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows;
}

/* ---------------------------------------------------------------- columns */

const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
// field -> accepted header spellings (normalised: lowercase, letters/digits only)
const COLUMNS = {
  plant:    { req: true,  names: ["plant", "origin", "originplant", "shipfrom"], label: "Plant" },
  date:     { req: false, names: ["shipconfirmdatetime", "shipconfirmdate", "shipdate", "date"], label: "Ship Confirm Date/Time" },
  carrier:  { req: true,  names: ["serviceprovidername", "carrier", "carriername", "serviceprovider"], label: "Service Provider Name" },
  mode:     { req: true,  names: ["mode", "shipvia", "transportmode"], label: "Mode" },
  customer: { req: false, names: ["shiptoname", "customer", "customername"], label: "Ship-To Name" },
  city:     { req: true,  names: ["shiptocity", "city", "destcity"], label: "Ship-To City" },
  state:    { req: true,  names: ["shiptostate", "state", "deststate"], label: "Ship-To State" },
  zip:      { req: false, names: ["shiptozip", "zip", "zipcode", "postalcode"], label: "Ship-To Zip" },
  miles:    { req: true,  names: ["miles", "truckmileage", "mileage", "distance"], label: "Miles" },
  base:     { req: false, names: ["base", "baserate", "linehaul"], label: "Base" },
  fsc:      { req: false, names: ["fsc", "fuelsurcharge", "fuel"], label: "FSC" },
  tarp:     { req: false, names: ["tarp", "tarping", "tarpcharge"], label: "Tarp" },
  total:    { req: true,  names: ["freightcost", "totalfreightcost", "total", "rate"], label: "Freight Cost" },
  weight:   { req: false, names: ["shipmenttotalweight", "weight", "totalweight"], label: "Shipment Total Weight" },
  sqft:     { req: false, names: ["volsqft", "sqft", "squarefeet", "volume"], label: "Vol SQFT" },
  via:      { req: false, names: ["switchingcityrail", "switchingcity", "switchcity", "railswitchingcity", "via"], label: "Switching City (Rail)" }
};

function findHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const names = rows[r].map(norm);
    if (names.includes("plant") && names.some(x => COLUMNS.total.names.includes(x))) return r;
  }
  // fall back: first row that has the most recognisable column names
  let best = -1, bestHits = 0;
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const names = rows[r].map(norm);
    const hits = Object.values(COLUMNS).filter(c => c.names.some(x => names.includes(x))).length;
    if (hits > bestHits) { best = r; bestHits = hits; }
  }
  return bestHits >= 5 ? best : -1;
}

const toNum = v => {
  if (v == null) return NaN;
  const s = String(v).replace(/[$,\s]/g, "");
  if (s === "" || s === "-") return NaN;
  const x = Number(s);
  return isFinite(x) ? x : NaN;
};

/* ---------------------------------------------------------------- places */

const STATE_NAMES = { AL:"ALABAMA",AK:"ALASKA",AZ:"ARIZONA",AR:"ARKANSAS",CA:"CALIFORNIA",CO:"COLORADO",CT:"CONNECTICUT",DE:"DELAWARE",DC:"DISTRICT OF COLUMBIA",FL:"FLORIDA",GA:"GEORGIA",HI:"HAWAII",ID:"IDAHO",IL:"ILLINOIS",IN:"INDIANA",IA:"IOWA",KS:"KANSAS",KY:"KENTUCKY",LA:"LOUISIANA",ME:"MAINE",MD:"MARYLAND",MA:"MASSACHUSETTS",MI:"MICHIGAN",MN:"MINNESOTA",MS:"MISSISSIPPI",MO:"MISSOURI",MT:"MONTANA",NE:"NEBRASKA",NV:"NEVADA",NH:"NEW HAMPSHIRE",NJ:"NEW JERSEY",NM:"NEW MEXICO",NY:"NEW YORK",NC:"NORTH CAROLINA",ND:"NORTH DAKOTA",OH:"OHIO",OK:"OKLAHOMA",OR:"OREGON",PA:"PENNSYLVANIA",RI:"RHODE ISLAND",SC:"SOUTH CAROLINA",SD:"SOUTH DAKOTA",TN:"TENNESSEE",TX:"TEXAS",UT:"UTAH",VT:"VERMONT",VA:"VIRGINIA",WA:"WASHINGTON",WV:"WEST VIRGINIA",WI:"WISCONSIN",WY:"WYOMING" };
const NAME_TO_ST = {}; for (const k in STATE_NAMES) NAME_TO_ST[STATE_NAMES[k]] = k;

function lev(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const stateCache = {};
function stateCode(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  if (s in stateCache) return stateCache[s];
  let out = null;
  if (s.length === 2 && STATE_NAMES[s]) out = s;
  else if (NAME_TO_ST[s]) out = NAME_TO_ST[s];
  else { // misspellings in the export, e.g. "LOWA", "CONNETICUT", "MASSACHUSSETS"
    let best = null, bd = 3;
    for (const name in NAME_TO_ST) { const d = lev(s, name); if (d < bd) { bd = d; best = name; } }
    if (best && bd <= 2) out = NAME_TO_ST[best];
  }
  return (stateCache[s] = out);
}

function cityKey(city) { return String(city || "").toUpperCase().replace(/\s+/g, " ").trim(); }
const titleCase = s => String(s).toLowerCase().replace(/\b([a-z])/g, (m, c) => c.toUpperCase()).replace(/\bMc([a-z])/g, (m, c) => "Mc" + c.toUpperCase());

function cityVariants(c) {
  const v = [c];
  const noDot = c.replace(/\./g, "");
  v.push(noDot);
  if (/^ST\.? /.test(c)) v.push(c.replace(/^ST\.? /, "SAINT "));
  if (/^SAINT /.test(c)) v.push(c.replace(/^SAINT /, "ST. "), c.replace(/^SAINT /, "ST "));
  if (/^FT\.? /.test(c)) v.push(c.replace(/^FT\.? /, "FORT "));
  if (/^MT\.? /.test(c)) v.push(c.replace(/^MT\.? /, "MOUNT "));
  if (/ ST\.? /.test(c)) v.push(c.replace(/ ST\.? /, " SAINT "), c.replace(/ ST\.? /, " ST "));
  return v;
}
const geoCache = {};
// -> [lat, lon] or null. Uses the city name first, then the ZIP3 area.
function locate(city, st, zip) {
  const G = window.GEO; if (!G) return null;
  const k = city + "|" + st + "|" + (zip || "");
  if (k in geoCache) return geoCache[k];
  let out = null;
  for (const c of cityVariants(city)) { const hit = G.city[c + "|" + st]; if (hit) { out = hit; break; } }
  if (!out && zip) {
    const z = String(zip).replace(/\D/g, "");
    if (z.length >= 3) { const z5 = z.padStart(5, "0"); out = G.zip3[z5.slice(0, 3)] || null; }
  }
  return (geoCache[k] = out);
}

const RAD = Math.PI / 180;
function miles(a, b) { // straight-line miles between [lat,lon] pairs
  const dl = (b[0] - a[0]) * RAD, dn = (b[1] - a[1]) * RAD;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dn / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

/* ---------------------------------------------------------------- ingest */

function parseDate(s) {
  s = String(s || "").trim(); if (!s) return null;
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const d = new Date(y, +m[1] - 1, +m[2]); return isNaN(d) ? null : d; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(s); return isNaN(d) ? null : d;
}

function plantName(raw) {
  const s = String(raw || "").trim(); if (!s) return null;
  for (const k in CONFIG.plants) if (k.toLowerCase() === s.toLowerCase()) return k;
  return titleCase(s);
}

function modeOf(raw) {
  const s = norm(raw);
  if (["tl", "t", "truck", "truckload", "ftl", "ltl", "flatbed"].includes(s)) return "truck";
  if (["rail", "r", "railcar", "boxcar"].includes(s)) return "rail";
  if (["cpu", "pickup", "customerpickup"].includes(s)) return "pickup";
  return null;
}

/* Turns CSV text into clean records + a report of what was read and skipped. */
function ingest(text) {
  const rows = parseCSV(text);
  const report = { totalLines: rows.length, headerRow: -1, missing: [], found: {}, skipped: {}, warnings: [], used: 0 };
  const hr = findHeader(rows);
  report.headerRow = hr;
  if (hr < 0) { report.fatal = "Couldn't find the header row. The file needs columns named Plant, Mode, Miles, Freight Cost (and the others listed below)."; return { records: [], report }; }
  const names = rows[hr].map(norm);
  const idx = {};
  for (const f in COLUMNS) {
    const i = names.findIndex(x => COLUMNS[f].names.includes(x));
    if (i >= 0) { idx[f] = i; report.found[f] = rows[hr][i].trim(); }
    else if (COLUMNS[f].req) report.missing.push(COLUMNS[f].label);
  }
  if (report.missing.length) { report.fatal = "Missing required column(s): " + report.missing.join(", ") + "."; return { records: [], report }; }

  const skip = r => { report.skipped[r] = (report.skipped[r] || 0) + 1; };
  const records = []; let noGeo = 0, dupes = 0; const seen = new Set();
  const get = (r, f) => idx[f] == null ? "" : (r[idx[f]] == null ? "" : String(r[idx[f]]).trim());

  for (let i = hr + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some(v => String(v).trim() !== "")) continue; // blank line
    const plant = plantName(get(r, "plant"));
    if (!plant) { skip("No plant"); continue; }
    const mode = modeOf(get(r, "mode"));
    if (!mode) { skip("Unknown mode"); continue; }
    if (mode === "pickup") { skip("Customer pickup (CPU) — not a freight lane"); continue; }
    const mi = toNum(get(r, "miles")), total = toNum(get(r, "total"));
    if (!(mi > 0)) { skip("Missing or zero miles"); continue; }
    if (!(total > 0)) { skip("Missing or zero freight cost"); continue; }
    const st = stateCode(get(r, "state"));
    if (!st) { skip("Unrecognised state"); continue; }
    const city = cityKey(get(r, "city").split(/[,;\/]/)[0]); // multi-stop loads ("BEATRICE,COLUMBUS") -> first stop
    if (!city) { skip("No destination city"); continue; }

    let base = toNum(get(r, "base")); const fscRate = toNum(get(r, "fsc")); const tarpIn = toNum(get(r, "tarp"));
    const fscAmt = fscRate > 0 ? fscRate * mi : 0;
    if (idx.base != null && get(r, "base") !== "" && !isFinite(base)) report.badBase = (report.badBase || 0) + 1;
    // Tarp is listed on some rows where the total doesn't include it (mostly rail). Count it only if it's in the total.
    let tarp = 0;
    if (tarpIn > 0) {
      if (isFinite(base)) tarp = Math.abs(total - (base + fscAmt + tarpIn)) <= Math.abs(total - (base + fscAmt)) ? tarpIn : 0;
      else tarp = tarpIn;
    }
    if (!isFinite(base)) base = Math.max(0, total - fscAmt - tarp);
    const other = total - base - fscAmt - tarp;

    const zip = get(r, "zip");
    // rail switching city, e.g. "VIA East St. Louis, IL" -> { name: "East St. Louis, IL", ll }
    let via = null;
    const viaRaw = get(r, "via").replace(/^\s*via\b[\s:.-]*/i, "").trim();
    if (viaRaw) {
      const mm = viaRaw.match(/^(.*?)[,\s]+([A-Za-z]{2}|[A-Za-z ]{4,})$/);
      const vCity = mm ? cityKey(mm[1]) : cityKey(viaRaw), vSt = mm ? stateCode(mm[2]) : null;
      via = { name: mm && vSt ? titleCase(vCity) + ", " + vSt : viaRaw, ll: vSt ? locate(vCity, vSt, "") : null };
    }
    const customer = get(r, "customer"), sqft = toNum(get(r, "sqft"));
    const kind = (!customer && !(sqft > 0)) ? "quote" : "shipment";
    const ll = locate(city, st, zip);
    if (!ll) noGeo++;

    const sig = r.join("\u0001");
    if (seen.has(sig)) dupes++; else seen.add(sig);

    records.push({
      plant, mode, kind, carrier: titleCaseCarrier(get(r, "carrier")), customer, via,
      city, st, zip, ll, miles: mi, total, base, fscRate: fscRate > 0 ? fscRate : 0, fscAmt, tarp, tarpListed: tarpIn > 0 ? tarpIn : 0,
      other: Math.abs(other) < 1 ? 0 : other,
      msf: sqft > 0 ? sqft / 1000 : NaN, date: parseDate(get(r, "date"))
    });
  }
  report.used = records.length;
  report.noGeo = noGeo; report.dupes = dupes;
  const dates = records.map(r => r.date).filter(Boolean).sort((a, b) => a - b);
  report.dateMin = dates[0] || null; report.dateMax = dates[dates.length - 1] || null;
  report.byPlant = {};
  for (const r of records) {
    const p = report.byPlant[r.plant] || (report.byPlant[r.plant] = { shipments: 0, quotes: 0, truck: 0, rail: 0 });
    p[r.kind === "quote" ? "quotes" : "shipments"]++; p[r.mode]++;
  }
  report.unknownPlants = Object.keys(report.byPlant).filter(p => !CONFIG.plants[p]);
  if (report.unknownPlants.length) report.warnings.push(`Plant(s) not in config.js: ${report.unknownPlants.join(", ")}. They appear in tables, but without a map location.`);
  if (noGeo) report.warnings.push(`${noGeo.toLocaleString()} rows have a city we couldn't place on the map (misspelt city and no usable ZIP). They still count toward their plant's rate model but not toward any market.`);
  if (report.badBase) report.warnings.push(`${report.badBase} row(s) had an unreadable Base value (e.g. #VALUE!); base was worked out as Freight Cost − FSC − Tarp.`);
  if (dupes) report.warnings.push(`${dupes.toLocaleString()} rows are exact copies of another row. They're kept (often separate loads of the same order on the same day).`);
  return { records, report };
}

const CARRIER_FIX = { "Llc": "LLC", "Inc": "Inc", "Bnsf": "BNSF", "Csx": "CSX", "Ew": "EW", "P & S": "P&S", "Tmc": "TMC", "Ta": "TA" };
function titleCaseCarrier(s) {
  let t = titleCase(String(s).replace(/\s+/g, " ").trim());
  t = t.replace(/\b(Llc|Bnsf|Csx|Tmc|Ta)\b/g, m => CARRIER_FIX[m]).replace(/\bP & S\b/, "P&S").replace(/\bE\.w\./i, "E.W.");
  t = t.replace(/,?\s+(LLC|Inc\.?|Company)$/i, "").replace(/,?\s+(LLC|Inc\.?)$/i, "").replace(/,$/, "");
  return t;
}

/* ---------------------------------------------------------------- statistics */

const median = a => { const s = a.filter(isFinite).slice().sort((x, y) => x - y); const n = s.length; if (!n) return NaN; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const mean = a => { const s = a.filter(isFinite); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : NaN; };
function fitLine(pts) { // pts: [x, y, weight]
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [x, y, w = 1] of pts) { sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y; }
  const den = sw * sxx - sx * sx; if (!sw || Math.abs(den) < 1e-9) return null;
  const b = (sw * sxy - sx * sy) / den, a = (sy - b * sx) / sw;
  const my = sy / sw; let ssr = 0, sst = 0, ape = 0, apeW = 0;
  for (const [x, y, w = 1] of pts) { const p = a + b * x; ssr += w * (y - p) ** 2; sst += w * (y - my) ** 2; if (y > 0) { ape += w * Math.abs(y - p) / y; apeW += w; } }
  return { a, b, r2: sst ? 1 - ssr / sst : 0, mape: apeW ? ape / apeW : NaN, n: pts.length };
}
function groupBy(arr, keyFn) { const m = new Map(); for (const x of arr) { const k = keyFn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }

/* ---------------------------------------------------------------- plant model */

const marketState = name => { const m = String(name).match(/,\s*([A-Z]{2})/); return m ? m[1] : null; };

/* Everything about one plant that doesn't depend on the user's assumptions. */
function buildPlant(all, plant) {
  const P = CONFIG.plants[plant] || null;
  const origin = P ? [P.lat, P.lon] : null;
  const recs = all.filter(r => r.plant === plant);
  const truck = recs.filter(r => r.mode === "truck");
  const rail = recs.filter(r => r.mode === "rail");
  const dates = recs.map(r => r.date).filter(Boolean).sort((a, b) => a - b);
  const lastDate = dates[dates.length - 1] || null;

  // --- data-driven defaults
  const recentCut = lastDate ? new Date(lastDate.getTime() - 14 * 864e5) : null;
  const recentFsc = truck.filter(r => r.fscRate > 0 && (!recentCut || (r.date && r.date >= recentCut))).map(r => r.fscRate);
  const fscNow = median(recentFsc.length ? recentFsc : truck.filter(r => r.fscRate > 0).map(r => r.fscRate));
  const tarpNow = median(truck.filter(r => r.tarpListed > 0).map(r => r.tarpListed));
  const msfTruck = mean(truck.filter(r => r.kind === "shipment" && r.msf > 3 && r.msf < 60).map(r => r.msf));
  const msfCar = mean(rail.filter(r => r.msf > 20).map(r => r.msf));
  const localLoads = truck.filter(r => r.miles < 60 && r.kind === "shipment").map(r => r.total);
  // no short local loads for this plant -> use every plant's, then a flat fallback
  let localTruck = median(localLoads);
  if (!isFinite(localTruck)) localTruck = median(all.filter(r => r.mode === "truck" && r.kind === "shipment" && r.miles < 60).map(r => r.total));
  if (!isFinite(localTruck)) localTruck = 550;

  // --- road miles vs straight-line
  const circ = origin ? median(truck.filter(r => r.ll).map(r => { const d = miles(origin, r.ll); return d > 50 ? r.miles / d : NaN; })) : NaN;

  // --- truck base-rate line: base $/load = a + b x miles, one point per destination city (and kind), weighted by sqrt(loads)
  const lanes = [];
  for (const [, g] of groupBy(truck.filter(r => r.miles >= 100), r => r.city + "|" + r.st + "|" + r.kind)) {
    lanes.push({ city: g[0].city, st: g[0].st, ll: g[0].ll, kind: g[0].kind, n: g.length, mi: median(g.map(r => r.miles)), base: median(g.map(r => r.base)) });
  }
  const baseFit = fitLine(lanes.map(l => [l.mi, l.base, Math.sqrt(l.n)])) || { a: 0, b: 2, r2: 0, mape: .2, n: 0 };
  const modelBase = mi => Math.max(150, baseFit.a + baseFit.b * mi);

  // --- carrier index: each carrier's median of (its base / line), long-haul loads
  const carrierStats = [];
  for (const [name, g] of groupBy(truck, r => r.carrier)) {
    const lh = g.filter(r => r.miles >= 100);
    carrierStats.push({
      name, n: g.length, quotes: g.filter(r => r.kind === "quote").length, shipments: g.filter(r => r.kind === "shipment").length,
      idx: lh.length >= CONFIG.minCarrierLoads ? median(lh.map(r => r.base / modelBase(r.miles))) : null,
      maxMi: Math.max(...g.map(r => r.miles))
    });
  }
  carrierStats.sort((a, b) => (a.idx ?? 9) - (b.idx ?? 9));

  // --- rail: this plant's railroad, fitted on that railroad's cars from every plant
  const railroad = rail.length ? [...groupBy(rail, r => r.carrier)].sort((a, b) => b[1].length - a[1].length)[0][0] : null;
  const fam = c => String(c).split(/[\/\s]/)[0].toUpperCase();
  const rrRows = railroad ? all.filter(r => r.mode === "rail" && fam(r.carrier) === fam(railroad)) : [];
  const railLanes = [];
  for (const [, g] of groupBy(rrRows, r => r.plant + "|" + r.city + "|" + r.st)) railLanes.push({ plant: g[0].plant, city: g[0].city, st: g[0].st, n: g.length, mi: median(g.map(r => r.miles)), cost: median(g.map(r => r.total)) });
  const railFit = railLanes.length >= 3 ? fitLine(railLanes.map(l => [l.mi, l.cost, Math.sqrt(l.n)])) : null;

  // --- markets
  const radius = CONFIG.marketRadiusMiles;
  const markets = CONFIG.markets.map(m => ({ id: "m:" + m.name, name: m.name, st: marketState(m.name), ll: [m.lat, m.lon], key: !!m.key, pop: m.pop ?? null, swDefault: m.sw ?? 1, curated: true, rows: [] }));
  const auto = new Map();
  for (const r of recs) {
    if (!r.ll) continue;
    let best = null, bd = radius;
    for (const m of markets) { if (!m.curated) continue; const d = miles(r.ll, m.ll); if (d <= bd) { bd = d; best = m; } }
    if (best) { best.rows.push(r); continue; }
    const k = r.city + "|" + r.st;
    if (!auto.has(k)) auto.set(k, { id: "c:" + k, name: titleCase(r.city) + ", " + r.st, st: r.st, ll: r.ll, key: false, pop: null, swDefault: 1, curated: false, rows: [] });
    auto.get(k).rows.push(r);
  }
  for (const m of auto.values()) markets.push(m);

  for (const m of markets) {
    const t = m.rows.filter(r => r.mode === "truck"), rl = m.rows.filter(r => r.mode === "rail");
    m.truckRows = t; m.railRows = rl;
    m.quotes = t.filter(r => r.kind === "quote"); m.ships = t.filter(r => r.kind === "shipment");
    m.straight = origin ? miles(origin, m.ll) : NaN;
    const dataMi = median(t.map(r => r.miles));
    const railMi = median(rl.map(r => r.miles));
    if (isFinite(dataMi)) { m.mi = dataMi; m.miSource = "data"; }
    else if (isFinite(railMi)) { m.mi = railMi; m.miSource = "data"; }
    else if (isFinite(m.straight) && isFinite(circ)) { m.mi = m.straight * circ; m.miSource = "est"; }
    else { m.mi = NaN; m.miSource = "none"; }

    // per-carrier lane rates: quotes win over shipments (they're the current price)
    m.laneCarriers = [];
    for (const [name, g] of groupBy(t, r => r.carrier)) {
      const q = g.filter(r => r.kind === "quote"), s = g.filter(r => r.kind === "shipment"), use = q.length ? q : s;
      const ds = use.map(r => r.date).filter(Boolean).sort((a, b) => a - b);
      m.laneCarriers.push({ name, source: q.length ? "quote" : "shipment", n: use.length, base: median(use.map(r => r.base)), mi: median(use.map(r => r.miles)), last: ds[ds.length - 1] || null, first: ds[0] || null });
    }
    // typical base for the lane
    if (m.quotes.length) { m.basis = "quote"; m.laneBase = median(m.laneCarriers.filter(c => c.source === "quote").map(c => c.base)); }
    else if (m.ships.length) { m.basis = "shipment"; m.laneBase = median(m.ships.map(r => r.base)); }
    else if (isFinite(m.mi)) {
      m.basis = "model";
      // regional adjustment: how far nearby lanes sit above/below the plant-wide line
      const near = lanes.filter(l => l.ll && miles(l.ll, m.ll) <= CONFIG.regionalRadiusMiles);
      const ratios = near.map(l => l.base / modelBase(l.mi));
      m.regional = near.length >= 2 ? median(ratios) : 1;
      m.regionalN = near.length;
      m.laneBase = modelBase(m.mi) * m.regional;
    } else { m.basis = "none"; m.laneBase = NaN; }

    // rail per car
    if (rl.length && railroad) {
      // every rail move from this plant starts on its railroad; interline carriers ("BNSF/CSX") hand off at the switching city
      m.railBasis = "history"; m.railCar = median(rl.map(r => r.total)); m.railN = rl.length; m.railCarrier = railroad;
    } else if (railFit && isFinite(m.mi)) { m.railBasis = "model"; m.railCar = railFit.a + railFit.b * m.mi; m.railN = 0; m.railCarrier = railroad; }
    else { m.railBasis = "none"; m.railCar = NaN; m.railN = 0; }
    m.swAuto = m.railBasis === "history" ? 0 : m.swDefault;
    // rail price by switching route (Direct, VIA Chicago, VIA East St. Louis...)
    m.railRoutes = [];
    if (m.railBasis === "history") {
      for (const [k, g] of groupBy(rl, r => r.via ? r.via.name : "")) {
        const t = g.map(r => r.total), ds = g.map(r => r.date).filter(Boolean).sort((a, b) => a - b);
        const carriers = [...new Set(g.map(r => r.carrier))];
        m.railRoutes.push({ via: k || null, viaLL: g[0].via ? g[0].via.ll : null, n: g.length, car: median(t), lo: Math.min(...t), hi: Math.max(...t), mi: median(g.map(r => r.miles)), carriers, last: ds[ds.length - 1] || null });
      }
      m.railRoutes.sort((a, b) => a.car - b.car);
      m.railMi = median(rl.map(r => r.miles));
    } else m.railMi = NaN;
    const all = m.rows.map(r => r.date).filter(Boolean).sort((a, b) => a - b);
    m.firstDate = all[0] || null; m.lastDate = all[all.length - 1] || null;
  }

  return {
    plant, label: P ? P.label : plant, origin, recs, truck, rail, lastDate, firstDate: dates[0] || null,
    defaults: { fsc: fscNow, tarp: tarpNow, msfTruck, msfCar, localTruck },
    circ, lanes, baseFit, modelBase, carrierStats, railroad, railLanes, railFit, markets: markets.filter(m => isFinite(m.mi))
  };
}

/* ---------------------------------------------------------------- quoting */

// p = resolved assumptions { order, millNet, fsc, tarp, baseChg, railChg, swCharge, msfTruck, msfCar, noSiding, localTruck, swOverride }
function quote(PM, m, p, carrier) {
  let base = m.laneBase, source = m.basis, n = 0;
  if (carrier) { base = carrier.base; source = carrier.source; n = carrier.n; }
  const perTruck = { base: base * (1 + p.baseChg), fsc: p.fsc * m.mi, tarp: p.tarp };
  perTruck.total = perTruck.base + perTruck.fsc + perTruck.tarp;
  const trucks = Math.ceil(p.order / p.msfTruck);
  const tTot = perTruck.total * trucks;

  const lc = m.laneCarriers.map(c => (c.base * (1 + p.baseChg)) + p.fsc * m.mi + p.tarp);
  let lo, hi;
  if (lc.length >= 2) { lo = Math.min(...lc); hi = Math.max(...lc); }
  else { const e = isFinite(PM.baseFit.mape) ? Math.max(.08, PM.baseFit.mape) : .15; lo = perTruck.total * (1 - e); hi = perTruck.total * (1 + e); }

  const swn = p.swOverride[m.id] != null ? p.swOverride[m.id] : m.swAuto;
  const perCar = m.railCar * (1 + p.railChg) + swn * p.swCharge;
  const cars = Math.ceil(p.order / p.msfCar);
  const last = p.noSiding ? Math.ceil(p.order / p.msfTruck) * p.localTruck : 0;
  const rTot = isFinite(perCar) ? perCar * cars + last : NaN;
  const tMsf = tTot / p.order, rMsf = rTot / p.order;
  const best = isFinite(rMsf) ? Math.min(tMsf, rMsf) : tMsf;
  return { perTruck, trucks, tTot, tMsf, lo, hi, source, n, perCar, cars, swn, last, rTot, rMsf, best, cheaper: isFinite(rMsf) && rMsf < tMsf ? "rail" : "truck", breakEven: p.millNet + best, days: Math.max(1, Math.ceil(m.mi / 500)) };
}

// Every carrier for a lane: its own lane rate when it has one, else its index x the lane's typical base.
function carriersForLane(PM, m) {
  const out = [], seen = new Set();
  for (const c of m.laneCarriers) {
    const st = PM.carrierStats.find(x => x.name === c.name);
    out.push({ ...c, idx: st ? st.idx : null, maxMi: st ? st.maxMi : c.mi, est: false }); seen.add(c.name);
  }
  for (const st of PM.carrierStats) {
    if (seen.has(st.name) || st.idx == null) continue;
    out.push({ name: st.name, source: "index", n: st.n, base: m.laneBase * st.idx, idx: st.idx, maxMi: st.maxMi, est: true, beyond: st.maxMi < m.mi * 0.85 });
  }
  return out;
}

window.Model = { decodeBytes, parseCSV, ingest, buildPlant, quote, carriersForLane, COLUMNS, miles, median, mean, titleCase, STATE_NAMES, locate };
})();
