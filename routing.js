/* ============================================================================
   ESTIMATED ROUTES
   Finds a likely truck route (Interstates preferred, then US highways) and a
   likely rail corridor between two points, using the networks in routes.js.
   This is for the map only. Freight costs use the miles in the rate data.
   ========================================================================== */
(function () {
"use strict";
const RAD = Math.PI / 180;
const hav = (a, b) => { // [lon, lat]
  const dl = (b[1] - a[1]) * RAD, dn = (b[0] - a[0]) * RAD;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dn / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
};

// Road: trucks favour Interstates, so US highways and junction links "cost" a bit more per mile.
const WEIGHT = { road: { 0: 1, 1: 1.22, 9: 1.6 }, rail: { 0: 1, 9: 1.4 } };

function decode(net, kind) {
  const N = net.n.length / 2, nodes = new Array(N);
  for (let i = 0; i < N; i++) nodes[i] = [net.n[2 * i] / 1000, net.n[2 * i + 1] / 1000];
  const adj = Array.from({ length: N }, () => []);
  const edges = net.e.map(([a, b, miles, cls, nameIdx, flat], id) => {
    const pts = [nodes[a]]; let x = net.n[2 * a], y = net.n[2 * a + 1];
    for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; pts.push([x / 1000, y / 1000]); }
    pts.push(nodes[b]);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
    const scale = cum[cum.length - 1] > 0 ? miles / cum[cum.length - 1] : 1;
    const e = { id, a, b, miles, w: miles * (WEIGHT[kind][cls] || 1.3), cls, name: nameIdx >= 0 ? net.names[nameIdx] : null, pts, cum: cum.map(c => c * scale) };
    adj[a].push(e); adj[b].push(e);
    return e;
  });
  // coarse grid of every vertex for snapping
  const grid = new Map(), G = 0.5;
  edges.forEach(e => e.pts.forEach((p, i) => { const k = Math.floor(p[0] / G) + "," + Math.floor(p[1] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([e, i]); }));
  return { kind, nodes, edges, adj, grid, G };
}

// nearest point on the network to [lon, lat]
function snap(net, p) {
  let best = null, bd = Infinity;
  for (let r = 0; r < 6 && (!best || r <= 1 + Math.ceil(bd / 35)); r++) {
    const gx = Math.floor(p[0] / net.G), gy = Math.floor(p[1] / net.G);
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const cell = net.grid.get((gx + dx) + "," + (gy + dy)); if (!cell) continue;
      for (const [e, i] of cell) { const d = hav(p, e.pts[i]); if (d < bd) { bd = d; best = { e, i, d }; } }
    }
  }
  return best;
}

// tiny binary heap
function Heap() { const h = []; return {
  push(c, v) { h.push([c, v]); let i = h.length - 1; while (i) { const j = (i - 1) >> 1; if (h[j][0] <= h[i][0]) break; [h[i], h[j]] = [h[j], h[i]]; i = j; } },
  pop() { const t = h[0], l = h.pop(); if (h.length) { h[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < h.length && h[a][0] < h[m][0]) m = a; if (b < h.length && h[b][0] < h[m][0]) m = b; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } } return t; },
  get size() { return h.length; } }; }

function route(net, from, to) {
  const s = snap(net, from), t = snap(net, to);
  if (!s || !t) return null;
  const wpm = e => e.w / Math.max(e.miles, 1e-6);
  let path; // list of [edge, fromIdx, toIdx] pieces
  if (s.e === t.e) path = [[s.e, s.i, t.i]];
  else {
    const dist = new Float64Array(net.nodes.length).fill(Infinity), prev = new Array(net.nodes.length);
    const H = Heap();
    const seed = (node, c, piece) => { if (c < dist[node]) { dist[node] = c; prev[node] = { start: piece }; H.push(c, node); } };
    seed(s.e.a, s.e.cum[s.i] * wpm(s.e), [s.e, s.i, 0]);
    seed(s.e.b, (s.e.miles - s.e.cum[s.i]) * wpm(s.e), [s.e, s.i, s.e.pts.length - 1]);
    const endA = t.e.cum[t.i] * wpm(t.e), endB = (t.e.miles - t.e.cum[t.i]) * wpm(t.e);
    let bestCost = Infinity, bestEnd = null;
    while (H.size) {
      const [c, u] = H.pop();
      if (c > dist[u]) continue;
      if (c >= bestCost) break;
      if (u === t.e.a && c + endA < bestCost) { bestCost = c + endA; bestEnd = [u, [t.e, 0, t.i]]; }
      if (u === t.e.b && c + endB < bestCost) { bestCost = c + endB; bestEnd = [u, [t.e, t.e.pts.length - 1, t.i]]; }
      for (const e of net.adj[u]) {
        const v = e.a === u ? e.b : e.a, nc = c + e.w;
        if (nc < dist[v]) { dist[v] = nc; prev[v] = { e, from: u }; H.push(nc, v); }
      }
    }
    if (!bestEnd) return null;
    path = [bestEnd[1]];
    let u = bestEnd[0];
    while (prev[u] && !prev[u].start) { const { e, from } = prev[u]; path.push(e.a === from ? [e, 0, e.pts.length - 1] : [e, e.pts.length - 1, 0]); u = from; }
    path.push(prev[u].start);
    path.reverse();
  }
  // stitch coordinates + miles + highway segments
  const pts = [from], segs = [];
  let miles = hav(from, s.e.pts[s.i]);
  for (const [e, i0, i1] of path) {
    const step = i1 >= i0 ? 1 : -1;
    for (let i = i0; i !== i1 + step; i += step) pts.push(e.pts[i]);
    const segMiles = Math.abs(e.cum[i1] - e.cum[i0]);
    miles += segMiles;
    const last = segs[segs.length - 1];
    if (last && last.name === e.name) last.miles += segMiles; else segs.push({ name: e.name, miles: segMiles });
  }
  pts.push(to); miles += hav(t.e.pts[t.i], to);
  return { pts, miles, segs, offNetStart: s.d, offNetEnd: t.d };
}

// "US-62 → I-44 → I-55": the named highways that carry a meaningful share of the trip, in order
function summary(r, minMiles = 40) {
  if (!r) return [];
  let out = [];
  for (const sg of r.segs) {
    if (!sg.name) continue;
    const last = out[out.length - 1];
    if (last && last.name === sg.name) last.miles += sg.miles; else out.push({ name: sg.name, miles: sg.miles });
  }
  out = out.filter(x => x.miles >= minMiles);
  // drop a short detour between two stretches of the same road (e.g. I-44 → I-244 → I-44 around Tulsa)
  out = out.filter((x, i) => !(i > 0 && i < out.length - 1 && out[i - 1].name === out[i + 1].name && x.miles < 80));
  const merged = [];
  for (const x of out) { const l = merged[merged.length - 1]; if (l && l.name === x.name) l.miles += x.miles; else merged.push({ ...x }); }
  return merged;
}

let NETS = null;
const cache = new Map();
function get(kind) { if (!window.NET) return null; if (!NETS) NETS = {}; if (!NETS[kind]) NETS[kind] = decode(window.NET[kind], kind); return NETS[kind]; }
// from/to as [lat, lon] (same as the rest of the site)
function estimate(kind, fromLL, toLL) {
  const k = kind + fromLL.join() + "|" + toLL.join();
  if (cache.has(k)) return cache.get(k);
  const net = get(kind); if (!net) return null;
  const r = route(net, [fromLL[1], fromLL[0]], [toLL[1], toLL[0]]);
  cache.set(k, r);
  return r;
}
window.Routing = { estimate, summary };
})();
