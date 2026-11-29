# Duke Freight Map (American Gypsum)

Sales logistics tool: delivered freight estimates (truck vs rail) from the Duke, OK plant (and other plants)
to Midwest markets, calculated from the client's "History and Current Rates" CSV export.

| Folder | What it is |
|---|---|
| `/` (root) | **v2**, the current site. No data on the server: the user loads the CSV in the browser each visit. See `README.txt`. |
| `v1-server-data/` | v1: same model, reads `rates.csv` from the server folder (the CSV is not in this repo). |
| `prototype/` | Original prototype script (`rate_model.py`). The prototype HTML is left out because it has client carrier rates written into it. |
| `tools/build_net.py` | Rebuilds `routes.js` (road + rail networks for map routing) from Natural Earth 10m data. |

**Data is not in this repository.** CSV/Excel files are blocked by `.gitignore` because they contain confidential
carrier names and rates. To run the site, serve the root folder (e.g. `python3 -m http.server`) and load the CSV
on the start screen.
