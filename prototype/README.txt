DUKE MIDWEST FREIGHT MAP - PROTOTYPE FILES
==========================================

midwest_freight_map.html
  The interactive tool. Double-click to open in any web browser (Chrome, Edge, Safari).
  Works offline; fonts fall back to a standard font without internet.
  To edit: open in a text editor (VS Code, Notepad). Near the top of the <script> section:
    - MARKETS   = list of destination cities (name, latitude, longitude, population, switches)
    - CARRIERS  = carrier rate indexes
    - TRUCK / RAIL = the cost formulas (fixed cost + cost per mile)
  Change those values and refresh the browser. Nothing else needs to change.

rate_model.py
  Python script that calculates every number the tool uses from the shipping data.
  Needs Python with pandas and numpy:  pip install pandas numpy
  Run:  python rate_model.py "Purdue Volume History-2Sheet2.csv"
  (The data file is the client's and is NOT included here. Use your own copy.)

colorado_truck_lanes.csv
  Every Colorado truck lane (origin plant -> city): loads, MSF, spend, avg miles,
  $/load, $/mile, $/MSF. From the May 1 - Jul 14, 2025 data.

co_truck_map.png
  Map of Colorado truck destinations (bubble size = loads, colour = $/MSF).

HOW THE ESTIMATES WORK (short version)
  Truck: $795 + $1.687 x road miles per load, fit to 379 Duke truckloads into Midwest states (~12% avg error).
  Carrier: that estimate x the carrier's index (its avg paid rate / model on Duke's Midwest lanes).
  Rail:  $4,862 + $3.175 x miles per railcar, fit to 193 BNSF rail rows (rough; R2 = 0.35).
  Miles for cities with no shipments: straight-line distance x 1.18.
  Per MSF: ~28 MSF per truck, ~114 MSF per railcar.

KNOWN LIMITATIONS
  - No 2025 shipments to Chicago/Illinois; Minneapolis and Milwaukee have very few. Those estimates are extrapolated.
  - Rates are from May-Jul 2025. Diesel and flatbed spot rates are much higher as of Oct 2026;
    use the "Truck rate change (%)" box to test (e.g. +35%).
  - Rail switch charge ($450/car) and which cities BNSF serves directly are placeholders/assumptions.
  - 141 rail rows in the data are exact duplicates (effect on rail formula ~ $1/MSF).
  - State outlines are simplified and routes are schematic.
  - Site ID -> plant mapping (401 = Duke, 71 = Gypsum CO, etc.) was inferred; confirm with the client.

CONFIDENTIALITY
  These files contain American Gypsum carrier names and rates. Keep them within the project team
  unless the client says otherwise.
