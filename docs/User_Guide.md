---
title: "Sales Logistics Tool: User Guide"
subtitle: "American Gypsum · For sales and logistics users"
date: "December 2026"
---

# What the tool does

The Sales Logistics Tool answers a common sales question: **what does it cost to deliver wallboard from one of our plants to a market, and is truck or rail cheaper?** For any plant and destination it shows:

- the freight cost per MSF by truck and by rail, and which is cheaper
- the **break-even delivered price**, the lowest price per MSF that still earns the target mill net
- the number of trucks or railcars an order needs
- how every carrier on the lane compares
- which plant can serve a market at the lowest cost

Every number is calculated from the **History and Current Rates** export that you load when you open the tool. The tool has no rates of its own, so it is only as current as the file you load.

# Opening the tool

1. Open the **Sales Logistics Tool** folder on the shared drive. Your logistics team or IT will tell you where it is.
2. Double-click **index.html**. It opens in your web browser. Use **Google Chrome** or **Microsoft Edge**; Internet Explorer is not supported.
3. Bookmark the page (Ctrl+D) so you can open it straight from the browser next time.

The tool runs entirely inside your browser. It needs no login and no internet connection, and nothing is installed on your computer.

# Loading the rate data

![The start screen. Choose the CSV file or drag it onto the box.](img/01-start.jpg){width=6.2in}

The tool needs the latest **History and Current Rates** file each time it is opened.

1. Get the export from your usual source.
2. If the file is an Excel workbook, save it as CSV: in Excel, choose **File › Save As › CSV (Comma delimited)**.
3. On the start screen, click **Choose a CSV file**, or drag the file onto the box.

Things to know:

- **The file stays on your computer.** It is read inside your browser and is never uploaded or saved anywhere.
- **Load it each visit.** Closing or reloading the page clears the data. Your assumption settings (mill net, fuel surcharge and so on) are remembered on your computer.
- **Need a newer file?** Use **Change file** in the top-right corner of any page, or go to the **Data File** page.

# The typical workflow

1. **Map:** pick the origin plant and click a destination to select it.
2. **Lane Quote:** open the full quote, set the order size and review truck against rail.
3. **Print** or **Copy summary** to share the result with a customer or colleague.
4. If needed, check **Compare Plants** to see whether another plant can serve the market more cheaply.

# Pages

## Map

![Map page with Chicago selected. The panel on the right previews the lane.](img/02-map.jpg){width=6.2in}

The Map is the first page you see.

- **1. Origin plant:** choose the plant you are shipping from.
- **Destinations shown:** limit the map to the Midwest, or show all destinations.
- **2. Destination:** click a dot on the map to select it, or choose it from the list. The panel on the right previews the lane: truck and rail median $/MSF, which is cheaper, and the break-even price.
- To open the full quote, **click the same dot again** or press **Open lane quote**. Use **clear selection** to start over.
- Zoom with the mouse wheel, a trackpad pinch or the **+ / −** buttons. Drag to move around. The corner button resets the view.

**What the dots mean**

| Marker | Meaning |
|:--|:--|
| Blue dot | Truck is cheaper to this destination |
| Orange-brown dot | Rail is cheaper to this destination |
| Hollow dot | No rate data for this lane; the cost is estimated |
| Dashed ring | Proposal target market |
| Larger dot | Larger metro population for listed markets; more rate data for other cities |

## Lane Quote

![Lane Quote: the answer and the truck vs. rail comparison.](img/03-quote-top.jpg){width=6.2in}

This is the main page. Set the **Origin plant**, **Destination** and **Order size (MSF)** at the top.

**The headline** states the cheaper mode and the savings per MSF, plus the **break-even delivered price** at your target mill net.

**The Truck vs rail table** compares the two modes line by line:

- **Freight cost per MSF.** This is the headline figure. It is the **median** across carriers and rates: the typical price, *not* the lowest quote. The lowest truck quote and the lowest rail rate are shown underneath.
- **Cost breakdown per MSF.** Truck is split into base rate, fuel surcharge and tarp. Rail is split into rail freight, switch charges and last-mile delivery.
- **Cost per load, loads needed, break-even price.** Loads are always rounded up, because a partly filled truck or railcar still costs a full load.

![Lane details: where the price came from, the price range and transit time.](img/04-quote-table.jpg){width=6.2in}

Further down, the details section shows:

- **Priced from:** whether the price comes from carrier quotes, loads shipped, or an estimate.
- **Price range:** in $/MSF, across carriers on this lane or as a likely range.
- **Rail switch routes:** where rail rates exist through more than one switching city (for example "VIA East St. Louis" and "VIA Chicago"), each route is priced separately and the cheapest is named.
- **Transit time:** a rough estimate in days.

![The route map for the selected lane.](img/05-quote-map.jpg){width=6.2in}

The route map shows the likely truck route and rail corridor. These routes are for illustration only; costs always use the miles in the rate data.

**Copy summary** copies a short text summary you can paste into an email. **Print** produces a one-page quote, described below.

## Compare Plants

![Compare Plants: every plant side by side for one market.](img/07-compare.jpg){width=6.2in}

Choose a market to see every plant side by side, cheapest first. The best plant is highlighted, and each column shows its best mode, truck and rail $/MSF, how much more it costs than the lowest, the loads needed and the break-even price. The destination you choose here is kept when you switch back to Lane Quote, and the reverse is also true.

## Carriers

![Carriers: truck cost per load for each carrier on the lane.](img/08-carriers.jpg){width=6.2in}

This page lists every carrier with a rate on the selected lane, cheapest first, in $/load and $/MSF. Each carrier gets the same fuel surcharge and tarp, so the differences come only from base rates. The lowest carrier is tagged **Lowest**.

Tick **Include carriers without a rate on this lane** to add carriers that run for this plant but have not quoted this lane. Their cost is estimated from their **rate index** (their usual price compared with the plant average) and shown with striped bars. Faded bars mean the carrier has never run a load this long from the plant, so treat those with extra caution.

## Market Ranking

![Market Ranking: every market for the selected plant, cheapest first.](img/09-ranking.jpg){width=6.2in}

This page ranks every market for the selected plant and order size, from the lowest delivered freight cost to the highest. It shows truck and rail $/MSF, which is cheaper, how much rail saves, the break-even price and where the truck price came from. Click a column heading to sort by it. Click a row to open that lane's quote. An asterisk (\*) next to the miles means the road miles are estimated.

## Assumptions

![Assumptions page.](img/10-assumptions.jpg){width=6.2in}

These settings apply to every lane and are remembered on your computer. Values marked **From data** start at a figure the tool works out from the loaded file for the selected plant.

| Setting | What it does |
|:--|:--|
| Target mill net | The $/MSF the plant needs to net. Sets the break-even delivered price. |
| Fuel surcharge | $/mile applied to every truck lane. Update it when diesel prices move. |
| Tarp | $ per truckload. |
| Base rate change | Raise or lower all truck base rates by a percentage to model a market move. |
| Rail rate change | Raise or lower all rail rates by a percentage. |
| Switch charge / switches on this lane | Cost each time a railcar is handed to another railroad. Only added on lanes without real rail rates. |
| MSF per truck / per railcar | How much product one load carries. |
| Customer has no rail siding | Adds a local truck delivery from the rail yard to the customer. |
| Truck / rail miles per day, rail terminal days | Used only for the rough transit time estimate. |

**Reset to defaults** restores the original values.

## About the Tool and Data File

**About the Tool** gives a plain-language explanation of the method, answers common questions, and lists the project credits.

![Data File page.](img/11-datafile.jpg){width=6.2in}

**Data File** shows which file is loaded, its date range, how many rows were used per plant, and any rows that were left out and why. Check it after loading a new export to make sure the numbers look right. You can also load a different file here, or unload the current one.

# Reading the numbers

**Median, not lowest.** Headline prices are the median across carriers and rates: what the lane typically costs. The lowest quote is always shown next to it. Use the median for planning and pricing, and the lowest to see what is possible if that carrier is available.

**Solid means data, striped means estimate.** Everywhere in the tool, solid bars come from real rates in the file, and striped bars are estimates for lanes with no rates.

**Where a price comes from, in order of preference:**

1. **Carrier quotes:** current quoted rates for the lane. A row in the file is a quote when both Ship-To Name and Vol SQFT are blank.
2. **Loads shipped:** what was actually paid on past shipments.
3. **Estimate:** when neither exists, the price is modelled from the plant's other lanes by distance, adjusted for nearby lanes. Estimates are always labelled.

**Rail estimates are rough.** Where there are no rail rates to a market, the rail figure is directional only. Confirm with logistics before quoting it.

**Break-even delivered price** = target mill net + freight per MSF for the cheaper mode. Pricing below it means the plant nets less than the target.

# Printing a quote

![One-page printed quote.](img/06-print.jpg){width=3.6in}

On the Lane Quote page, press **Print** (or Ctrl+P). The tool lays the quote out on a single Letter page. It includes the answer, the truck vs. rail table, the truck cost build-up, rail switch routes, a small route map and the assumptions used. To save it as a PDF, choose **Save as PDF** as the printer.

# Questions and troubleshooting

**The page is blank or shows only the start screen.** Load the CSV file. The tool has no data until you do.

**"Couldn't find the header row" or "Missing required column(s)".** The file is not in the History and Current Rates layout, or it was saved in a format other than CSV. Re-export it and save it as **CSV (Comma delimited)**. The required columns are listed under **Columns the file needs** on the start screen.

**A destination I expect is missing.** Switch **Destinations shown** to **All destinations**. If it is still missing, the file may have no rows for that city, or its city and ZIP could not be matched. The Data File page notes how many rows could not be placed on the map.

**The numbers changed from last time.** Check which file is loaded (top-right corner) and whether someone changed the Assumptions on this computer. Use **Reset to defaults** if in doubt.

**The page looks wrong or partly old after an update.** Press **Ctrl+F5** to reload it fully.

**Is the data safe?** Yes. The file is never uploaded or stored. Closing the page clears it.

**Who do I contact?** For data or rate questions, contact Logistics. For problems with the tool itself, contact the tool owner named in the Maintenance Guide.
