SALES LOGISTICS TOOL
American Gypsum - delivered freight cost, truck vs rail

TO RUN
  Open index.html in Google Chrome or Microsoft Edge, then load the
  "History and Current Rates" export (saved as CSV) on the start screen.
  No server, installation or internet connection is needed.

TO MAINTAIN
  Settings (plants, markets, regions, mill net and other defaults) are in config.js.
  After changing any file, change the ?v=... value on every line of index.html.
  See the Maintenance Guide for details.

FILES
  index.html   The page
  config.js    Settings you can edit
  model.js     Reads the CSV and does the freight calculations
  app.js       Page behaviour: map, tables, print, copy
  routing.js   Truck route and rail corridor drawn on the map
  routes.js    Road and rail networks (generated; rebuild with tools/build_net.py)
  geo.js       State outlines and city/ZIP locations (generated; rebuild with tools/build_geo.mjs)
  styles.css   Look and layout
  logo.png     Logo
  fonts/       Self-hosted fonts and their licences
  tools/       Scripts to rebuild routes.js and geo.js (not needed to run the tool)
