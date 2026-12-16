"""Rebuilds routes.js: routable road and rail networks for the lower 48 from Natural Earth 10m data.

Usage: python3 tools/build_net.py <folder with ne_10m_roads.geojson and ne_10m_railroads_north_america.geojson> routes.js
Data: https://github.com/nvkelso/natural-earth-vector (geojson folder). Only needed to change the map networks.
"""
import json, math, sys, heapq
from collections import defaultdict
NE = sys.argv[1]; OUT = sys.argv[2]
R = 3958.8
def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    h = math.sin((la2-la1)/2)**2 + math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2
    return 2*R*math.asin(math.sqrt(h))
def in48(p): return -125.5 < p[0] < -66 and 24 < p[1] < 49.6

def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1e-12
    best, bi = -1, 0
    for i in range(1, len(pts)-1):
        p = pts[i]; d = abs(dy*p[0]-dx*p[1]+b[0]*a[1]-b[1]*a[0])/L if L > 1e-12 else math.hypot(p[0]-a[0], p[1]-a[1])
        if d > best: best, bi = d, i
    if best > eps: return rdp(pts[:bi+1], eps)[:-1] + rdp(pts[bi:], eps)
    return [a, b]

def build(lines, link_tol, eps, cross_tol=0.012):
    # lines: list of (coords, cls, name)
    key = lambda p: (round(p[0], 4), round(p[1], 4))
    adj = defaultdict(dict)  # node -> {node: (miles, cls, name)}
    ends = []
    allv = set()
    owner = defaultdict(set)   # vertex -> feature ids
    for fid, (coords, cls, name) in enumerate(lines):
        pts = [key(p) for p in coords if in48(p)]
        pts = [p for i, p in enumerate(pts) if i == 0 or p != pts[i-1]]
        if len(pts) < 2: continue
        for a, b in zip(pts, pts[1:]):
            d = hav(a, b)
            if b not in adj[a] or adj[a][b][1] > cls:
                adj[a][b] = (d, cls, name); adj[b][a] = (d, cls, name)
        ends += [pts[0], pts[-1]]; allv.update(pts)
        for p in pts: owner[p].add(fid)
    # link dangling ends to the nearest vertex on another piece (snapping gaps at junctions)
    cell = link_tol
    grid = defaultdict(list)
    for v in allv: grid[(int(v[0]//cell), int(v[1]//cell))].append(v)
    linked = 0
    for e in ends:
        if len(adj[e]) > 1 and e not in ends[:0]: pass
        gx, gy = int(e[0]//cell), int(e[1]//cell); best, bd = None, 1e9
        near = set(adj[e])
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for v in grid[(gx+dx, gy+dy)]:
                    if v == e or v in near: continue
                    d = math.hypot(v[0]-e[0], v[1]-e[1])
                    if d < bd: bd, best = d, v
        if best is not None and bd <= link_tol and len(adj[e]) <= 1:
            d = hav(e, best); adj[e][best] = (d, 9, None); adj[best][e] = (d, 9, None); linked += 1
    # crossings: roads that cross without sharing a vertex (interchanges) -> link nearby vertices of different features
    xtol = cross_tol; xg = defaultdict(list)
    for v in allv: xg[(int(v[0]//xtol), int(v[1]//xtol))].append(v)
    crossed = 0
    for v in allv:
        gx, gy = int(v[0]//xtol), int(v[1]//xtol); best, bd = None, 1e9
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for u in xg[(gx+dx, gy+dy)]:
                    if u == v or u in adj[v] or (owner[u] & owner[v]): continue
                    d = math.hypot(u[0]-v[0], u[1]-v[1])
                    if d < bd: bd, best = d, u
        if best is not None and bd <= xtol:
            d = hav(v, best); adj[v][best] = (d, 9, None); adj[best][v] = (d, 9, None); crossed += 1
    print("crossing links", crossed, file=sys.stderr)
    # keep largest component
    seen, comps = set(), []
    for s in adj:
        if s in seen: continue
        st, comp = [s], []; seen.add(s)
        while st:
            x = st.pop(); comp.append(x)
            for y in adj[x]:
                if y not in seen: seen.add(y); st.append(y)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    keep = set(comps[0])
    print("vertices", len(adj), "linked", linked, "largest comp", len(comps[0]), "next", [len(c) for c in comps[1:5]], file=sys.stderr)
    # contract degree-2 chains with same class/name into edges
    junction = {v for v in keep if len(adj[v]) != 2 or len({(c, n) for (_, c, n) in adj[v].values()}) > 1}
    edges, done = [], set()
    for j in junction:
        for nb in adj[j]:
            if (j, nb) in done: continue
            path, miles, prev, cur = [j], 0.0, j, nb
            cls, name = adj[j][nb][1], adj[j][nb][2]
            while True:
                d, c, n = adj[prev][cur]; miles += d; path.append(cur); done.add((prev, cur)); done.add((cur, prev))
                if cur in junction: break
                nxt = [y for y in adj[cur] if y != prev]
                if not nxt: break
                prev, cur = cur, nxt[0]
                if cur == path[0] and len(path) > 2: path.append(cur); break
            edges.append((path[0], path[-1], miles, cls, name, rdp(path, eps)))
    nodes = sorted({e[0] for e in edges} | {e[1] for e in edges})
    idx = {n: i for i, n in enumerate(nodes)}
    names = sorted({e[4] for e in edges if e[4]})
    nidx = {n: i for i, n in enumerate(names)}
    q = lambda v: round(v * 1000)
    out_nodes = [x for n in nodes for x in (q(n[0]), q(n[1]))]
    out_edges = []
    for a, b, miles, cls, name, poly in edges:
        flat = []
        px, py = q(poly[0][0]), q(poly[0][1])
        for p in poly[1:-1]:
            x, y = q(p[0]), q(p[1]); flat += [x - px, y - py]; px, py = x, y
        out_edges.append([idx[a], idx[b], round(miles, 1), cls, nidx.get(name, -1), flat])
    print("nodes", len(nodes), "edges", len(edges), "poly pts", sum(len(e[5]) for e in edges), file=sys.stderr)
    return {"n": out_nodes, "e": out_edges, "names": names}

# roads: Interstate (cls 0) + US highways (cls 1)
roads = json.load(open(f"{NE}/ne_10m_roads.geojson"))["features"]
lines = []
for f in roads:
    p = f["properties"]
    if p.get("sov_a3") != "USA" or p.get("type") == "Ferry Route": continue
    lv = p.get("level")
    if lv not in ("Interstate", "Federal") and not (lv is None and p.get("type") in ("Major Highway", "Beltway", "Bypass")): continue
    cls = 0 if lv == "Interstate" else 1
    name = p.get("name")
    name = (("I-" if cls == 0 else "US-") + name) if name else None
    g = f["geometry"]; parts = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
    for c in parts: lines.append((c, cls, name))
road = build(lines, 0.06, 0.004)
rails = json.load(open(f"{NE}/ne_10m_railroads_north_america.geojson"))["features"]
rl = []
for f in rails:
    if f["properties"].get("sov_a3") not in ("USA", None): continue
    g = f["geometry"]; parts = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
    for c in parts: rl.append((c, 0, None))
rail = build(rl, 0.06, 0.004)
txt = ("/* Routable networks for drawing estimated routes (generated by build_net.py; do not hand-edit).\n"
       "   Roads: Interstates + US highways. Rail: main lines (all railroads). Source: Natural Earth 10m (public domain).\n"
       "   n = node lon/lat x1000; e = [from, to, miles, class (0 interstate, 1 US hwy, 9 junction link), name index, polyline deltas x1000]. */\n"
       "window.NET=" + json.dumps({"road": road, "rail": rail}, separators=(",", ":")) + ";\n")
open(OUT, "w").write(txt)
print("bytes", len(txt), file=sys.stderr)
