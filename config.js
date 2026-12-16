// Settings for the Sales Logistics Tool. Edit, save and refresh the page.
// Rates come from the CSV loaded in the browser, not from this file.
window.CONFIG = {

  // Logo file in this folder and colours from the American Gypsum logo.
  brand: {
    name: "American Gypsum",
    logos: ["logo.png"],
    colors: {
      primary: "#003767",   // navy: sidebar
      onPrimary: "#ffffff", // text on the sidebar
      accent: "#ab2c41",    // red: active page, highlight rules
      button: "#003767",    // navy: buttons and links
      onButton: "#ffffff"   // text on buttons
    }
  },

  // Matched to the CSV's Plant column (not case-sensitive). A plant missing here
  // still shows in tables but can't be mapped or estimated.
  plants: {
    "Duke":        { label: "Duke, OK",        lat: 34.664, lon: -99.568 },
    "Georgetown":  { label: "Georgetown, SC",  lat: 33.365, lon: -79.290 },
    "Eagle":       { label: "Gypsum, CO",      lat: 39.647, lon: -106.950 },
    "Albuquerque": { label: "Albuquerque, NM", lat: 35.020, lon: -106.650 },
    "Bernalillo":  { label: "Bernalillo, NM",  lat: 35.310, lon: -106.550 }
  },
  defaultPlant: "Duke",

  // Region filter: state codes, or null for all.
  regions: {
    "Midwest": ["IL", "IN", "IA", "KS", "MI", "MN", "MO", "NE", "ND", "OH", "SD", "WI"],
    "All destinations": null
  },
  defaultRegion: "Midwest",
  defaultMarket: "Chicago, IL",

  // Destinations within marketRadiusMiles of a market are grouped into it; other
  // cities in the data get their own entry.
  // key: 1 = proposal target, pop = metro population (millions),
  // sw = switches assumed when there are no rail rates.
  marketRadiusMiles: 40,
  markets: [
    { name: "Chicago, IL",              lat: 41.88, lon: -87.63, key: 1, pop: 9.62, sw: 0 },
    { name: "Minneapolis–St. Paul, MN", lat: 44.98, lon: -93.20, key: 1, pop: 3.69, sw: 0 },
    { name: "Milwaukee, WI",            lat: 43.04, lon: -87.91, key: 1, pop: 1.57, sw: 1 },
    { name: "St. Louis, MO",            lat: 38.63, lon: -90.20, pop: 2.82, sw: 0 },
    { name: "Kansas City, MO–KS",       lat: 39.05, lon: -94.58, pop: 2.19, sw: 0 },
    { name: "Indianapolis, IN",         lat: 39.77, lon: -86.16, pop: 2.11, sw: 1 },
    { name: "Omaha, NE",                lat: 41.26, lon: -95.94, pop: 0.97, sw: 0 },
    { name: "Des Moines, IA",           lat: 41.59, lon: -93.62, pop: 0.71, sw: 1 },
    { name: "Madison, WI",              lat: 43.07, lon: -89.40, pop: 0.68, sw: 1 },
    { name: "Peoria, IL",               lat: 40.69, lon: -89.59, pop: 0.40, sw: 0 },
    { name: "Quad Cities, IA–IL",       lat: 41.52, lon: -90.58, pop: 0.38, sw: 0 },
    { name: "Rockford, IL",             lat: 42.27, lon: -89.09, pop: 0.34, sw: 1 },
    { name: "Green Bay, WI",            lat: 44.51, lon: -88.01, pop: 0.33, sw: 1 },
    { name: "Cedar Rapids, IA",         lat: 41.98, lon: -91.67, pop: 0.27, sw: 1 },
    { name: "Rochester, MN",            lat: 44.02, lon: -92.46, pop: 0.23, sw: 1 },
    { name: "Springfield, IL",          lat: 39.80, lon: -89.64, pop: 0.21, sw: 1 },
    { name: "Wichita, KS",              lat: 37.69, lon: -97.34, pop: 0.65, sw: 0 },
    { name: "Springfield, MO",          lat: 37.21, lon: -93.29, pop: 0.48, sw: 0 },
    { name: "Detroit, MI",              lat: 42.33, lon: -83.05, pop: 4.39, sw: 0 },
    { name: "Columbus, OH",             lat: 39.96, lon: -83.00, pop: 2.14, sw: 0 },
    { name: "Cincinnati, OH",           lat: 39.10, lon: -84.51, pop: 2.26, sw: 0 },
    { name: "Cleveland, OH",            lat: 41.50, lon: -81.69, pop: 2.09, sw: 0 }
  ],

  // Assumptions page defaults. "auto" = taken from the data for the selected plant.
  defaults: {
    millNet: 226.08,        // $/MSF, Eagle FY2026 wallboard average net sales price
    fscPerMile: "auto",     // $/mile; auto = median of the last 14 days of truckloads
    tarp: "auto",           // $ per truckload
    truckBaseChangePct: 0,  // % applied to truck base rates
    railChangePct: 0,       // % applied to rail cost per car
    switchCharge: 450,      // $ per railcar per switch
    msfPerTruck: "auto",
    msfPerCar: "auto",
    localTruck: "auto"      // $ per local delivery truck; auto = median load under 60 mi
  },

  // Loads needed before a carrier gets its own rate index.
  minCarrierLoads: 8,
  // Radius for the regional adjustment on estimated lanes.
  regionalRadiusMiles: 175
};
