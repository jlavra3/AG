# Sales Logistics Tool (American Gypsum)

Sales logistics tool: delivered freight estimates (truck vs rail) from the Duke, OK plant (and other plants)
to Midwest markets, calculated from the client's "History and Current Rates" CSV export.

| Folder | What it is |
|---|---|
| `/` (root) | **v2**, the current site. No data on the server: the user loads the CSV in the browser each visit. See `README.txt`. |
| `v1-server-data/` | v1: same model, reads `rates.csv` from the server folder (the CSV is not in this repo). |
| `prototype/` | Original prototype: `midwest_freight_map.html`, `rate_model.py`, Colorado lane table and map. |
| `data/` | The client's "History and Current Rates" export (load this CSV into the v2 site). |
| `fonts/` | Self-hosted fonts used by all pages (no Google Fonts or other outside requests). |
| `tools/` | `build_net.py` rebuilds `routes.js` (map networks); `build_geo.mjs` rebuilds `geo.js` (states, cities, ZIPs). |
| `docs/` | Client handoff documents: User Guide, Maintenance Guide, Methodology (sources + PDFs). |

**Data:** `data/History_and_Current_Rates.csv` is the client export (also copied to `v1-server-data/rates.csv`,
which v1 reads). To run v2, serve the root folder (e.g. `python3 -m http.server`) and load the CSV on the start screen.
