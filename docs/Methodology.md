---
title: "Sales Logistics Tool: Model Methodology and Equations"
subtitle: "How the tool calculates delivered freight cost, truck vs. rail"
date: "Data used for examples: History and Current Rates export, July 13 – November 20, 2026"
---

# Overview

The Sales Logistics Tool estimates the delivered freight cost of shipping wallboard from an American Gypsum plant to a destination market by truck and by rail, and the delivered price needed to reach a target mill net. Every figure is recalculated in the browser from the client's *History and Current Rates* export. This section documents each calculation in the order the tool performs it, with the equations, the reasoning behind them, and worked examples using the current data.

The model follows three principles:

1. **Use the most specific, most current data available.** A lane is priced from carrier rate quotes first, then from loads actually shipped, and only modeled when neither exists. Modeled figures are always labeled as estimates.
2. **Use medians rather than averages.** A single unusually high quote or a mis-keyed rate cannot distort the result.
3. **Separate stable costs from volatile ones.** The line-haul base rate is kept per lane, while one current fuel surcharge is applied to every lane, so all lanes reflect today's diesel price.

# Notation

| Symbol | Meaning | Units | Source |
|:--|:--|:--|:--|
| $Q$ | Order size | MSF (1,000 sq ft) | User input (default 500) |
| $d$ | Road miles from plant to market | miles | Rate data, or estimated (Section 4.5) |
| $B$ | Truck base (line-haul) rate for the lane | \$ per truckload | Section 4 |
| $f$ | Fuel surcharge | \$ per mile | Median of the plant's last 14 days of data |
| $T$ | Tarp charge | \$ per truckload | Median for the plant |
| $g$ | Truck base-rate adjustment | % | User input (default 0) |
| $R$ | Rail rate | \$ per railcar | Section 5 |
| $h$ | Rail rate adjustment | % | User input (default 0) |
| $s$ | Number of railroad switches | count | 0 when real rail rates exist |
| $S$ | Switch charge | \$ per railcar per switch | User input (placeholder \$450) |
| $q_t$, $q_c$ | Load size per truck / per railcar | MSF | Plant averages from the data |
| $c_{\text{local}}$ | Local delivery truck (no rail siding) | \$ per truck | Median truckload under 60 miles |
| $M$ | Target mill net | \$ per MSF | User input (default \$226.08) |

# Data preparation

Each row of the export is either a shipped load or a carrier rate quote. The file has no explicit flag, so the tool classifies rows by two columns:

$$
\text{row type} =
\begin{cases}
\text{carrier quote} & \text{if Ship-To Name and Vol SQFT are both blank} \\
\text{shipped load} & \text{otherwise}
\end{cases}
$$

The client's freight cost for each load is the sum of three parts, which the tool reads directly from the file:

$$
\text{Freight Cost} = \text{Base} + (\text{FSC rate} \times \text{miles}) + \text{Tarp}
$$

A tarp charge is counted only when including it reproduces the reported total more closely than leaving it out (some rail rows list a tarp that is not charged). When the Base value is missing or unreadable, it is recovered as $\text{Base} = \text{Freight Cost} - \text{FSC rate}\times\text{miles} - \text{Tarp}$.

Destinations within 40 miles of a defined market center (for example Olathe, KS within the Kansas City market) are grouped into that market. Customer pickups (Mode = CPU) are excluded because they are not freight lanes.

# Truck cost

## Cost per truckload

$$
C_{\text{truck}} = B\,(1+g) + f\,d + T
$$

The base rate $B$ captures the carrier's line-haul price for the lane. The fuel term $f\,d$ uses one current surcharge for every lane (Duke: $f = \$1.05$ per mile, the median over the last 14 days of data), and $T$ is the plant's median tarp charge (Duke: \$68). Holding fuel constant across lanes means older shipments are brought up to today's fuel cost, and a fuel scenario can be tested by changing a single input.

The base rate $B$ comes from the best data available for the lane, in this order.

## Base rate from carrier quotes (preferred)

$$
B = \underset{\text{carriers } k}{\operatorname{median}} \; \big[\, \operatorname{median} (\text{carrier } k\text{'s quoted base rates for the market}) \,\big]
$$

Each carrier is reduced to one rate first, so a carrier that quoted 60 ZIP codes in a city counts the same as one that quoted a single ZIP code.

## Base rate from shipped loads

When a lane has no quotes, the base rate is the median across every load shipped to the market:

$$
B = \operatorname{median} (\text{base rate of each load shipped to the market})
$$

## Estimated base rate (no data for the lane)

For markets with neither quotes nor shipments, the base rate is predicted from distance using a straight line fitted to all of the plant's lanes:

$$
\hat{B}(d) = a + b\,d, \qquad B = \max (150,\; \hat{B}(d)) \times \rho
$$

**Fitting the line.** Each destination city of 100 miles or more is one data point $(x_i, y_i)$ = (median miles, median base rate). Points are weighted by $w_i = \sqrt{n_i}$, where $n_i$ is the number of loads to that city, so busy lanes count more without dominating. The weighted least-squares coefficients are:

$$
b = \frac{\sum w_i \cdot \sum w_i x_i y_i \;-\; \sum w_i x_i \cdot \sum w_i y_i}{\sum w_i \cdot \sum w_i x_i^2 \;-\; \left(\sum w_i x_i\right)^2},
\qquad
a = \frac{\sum w_i y_i - b \sum w_i x_i}{\sum w_i}
$$

**Goodness of fit.** The coefficient of determination and the mean absolute percentage error are:

$$
R^2 = 1 - \frac{\sum w_i (y_i - \hat{y}_i)^2}{\sum w_i (y_i - \bar{y})^2},
\qquad
\text{MAPE} = \frac{1}{\sum w_i} \sum w_i \frac{\left| y_i - \hat{y}_i \right|}{y_i}
$$

For the Duke plant the fitted line is $\hat{B} = \$434.80 + \$2.337 \times d$ from 252 destinations, with $R^2 = 0.863$ (distance explains about 86% of the variation in base rates) and MAPE = 14.3%.

**Regional adjustment.** Some regions run consistently above or below the line, for example where return loads are scarce. The factor $\rho$ is the median ratio of actual to predicted base rate for the plant's lanes within 175 miles of the market:

$$
\rho = \operatorname{median}_{\,\ell \,:\, \text{dist}(\ell,\, \text{market}) \le 175\text{ mi}} \left( \frac{B_\ell}{\hat{B}(d_\ell)} \right), \qquad \rho = 1 \text{ if fewer than two such lanes}
$$

## Road miles for a market with no data

When no rows exist for a market, road miles are estimated from the straight-line (great-circle) distance and a circuity factor $\kappa$ measured on the plant's own lanes:

$$
d = d_{\text{straight}} \times \kappa, \qquad \kappa = \operatorname{median}\left(\frac{\text{road miles}}{\text{straight-line miles}}\right)
$$

For Duke, $\kappa = 1.162$ (roads are about 16% longer than a straight line). The straight-line distance uses the haversine formula, with latitudes $\varphi$, longitudes $\lambda$ and Earth radius $r = 3{,}958.8$ miles:

$$
d_{\text{straight}} = 2r \arcsin\!\left( \sqrt{ \sin^2\!\frac{\Delta\varphi}{2} + \cos\varphi_1 \cos\varphi_2 \sin^2\!\frac{\Delta\lambda}{2} } \right)
$$

# Rail cost

## Cost per railcar

$$
C_{\text{rail}} = R\,(1+h) + s\,S
$$

When the data contains rail rates to the market, $R$ is the median of those actual rates and $s = 0$, because interline switching is already included in the quoted price. The data's *Switching City (Rail)* column (for example "VIA Chicago, IL") is used to group rates by switch route; each route's price per car is the median of its rates, and the tool lists the routes cheapest first.

## Estimated rail rate (no rail data to the market)

$$
R = a_r + b_r\,d
$$

The line is fitted exactly as in Section 4.4, using every rail lane of the plant's railroad from all plants. For BNSF: $R = \$5{,}117 + \$3.03 \times d$ from 107 lanes, with $R^2 = 0.41$ and MAPE = 17.7%. Because this fit is weak, rail figures from it are labeled *rough estimates*. For these markets an assumed number of switches $s$ is added at the placeholder charge $S$.

# Order totals and freight per MSF

The number of trucks and railcars is rounded up to the next whole number, because a partial load still requires a full truck or car:

$$
N_t = \text{round up}\left( \frac{Q}{q_t} \right), \qquad N_c = \text{round up}\left( \frac{Q}{q_c} \right)
$$

For Duke, $q_t = 27.7$ MSF per truckload and $q_c = 107.9$ MSF per railcar (plant averages from the data).

$$
\text{Truck order cost} = N_t \, C_{\text{truck}}, \qquad
\text{Rail order cost} = N_c \, C_{\text{rail}} + L
$$

$$
L =
\begin{cases}
N_t \, c_{\text{local}} & \text{if the customer has no rail siding} \\
0 & \text{otherwise}
\end{cases}
$$

$$
\text{Freight per MSF} = \frac{\text{order cost}}{Q}
$$

Because loads are rounded up, freight per MSF changes in steps with order size: the last truck or car is often only partly full.

# Decision outputs

Let $F_{\text{truck}}$ and $F_{\text{rail}}$ be the freight per MSF for each mode. The cheaper mode's freight per MSF is $F_{\text{best}}$:

$$
F_{\text{best}} = \min (F_{\text{truck}},\; F_{\text{rail}})
$$

$$
\text{Savings per MSF} = \left| F_{\text{truck}} - F_{\text{rail}} \right|
$$

$$
P_{\text{break-even}} = M + F_{\text{best}}
$$

The break-even delivered price $P$ is the lowest price per MSF that still earns the target mill net $M$ after freight is paid, since mill net = delivered price − freight per MSF.

**Median headline, lowest shown alongside.** The headline truck and rail prices are the median across carriers and rates, the typical price rather than the best one. The lowest single quote and the lowest rail rate are shown next to it in $/MSF, so a salesperson can see both how the lane usually prices and the best available option.

**Price range.** All ranges are shown in \$/MSF, converted from cost per load with the same rounded-up load count as the headline. When two or more carriers have rates on the lane, the range runs from the cheapest to the most expensive carrier. Otherwise it is $C_{\text{truck}} \times (1 \pm e)$, where $e = \max(8\%,\ \text{MAPE})$.

# Carrier comparison (rate index)

Each carrier with at least eight loads of 100 miles or more receives a rate index: its typical base rate relative to the plant's fitted line.

$$
I_k = \operatorname{median}_{\text{loads of carrier } k} \left( \frac{\text{base rate}}{\hat{B}(d)} \right)
$$

An index of 0.92 means the carrier usually prices about 8% below the plant's average line. For a carrier with no rate on a given lane, its estimated base rate is $B \times I_k$; fuel surcharge and tarp are then added as in Section 4.1. The estimate is flagged as less reliable when the carrier's longest load from the plant is under 85% of the lane's miles.

# Transit time and map routes

Transit time is a rough, user-adjustable estimate (the data contains no transit times):

$$
\text{Truck days} = \text{round up}\left( \frac{d}{500} \right), \qquad
\text{Rail days} = \text{round up}\left( 2 + \frac{d_{\text{rail}}}{250} \right)
$$

Map routes are for display only and do not affect cost. They are found with Dijkstra's shortest-path algorithm over a network built from public map data (Natural Earth). Each road segment's cost is its miles multiplied by a weight (Interstate 1.0, US highway 1.22, connectors 1.6) so routes favor Interstates as trucks do. Mapped route lengths came within about 4% of the client's recorded road miles on tested lanes (Chicago 942 vs. 946 miles; Minneapolis 941 vs. 941; Wichita 310 vs. 312).

# Worked examples

## Example 1: Duke, OK → Chicago, IL (500 MSF), priced from data

| Step | Calculation | Result |
|:--|:--|--:|
| Base rate | Median of 13 carriers' quoted base rates (\$1,685 to \$3,403) | \$2,650.00 |
| Cost per truckload | \$2,650 + \$1.05 × 946 + \$68 = \$2,650 + \$993.30 + \$68 | \$3,711.30 |
| Trucks needed | 500 ÷ 27.7 = 18.05, rounded up | 19 |
| Truck order cost | 19 × \$3,711.30 | \$70,514.70 |
| Truck freight per MSF | \$70,514.70 ÷ 500 | \$141.03 |
| Rail rate per car | Median of 2 actual BNSF rates, no switch charge | \$7,995.53 |
| Railcars needed | 500 ÷ 107.9 = 4.63, rounded up | 5 |
| Rail order cost | 5 × \$7,995.53 | \$39,977.63 |
| Rail freight per MSF | \$39,977.63 ÷ 500 | \$79.96 |
| Cheaper mode and savings | Rail; \$141.03 − \$79.96 | \$61.07 / MSF |
| Break-even delivered price | \$226.08 + \$79.96 | \$306.04 / MSF |

## Example 2: Duke, OK → Rockford, IL (500 MSF), estimated

| Step | Calculation | Result |
|:--|:--|--:|
| Road miles | 771.9 straight-line miles × 1.1616 (κ, shown rounded as 1.162 above) | 896.6 mi |
| Line estimate | \$434.80 + \$2.337 × 896.6 | \$2,530.33 |
| Regional adjustment | Five nearby lanes run 3.3% above the line; × 1.033 | \$2,614.78 |
| Cost per truckload | \$2,614.78 + \$1.05 × 896.6 + \$68 | \$3,624.22 |
| Truck freight per MSF | 19 × \$3,624.22 ÷ 500 | \$137.72 |
| Rail rate per car | \$5,117 + \$3.03 × 896.6, plus 1 assumed switch × \$450 | \$8,283 |
| Rail freight per MSF | 5 × \$8,283 ÷ 500 (labeled a rough estimate) | \$82.83 |

## Example 3: rail switch routes, Duke, OK → Toledo, OH

| Switch route | Rates | Price per railcar | Freight per MSF (5 cars, 500 MSF) |
|:--|--:|--:|--:|
| VIA East St. Louis, IL | 2 | \$8,328 | \$83.28 |
| VIA Chicago, IL | 2 | \$9,643 | \$96.43 |
| All routes (median of 4 rates, used as the headline rail price) | 4 | \$8,998 | \$89.98 |

# Design choices and limitations

**Medians instead of means.** Freight rates contain outliers (a carrier quoting far above the market, a mis-keyed value). The median is robust to these, so a single bad row cannot move a lane's price.

**A single current fuel surcharge.** Base rates are relatively stable, while fuel varies with diesel prices. Applying one current surcharge separates the two, keeps every lane comparable, and makes fuel scenarios a one-input change.

**Data hierarchy.** Quotes are preferred over shipments because they are the most current price; shipments are preferred over the model because they are actual paid rates. Every figure carries a label stating its basis, and charts use solid fills for figures taken from data and striped fills for estimates.

**Square-root weighting.** Lanes with many loads are more reliable, but weighting by $\sqrt{n}$ rather than $n$ prevents a few very busy lanes from dominating the fitted line.

**Limitations.**

- The rail estimating line is weak ($R^2 = 0.41$); modeled rail figures are directional only.
- The switch charge (\$450) and the cities each railroad serves directly are placeholders to be confirmed with logistics.
- Transit speeds are assumptions; the data contains no transit times.
- Estimated lanes assume a market behaves like the plant's average lane, adjusted by nearby lanes.
- Quote versus shipment classification depends on the Ship-To Name and Vol SQFT columns being blank for quotes.
