---
title: "Sales Logistics Tool: Maintenance Guide"
subtitle: "American Gypsum · For the tool owner and IT"
date: "December 2026"
---

# Summary

The Sales Logistics Tool is a small, self-contained web page. It is a folder of plain HTML, CSS and JavaScript files that opens in Chrome or Edge.

- **No server, database or installation.** Opening `index.html` is enough.
- **No internet connection or third-party services.** Fonts are included in the folder, and the page makes no outside requests.
- **No stored data.** Users load the *History and Current Rates* CSV each visit. It is read in the browser and never uploaded or saved.

Routine upkeep is light:

- Keep the export in the same layout.
- Update default assumptions in `config.js` when they change, such as the mill net.
- Add markets or plants in `config.js` when needed.

No programming is needed for any of these. A text editor such as Notepad is enough.

# What is in the folder

| File / folder | Purpose | Edit? |
|:--|:--|:--|
| `index.html` | The page. Open this file to run the tool. | Only to bump the version (Section 6) |
| `config.js` | **Settings:** branding, plants, markets, regions, default assumptions. | **Yes**, this is the file you maintain |
| `model.js` | Reads the CSV and does all the freight calculations. | Only to change the method |
| `app.js` | Page behaviour: start screen, map, tables, print, copy. | Only to change the layout |
| `routing.js` | Works out the truck route and rail corridor drawn on the map. | No |
| `routes.js` | Road and main-line rail networks for the map. Generated. | No (rebuild with tools) |
| `geo.js` | State outlines and city/ZIP locations. Generated. | No (rebuild with tools) |
| `styles.css` | Colours, fonts and layout. | Rarely |
| `logo.png` | American Gypsum logo shown in the sidebar. | Replace to rebrand |
| `fonts/` | Self-hosted fonts and their open licences. | No |
| `tools/` | Scripts that rebuild `routes.js` and `geo.js`. Not needed to run the tool. | No |

Keep every file in the same folder structure. The tool will not work if files are separated.

`index.html` also contains a security policy line (`Content-Security-Policy`). It blocks the page from loading anything from outside the folder and from sending data anywhere. Keep it in place. See the Security Overview for details.

# Deployment

## Recommended: a shared network drive

1. Copy the **Tool** folder to a shared drive that sales users can read, for example `S:\Sales\Sales Logistics Tool\`.
2. Restrict **write** access to the tool owner, so only one person changes the settings.
3. Tell users to open `index.html` in Chrome or Edge and bookmark it.

This setup was tested by opening the page directly from the folder (`file://`): all pages, maps, fonts, printing and saved settings work.

**If the folder came from a zip file**, Windows may mark the files as downloaded from the internet. Before unzipping, right-click the zip, choose **Properties**, tick **Unblock** and click **OK**.

## Alternatives

- **OneDrive or a synced SharePoint library.** Sync the folder to each user's computer and open `index.html` from File Explorer. Opening the file *inside* SharePoint in a browser does not work, because SharePoint downloads HTML files instead of showing them.
- **Internal web server (IIS) or Azure Static Web Apps.** Copy the folder as-is into a static site; no code changes are needed. On older IIS versions, add a MIME type for `.woff2` (`font/woff2`) so the fonts load.
- **Not supported:** Internet Explorer.

## Settings are stored per computer

Assumption changes made on the Assumptions page are saved in the user's browser (key `dukeFreightMap.v2.prefs`), not in the shared folder. They apply only to that user on that computer. To change a default for everyone, edit `config.js` (Section 5). Users who have changed a value keep their own value until they press **Reset to defaults**.

# The data file

## Routine update

There is nothing to upload. Each user exports the latest **History and Current Rates** report, saves it as **CSV (Comma delimited)**, and loads it on the start screen. When a new export is first used, open the **Data File** page to check:

- the date range and row counts per plant look right
- the "Left out" reasons are expected (for example, customer pickups)
- the notes show no unexpected warnings

## Columns the tool reads

Column names are matched without regard to case, spaces or punctuation. Blank rows above the header are skipped. The common alternative names below are also accepted.

| Column | Required | Used for | Also accepted |
|:--|:--:|:--|:--|
| Plant | Yes | Origin. Must match a plant key in `config.js`. | Origin, Ship From |
| Service Provider Name | Yes | Carrier or railroad | Carrier |
| Mode | Yes | TL = truck, Rail = rail, CPU = customer pickup (skipped) | Ship Via |
| Ship-To City / Ship-To State | Yes | Destination | City / State |
| Miles | Yes | Distance and per-mile fuel | Mileage, Distance |
| Freight Cost | Yes | Total cost of the load | Total, Rate |
| Base, FSC, Tarp | No | Cost breakdown. FSC is a $/mile rate. | Base Rate, Fuel Surcharge |
| Ship-To Name, Vol SQFT | No | **Quote vs. shipment:** a row with both blank is a carrier quote. Vol SQFT also sets MSF per load. | Customer, SQFT |
| Ship-To Zip | No | Places cities with misspelt names | Zip |
| Ship Confirm Date/Time | No | Date ranges and the current fuel surcharge | Ship Date |
| Switching City (Rail) | No | Rail switch routes, e.g. "VIA East St. Louis, IL" | Switching City, Via |
| Shipment Total Weight | No | Not used yet | |

Rows are skipped if they have no plant, an unknown mode, zero miles or zero freight cost, or an unrecognised state. The Data File page counts each reason.

**Important:** the quote-vs-shipment rule depends on the export leaving Ship-To Name and Vol SQFT blank for quotes. If that changes, quotes will be counted as shipments. That changes which price is used, though the tool still runs.

# Changing settings (config.js)

Open `config.js` in Notepad or any text editor, make the change, save, and reload the page. Keep the punctuation exactly as it is: quotes, commas and brackets. A missing comma stops the page from loading (see Section 9). Make a copy of the file before editing.

## Default assumptions

```js
defaults: {
  millNet: 226.08,      // $/MSF target mill net
  fscPerMile: "auto",   // or a number, e.g. 1.10
  tarp: "auto",
  truckBaseChangePct: 0,
  railChangePct: 0,
  switchCharge: 450,    // $ per railcar per switch
  msfPerTruck: "auto",
  msfPerCar: "auto",
  localTruck: "auto"
},
```

Transit speeds can also be set here by adding `truckMilesPerDay` (default 500), `railMilesPerDay` (250) and `railTerminalDays` (2).

`"auto"` means the value is worked out from the loaded file for the selected plant. Replace it with a number to fix the value instead. **Update `millNet` each fiscal year.**

## Markets

Each market is one line in the `markets` list:

```js
{ name: "Chicago, IL", lat: 41.88, lon: -87.63,
  key: 1, pop: 9.62, sw: 0 },
```

| Field | Meaning |
|:--|:--|
| `name` | Name shown in the tool |
| `lat`, `lon` | Location (copy from any map service) |
| `key: 1` | Marks a proposal target market (dashed ring). Leave it out otherwise. |
| `pop` | Metro population in millions (dot size). Optional. |
| `sw` | Rail switches assumed when the market has no rail rates |

Destinations within `marketRadiusMiles` (40 miles) of a market are grouped into it. Cities in the data that are not near a listed market still appear under their own names.

## Plants

```js
"Duke": { label: "Duke, OK", lat: 34.664, lon: -99.568 },
```

The key on the left (`"Duke"`) must match the **Plant** column in the CSV. Matching ignores case. The plant's railroad is taken from its rail rows, so nothing else is needed. A plant in the data but missing here still appears in tables, but cannot be mapped or estimated. The Data File page warns about it.

## Regions, default views and branding

- `regions` lists the state codes for each region filter (for example, Midwest). Add a new region as another line.
- `defaultPlant`, `defaultRegion` and `defaultMarket` set the starting view.
- `brand` holds the logo file name and colours. To rebrand, replace `logo.png` and change the colour codes.
- `minCarrierLoads` (8) is the number of loads a carrier needs before it gets its own rate index.
- `regionalRadiusMiles` (175) is the radius for the regional adjustment on estimated lanes.

# After any change: bump the version and test

## Bump the version

Browsers keep copies of the files they have already loaded. `index.html` loads every file with a version tag, for example:

```html
<script src="config.js?v=2026.12.16-7"></script>
```

After changing **any** file, open `index.html` and change that value on **every** line where it appears, for example to `2027.01.15-1`. Use find and replace. Otherwise some users may see a mix of old and new files. Users can also press **Ctrl+F5** to force a full reload.

## Test checklist

1. Open `index.html` and load the latest CSV.
2. Press **F12** and open the **Console** tab. It should show no red errors.
3. **Map:** pick a plant and click a destination. The preview should appear, and **Open lane quote** should work.
4. **Lane Quote:** the numbers look sensible, and **Print** gives a single page.
5. Open **Compare Plants**, **Carriers**, **Market Ranking**, **Assumptions**, **About the Tool** and **Data File** once each.
6. On the **Data File** page, confirm the date range, row counts and notes.

# How it works (technical overview)

When a CSV is loaded, `model.js` parses it, classifies every row and builds a model for each plant. All prices are recalculated in the browser when settings change. The full method, equations and worked examples are in the **Methodology** document. In brief:

- **Truck cost per load** = base rate + fuel surcharge ($/mile × miles) + tarp.
- The base rate comes from the first source available:
  1. the median of current carrier quotes
  2. the median of loads shipped
  3. an estimate from a distance line fitted to the plant's lanes, adjusted by nearby lanes
- **Rail cost per car** is the median of rail rates to the market. Where switching cities exist, each route is priced separately. With no rail rates, it is estimated from a distance line fitted to the plant's railroad.
- **Loads** are rounded up. **Break-even delivered price** = target mill net + freight per MSF of the cheaper mode.
- **Map routes** (`routing.js`, `routes.js`) are for display only. Costs use the miles in the data.

Code layout:

- `model.js` is the calculation engine. The column names it accepts are at the top, in `COLUMNS`.
- `app.js` draws each page. Pages are switched by the address after `#`, for example `index.html#quote`.
- `config.js` holds every setting that is expected to change.

# Rebuilding the map data (rarely needed)

`routes.js` (road and rail networks) and `geo.js` (state outlines and city/ZIP locations) are generated files. They only need rebuilding to change the map networks or the city list, which should rarely be necessary.

**routes.js.** Download `ne_10m_roads.geojson` and `ne_10m_railroads_north_america.geojson` from the Natural Earth repository (github.com/nvkelso/natural-earth-vector, `geojson` folder). Install Python 3 and run, from the Tool folder:

```
python3 tools/build_net.py <folder with those files> routes.js
```

**geo.js.** Install Node.js and run, from the Tool folder:

```
npm install us-atlas@3.0.1 topojson-client@3.1.0 d3-geo@3.1.1 zipcodes@8.0.0
node tools/build_geo.mjs
```

After rebuilding, bump the version and test (Section 6).

# Troubleshooting

| Symptom | Likely cause and fix |
|:--|:--|
| Blank page or nothing happens after loading | A typing error in `config.js`, usually a missing comma or quote. Press F12 and read the red error in the Console; it names the line. Restore the backup copy if needed. |
| "Couldn't find the header row" / "Missing required column(s)" | The export layout or column names changed, or it was not saved as CSV. Re-export as CSV (Comma delimited), or add the new column name to `COLUMNS` in `model.js`. |
| A plant shows in tables but not on the map | The plant key in `config.js` does not match the CSV's Plant value. |
| Many rows "couldn't be placed on the map" | City names are misspelt and the ZIP is missing. Fix the source data, or rebuild `geo.js` for new cities. |
| Users see old behaviour after a change | The version was not bumped. Bump it on every line, or have users press Ctrl+F5. |
| Fonts look different or files are blocked | The zip was not unblocked before extracting (Section 3). |
| A user's numbers differ from a colleague's | They have changed Assumptions on their own computer, or loaded a different file. Use Reset to defaults and compare the file names. |

# Known limitations and recommended next steps

**Values to confirm with Logistics.**

- **Switch charge.** The $450 per railcar per switch is a placeholder, as are the per-market switch counts (`sw`) in `config.js`. They are only used on lanes without rail rates.
- **Rail estimates.** The rail distance line is weak (R² ≈ 0.41), so estimated rail figures are directional only. Adding rail rates for more markets will improve them.
- **Transit times.** Speeds (truck 500 mi/day; rail terminal days plus 250 mi/day) are rules of thumb, because the data contains no transit times.

**Limits of the method.**

- **Estimated truck lanes** assume a market prices like the plant's average lane, adjusted by nearby lanes.
- **Quote classification** depends on the export format (Section 4).

**Possible enhancements.**

- **ERP connection.** Read rates directly from the ERP instead of a CSV export. This would require a server and IT involvement.
- **Product-specific pricing.** Different MSF per load or rates by product.
- **Shared assumptions.** Store default overrides centrally rather than per computer.

# Source code and ownership

The complete source code is in the **Tool** folder of this package. Nothing else is needed to run, change or redeploy the tool. Keep a master copy of the folder in a controlled location and record any changes.

The development history is kept in the student team's GitHub repository (`jlavra3/AG`). That repository also contains earlier prototypes and the sample data file. The team can transfer it to an American Gypsum GitHub account on request. A GitHub account is not needed to maintain the tool.

The tool was developed by Purdue University Industrial Engineering students Jose Cochon, Rodrigo Dangond, Jack Huckenpoehler, Jacob Lavra, Dominic Monacelli and Justin Vargas as part of the senior capstone program. Fonts are used under the open licences in `fonts/`. Map data comes from Natural Earth (public domain) and us-atlas.
