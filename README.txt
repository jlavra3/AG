SALES LOGISTICS TOOL (formerly Duke Freight Map) v2 (load-your-own-data version)
================================================

Put every file in this folder into the same folder on the web server. There is NO data file on the server.
Each visit, the user loads the client's "History and Current Rates" export (CSV) on the start screen.
The file is read inside the browser. It is never uploaded or saved, and closing or reloading the page clears it.
Assumption settings (mill net, fuel surcharge, etc.) are remembered in the browser.
Because no rates live on the server, the site itself holds nothing confidential.

FILES
  index.html   The page: sidebar navigation + Lane Quote, Carriers, Market Ranking, Assumptions,
               About the Tool, Data File.
  styles.css   Look and layout (American Gypsum navy/red, Inter font).
  fonts/       Self-hosted fonts (open licences included) for every page, so the site makes no outside requests.
  app.js       Page behaviour: start screen, quote layout, map, tables, copy/print.
  model.js     Reads the CSV and does all the freight math (same as v1).
  routing.js   Estimates the truck route and rail corridor drawn on the map.
  routes.js    Road (Interstate + US highway) and main-line rail networks for routing. Generated, don't edit.
  geo.js       State outlines and city/ZIP locations. Generated, don't edit.
  config.js    SETTINGS YOU CAN EDIT: branding, plant locations, target markets, regions, default assumptions.
  logo.png     American Gypsum logo.
  tools/build_net.py  Rebuilds routes.js from Natural Earth data (only needed to change the map networks).
                      Not used by the site, so it can be left off the server.

PRINTING
  The Print button (or Ctrl+P) on the Lane Quote page prints a one-page Letter quote: answer, truck vs rail table,
  truck cost build-up, rail price by switch route, a small route map, and the assumptions used. Other pages print as shown.

UPDATING THE CODE
  index.html loads every file with a ?v=... version number. Change that number (all of them) whenever any file
  changes, otherwise browsers may keep using old cached copies for up to 10 minutes and the site looks half-updated.

HOME SCREEN (Lane Quote)
  Map page (start here): pick a plant, click a destination -> opens its Lane Quote.
  Compare Plants: pick a market and see every plant side by side (best mode, truck vs rail, break-even,
  distance, transit, data source, rail switch routes), cheapest first, with each plant's truck route on a map.
  Lane Quote: controls (plant, destination, order size, Midwest/All) -> headline with the answer (best mode, $/MSF,
  savings, break-even delivered price, order size) -> route map + shipping option cards (truck, rail) ->
  quote details with Copy summary and Print.

MAP ROUTES
  Both maps zoom (mouse wheel, pinch, +/- buttons) and pan (drag); the corner button resets the view.
  Rail lines go through the switching city from the data's "Switching City (Rail)" column when there is one.
  Truck: likely path over Interstates and US highways (Interstates preferred). It matched the rate data's
  road miles within ~5% on tested Duke lanes (Chicago, Minneapolis, Kansas City, St. Louis, Wichita, Omaha,
  Des Moines, Detroit, Milwaukee). Rail: shortest path on main-line track of all railroads (not one
  railroad's own network). Both are for the map only. Costs use the miles in the rate data.
  Map data: Natural Earth 10m roads and North American railroads (public domain); us-atlas state outlines.

TRANSIT TIMES (new, rough)
  Truck = road miles / 500 per day. Rail = 2 terminal days + corridor miles / 250 per day.
  Both are placeholders you can change on the Assumptions page. The data has no transit times.
