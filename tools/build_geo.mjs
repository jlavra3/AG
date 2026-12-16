// Rebuilds geo.js: state outlines plus city and ZIP3 locations used to place destinations.
// Setup (once): npm install us-atlas@3.0.1 topojson-client@3.1.0 d3-geo@3.1.1 zipcodes@8.0.0
// Run from the folder with index.html: node tools/build_geo.mjs
import fs from "fs";
import { createRequire } from "module";
import { feature } from "topojson-client";
import { geoPath } from "d3-geo";
import zc from "zipcodes";

const require = createRequire(import.meta.url);
const us = JSON.parse(fs.readFileSync(require.resolve("us-atlas/states-albers-10m.json")));
const path = geoPath(); // the atlas is already projected (Albers USA, 975 x 610)
const round = s => s.replace(/(\d+\.\d)\d+/g, "$1");
const FIPS = {"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};

const states = {};
for (const f of feature(us, us.objects.states).features) if (FIPS[f.id]) states[FIPS[f.id]] = round(path(f));

// City|ST and ZIP3 locations, averaged over their ZIP codes
const city = {}, z3 = {};
for (const k in zc.codes) {
  const c = zc.codes[k];
  if (c.country !== "US" || c.latitude == null) continue;
  (city[c.city.toUpperCase() + "|" + c.state] ||= []).push([c.latitude, c.longitude]);
  (z3[k.slice(0, 3)] ||= []).push([c.latitude, c.longitude]);
}
const avg = a => { let la = 0, lo = 0; for (const p of a) { la += p[0]; lo += p[1]; } return [Math.round(la / a.length * 100) / 100, Math.round(lo / a.length * 100) / 100]; };
const C = {}, Z = {};
for (const k in city) C[k] = avg(city[k]);
for (const k in z3) Z[k] = avg(z3[k]);

const out = `/* Map + location reference data (generated). States: us-atlas 3.0.1 (Albers USA, 975x610, pre-projected).
   Cities and ZIP3 centroids: zipcodes 8.0.0 (city|ST -> [lat, lon], averaged across ZIP codes). Do not hand-edit. */
window.GEO={states:${JSON.stringify(states)},
city:${JSON.stringify(C)},
zip3:${JSON.stringify(Z)}};\n`;
fs.writeFileSync("geo.js", out);
console.log(`geo.js: ${Object.keys(states).length} states, ${Object.keys(C).length} cities, ${Object.keys(Z).length} ZIP3 areas`);
