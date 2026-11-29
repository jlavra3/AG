"""
Rate model behind the Duke Midwest Freight Map.

Run:  python rate_model.py "Purdue Volume History-2Sheet2.csv"
Needs: pandas, numpy  (pip install pandas numpy)

Prints every number the map uses: the truck formula, the rail formula,
each carrier's rate index, and the road-miles factor.
"""
import sys
from math import radians, sin, cos, asin, sqrt
import numpy as np
import pandas as pd

path = sys.argv[1] if len(sys.argv) > 1 else "Purdue Volume History-2Sheet2.csv"

# ---------------------------------------------------------------- 1. Load and clean
df = pd.read_csv(path)
for c in df.columns:                      # the export pads text with spaces
    if not pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c]):
        df[c] = df[c].astype(str).str.strip()
df["MSF"] = df["Sq Ft"] / 1000           # wallboard is priced per 1,000 sq ft

DUKE_SITE = 401                           # inferred: Duke's nearest stops are in OK/TX
MIDWEST = ["KS", "MO", "NE", "IA", "SD", "WI", "MN", "IL", "IN"]

truck = df[(df["Ship Via"] == "T")
           & (~df["Ship To Name"].str.contains("AMERICAN GYPSUM"))]   # drop plant-to-plant moves

# ---------------------------------------------------------------- 2. Truck model
# Straight-line fit: rate per load = a + b * miles, on Duke loads into Midwest states.
duke_mw = truck[(truck["Site ID"] == DUKE_SITE) & truck["Ship To State"].isin(MIDWEST)]
b, a = np.polyfit(duke_mw["TruckMileage"], duke_mw["Rate"], 1)
pred = a + b * duke_mw["TruckMileage"]
r2 = np.corrcoef(duke_mw["TruckMileage"], duke_mw["Rate"])[0, 1] ** 2
mape = (abs(duke_mw["Rate"] - pred) / duke_mw["Rate"]).mean()
print(f"TRUCK  rate/load = ${a:,.0f} + ${b:.3f} x miles   (n={len(duke_mw)}, R2={r2:.2f}, avg error {mape:.0%})")
print(f"       avg MSF per truck = {duke_mw['MSF'].mean():.1f}")

# ---------------------------------------------------------------- 3. Carrier index
# For each carrier: average of (what they actually charged / what the model predicts).
# 0.91 = about 9% cheaper than average; 1.25 = 25% more expensive.
duke_mw = duke_mw.assign(ratio=duke_mw["Rate"] / pred)
carriers = (duke_mw.groupby("Carrier Name")
            .agg(loads=("ratio", "size"), index=("ratio", "mean"))
            .query("loads >= 8")             # too few loads = noise
            .sort_values("index"))
longest = truck[truck["Site ID"] == DUKE_SITE].groupby("Carrier Name")["TruckMileage"].max()
carriers["longest_load_mi"] = longest
print("\nCARRIER INDEX (Duke Midwest lanes, 8+ loads)")
print(carriers.round(3).to_string())

# ---------------------------------------------------------------- 4. Rail model
rail = df[(df["Ship Via"] == "R") & df["Carrier Name"].str.contains("B N S F")]
b_r, a_r = np.polyfit(rail["TruckMileage"], rail["Rate"], 1)
r2_r = np.corrcoef(rail["TruckMileage"], rail["Rate"])[0, 1] ** 2
print(f"\nRAIL   rate/car = ${a_r:,.0f} + ${b_r:.3f} x miles   (n={len(rail)}, R2={r2_r:.2f})")
print(f"       avg MSF per railcar = {df[df['Ship Via'] == 'R']['MSF'].mean():.1f}")

# ---------------------------------------------------------------- 5. Miles for cities with no history
# Road miles ~= straight-line miles x a factor, measured on lanes we do have.
def straight_line_miles(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * asin(sqrt(h))

DUKE = (34.664, -99.568)
known = {  # city: (lat, lon, Duke's actual truck miles from the data)
    "Kansas City": (39.11, -94.63, 486), "Wichita": (37.69, -97.34, 296),
    "Omaha": (41.26, -95.94, 595), "Des Moines": (41.59, -93.62, 681),
    "Butler WI": (43.105, -88.07, 1025), "Topeka": (39.05, -95.68, 439),
}
factor = np.median([m / straight_line_miles(*DUKE, la, lo) for la, lo, m in known.values()])
print(f"\nROAD-MILES FACTOR = {factor:.2f} x straight-line distance")

# ---------------------------------------------------------------- 6. Example quote
def quote(miles, order_msf=500, msf_truck=28, msf_car=114, switches=0, switch_fee=450, carrier_index=1.0):
    per_truck = (a + b * miles) * carrier_index
    per_car = a_r + b_r * miles + switches * switch_fee
    trucks, cars = -(-order_msf // msf_truck), -(-order_msf // msf_car)   # round up
    return per_truck * trucks / order_msf, per_car * cars / order_msf

chicago_mi = straight_line_miles(*DUKE, 41.88, -87.63) * factor
t, r = quote(chicago_mi)
print(f"\nEXAMPLE Duke -> Chicago ({chicago_mi:,.0f} mi, 500 MSF): truck ${t:.2f}/MSF, rail ${r:.2f}/MSF")
