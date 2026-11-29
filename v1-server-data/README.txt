DUKE FREIGHT MAP — SITE FILES
=============================

Put every file in this folder into the same folder on the web server. Open index.html through the
server's web address. Opening it by double-clicking won't load rates.csv, because browsers block that;
you'd have to upload the CSV on the Update Data page instead.

FILES
  index.html   The page (sidebar navigation: Lane Quote, Carriers, Market Ranking, Assumptions,
               How It Works, Update Data).
  styles.css   Look and layout.
  app.js       Page behaviour: map, tables, upload.
  model.js     Reads the CSV and does all the freight math. The math runs in the browser, so a new CSV
               updates every number. There is no Python step any more.
  config.js    SETTINGS YOU CAN EDIT: branding (logo file + colours), plant locations, target markets (with population), regions,
               default assumptions (mill net, switch charge...). Save and refresh.
  geo.js       Generated map data (state outlines, city and ZIP locations). Don't edit.
  rates.csv    The default data file ("History and Current Rates" export from the client).

BRANDING
  Logo: logo.png (American Gypsum, full colour, shown on a white panel at the top of the sidebar).
  Colours (sampled from the logo, set in config.js > brand.colors): navy #003767 (sidebar, buttons,
  headings), red #AB2C41 (active page, highlight rules). Chart colours for truck/rail are separate.
  Font: Archivo (Google Fonts), wide and heavy for headings, like the logo lettering. Without internet
  it falls back to Arial.

UPDATING THE DATA
  On the site: Update Data > choose the new CSV > check the summary > "Use this file".
  The site can't write to the server, so an upload is saved in THAT BROWSER only.
  To update it for everyone: after uploading, click "Download as rates.csv" and replace rates.csv in
  this folder on the server, keeping the same file name. (Or save the client's export as CSV, name it
  rates.csv, and replace the file directly.)
  The file must keep the same columns: Plant, Mode, Service Provider Name, Ship-To City/State/Zip,
  Miles, Base, FSC, Tarp, Freight Cost, Vol SQFT, etc. Blank rows above the header are fine.

HOW THE ESTIMATES WORK (short version)
  Truck cost per load = Base + FSC ($/mile) x miles + Tarp.
  Base rate for a lane, in order of preference:
    1. carrier rate quotes to that market (rows with no Ship-To Name), median across carriers
    2. loads actually shipped there (median)
    3. estimate: plant-wide line (base vs miles) x regional adjustment from nearby lanes
  One current fuel surcharge (default: median of the plant's last 14 days) and tarp apply to all lanes.
  Rail cost per car: actual median where the plant has shipped cars to that market, otherwise a line
  fitted to that railroad's cars from all plants (rough), plus assumed switch charges.
  Market = every destination within 40 miles of a market in config.js. Other cities get their own entry.

KNOWN LIMITATIONS
  - Rail estimates are rough. The switch charge ($450) and which cities a railroad serves are placeholders.
  - Rate quotes are detected as rows with no Ship-To Name and no square footage. If the client's export
    format changes, check the Update Data summary (Truck quotes column).
  - Customer pickups (Mode CPU) are excluded.

CONFIDENTIALITY
  rates.csv contains American Gypsum carrier names and rates. Anyone who can reach the site folder can
  download it. Keep the site behind university login or restrict access.
