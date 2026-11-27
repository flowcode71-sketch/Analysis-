"""Fetch GLD (Alpaca) and BTC (Deribit) options, compute zones + gamma flip, write options.json.
On ANY failure the old options.json is left untouched (levels stay frozen)."""
import os, json, math, sys, time, statistics, datetime as dt
import requests
A = {"APCA-API-KEY-ID": os.environ.get("ALPACA_API_KEY", ""), "APCA-API-SECRET-KEY": os.environ.get("ALPACA_SECRET_KEY", "")}
NOW = dt.datetime.now(dt.timezone.utc)
def get(url, **kw):
    r = requests.get(url, timeout=30, **kw); r.raise_for_status(); return r.json()
def ncdf_pdf(x): return math.exp(-x * x / 2) / math.sqrt(2 * math.pi)
def gamma(S, K, T, iv):  # Black-Scholes gamma, r=0
    if min(S, K, T, iv) <= 0: return 0.0
    d1 = (math.log(S / K) + 0.5 * iv * iv * T) / (iv * math.sqrt(T))
    return ncdf_pdf(d1) / (S * iv * math.sqrt(T))
def T_years(exp):  # options expire ~21:00 UTC (US) / 08:00 UTC (Deribit)
    return max((exp - NOW).total_seconds() / 31557600, 1 / 365 / 24)
try: OLD = json.load(open("options.json"))
except Exception: OLD = {}
def buckets(rows, spot, mult, mp, name):
    """Per-strike [chart price, GEX, open interest, OI change since previous run] for each expiry choice."""
    prev = ((OLD.get("assets") or {}).get(name) or {}).get("oiMap") or {}
    exps = sorted({r["exp"] for r in rows}); today = NOW.date()
    sel = {"nearest": lambda r: r["exp"] == exps[0], "0dte": lambda r: r["exp"].date() == today,
           "week": lambda r: (r["exp"] - NOW).days <= 7, "month": lambda r: (r["exp"] - NOW).days <= 31, "all": lambda r: True}
    out = {}
    for n, f in sel.items():
        d = {}
        for r in rows:
            if not f(r) or not r["oi"] or not r["iv"]: continue
            g = r["gamma"] or gamma(spot, r["strike"], T_years(r["exp"]), r["iv"])
            v = d.setdefault(r["strike"], [0, 0]); v[0] += (1 if r["type"] == "C" else -1) * g * r["oi"] * mult * spot ** 2 * 0.01; v[1] += r["oi"]
        out[n] = [[round(k * mp, 2), round(v[0]), round(v[1]), (round(v[1] - prev[str(k)]) if str(k) in prev else None)] for k, v in sorted(d.items())]
    return out
def analyse(rows, spot, mult, mult_price, has_volume, name):
    """rows: dict(strike, type 'C'/'P', oi, iv, gamma|None, exp datetime, vol|None). Strikes/spot in underlying units."""
    by = {}
    for r in rows:
        if not r["oi"] or not r["iv"]: continue
        g = r["gamma"] if r["gamma"] else gamma(spot, r["strike"], T_years(r["exp"]), r["iv"])
        s = 1 if r["type"] == "C" else -1
        b = by.setdefault(r["strike"], {"gex": 0, "oi": 0, "vgex": 0})
        gex = s * g * r["oi"] * mult * spot ** 2 * 0.01
        b["gex"] += gex; b["oi"] += r["oi"]; b["vgex"] += abs(g) * (r["vol"] or 0) * mult
    ks = sorted(by)
    if len(ks) < 3: raise RuntimeError("too few strikes")
    sp = statistics.median([b - a for a, b in zip(ks, ks[1:])])
    # merge strikes closer than 0.6 x spacing
    zones = []
    for k in ks:
        if zones and k - zones[-1]["hi"] < 0.6 * sp:
            z = zones[-1]; z["hi"] = k; z["strikes"].append(k)
        else: zones.append({"lo": k, "hi": k, "strikes": [k]})
    for z in zones:
        z["gex"] = sum(by[k]["gex"] for k in z["strikes"]); z["oi"] = sum(by[k]["oi"] for k in z["strikes"])
        z["vgex"] = sum(by[k]["vgex"] for k in z["strikes"])
        z["src"] = max(z["strikes"], key=lambda k: abs(by[k]["gex"]))
    mx = lambda key: max(abs(z[key]) for z in zones) or 1
    mg, mo, mv = mx("gex"), mx("oi"), mx("vgex")
    for z in zones:
        z["score"] = round((0.5 * abs(z["gex"]) / mg + 0.3 * z["oi"] / mo + 0.2 * z["vgex"] / mv) if has_volume
                           else (0.6 * abs(z["gex"]) / mg + 0.4 * z["oi"] / mo), 3)
    def out(z, n, side):
        return {"label": f"{side}{n}", "lo": (z["lo"] - sp / 2) * mult_price, "hi": (z["hi"] + sp / 2) * mult_price,
                "score": z["score"], "strike": z["src"], "gex": z["gex"], "strikes": len(z["strikes"])}
    res = sorted([z for z in zones if z["src"] > spot], key=lambda z: -z["score"])[:4]
    sup = sorted([z for z in zones if z["src"] < spot], key=lambda z: -z["score"])[:4]
    res.sort(key=lambda z: z["src"]); sup.sort(key=lambda z: -z["src"])
    notes = []
    if len(res) < 4: notes.append(f"Only {len(res)} valid resistance zone(s): not enough strikes with open interest above price.")
    if len(sup) < 4: notes.append(f"Only {len(sup)} valid support zone(s): not enough strikes with open interest below price.")
    if not has_volume: notes.append("Volume not available: score uses GEX 60% + open interest 40%.")
    # gamma flip: total GEX across hypothetical prices
    def total(S): return sum((1 if r["type"] == "C" else -1) * gamma(S, r["strike"], T_years(r["exp"]), r["iv"]) * r["oi"] * mult * S * S * 0.01
                             for r in rows if r["oi"] and r["iv"])
    grid = [spot * (0.8 + 0.4 * i / 160) for i in range(161)]; tv = [total(S) for S in grid]
    flip = None
    cross = [i for i in range(160) if tv[i] == 0 or tv[i] * tv[i + 1] < 0]
    if cross:
        i = min(cross, key=lambda i: abs(grid[i] - spot))
        flip = grid[i] if tv[i] == 0 else grid[i] - tv[i] * (grid[i + 1] - grid[i]) / (tv[i + 1] - tv[i])
        flip *= mult_price
    else: notes.append("No gamma flip: total GEX does not cross zero within +/-20% of price.")
    return {"flip": flip, "resistance": [out(z, i + 1, "R") for i, z in enumerate(res)],
            "support": [out(z, i + 1, "S") for i, z in enumerate(sup)], "notes": notes, "spacing": sp * mult_price,
            "b": buckets(rows, spot, mult, mult_price, name), "oiMap": {str(k): by[k]["oi"] for k in ks}}
def gold():
    base, trade = "https://data.alpaca.markets", "https://paper-api.alpaca.markets"
    snaps, tok = {}, None
    while True:
        j = get(f"{base}/v1beta1/options/snapshots/GLD", headers=A, params={"feed": "indicative", "limit": 1000, **({"page_token": tok} if tok else {})})
        snaps.update(j.get("snapshots", {})); tok = j.get("next_page_token")
        if not tok: break
    cons, tok = {}, None
    while True:
        j = get(f"{trade}/v2/options/contracts", headers=A, params={"underlying_symbols": "GLD", "limit": 1000, "status": "active", **({"page_token": tok} if tok else {})})
        for c in j.get("option_contracts", []): cons[c["symbol"]] = c
        tok = j.get("next_page_token")
        if not tok: break
    gld = get(f"{base}/v2/stocks/GLD/snapshot", headers=A, params={"feed": "iex"})["latestTrade"]["p"]
    hl = requests.post("https://api.hyperliquid.xyz/info", json={"type": "allMids", "dex": "xyz"}, timeout=30); hl.raise_for_status()
    gold_px = float(hl.json()["xyz:GOLD"])  # fetched right after GLD, same moment
    ratio = gold_px / gld
    rows = []
    for s, c in cons.items():
        sn = snaps.get(s)
        if not sn or not c.get("open_interest"): continue
        exp = dt.datetime.fromisoformat(c["expiration_date"]).replace(hour=21, tzinfo=dt.timezone.utc)
        if exp < NOW or (exp - NOW).days > 60: continue
        g = sn.get("greeks") or {}
        rows.append({"strike": float(c["strike_price"]), "type": "C" if c["type"] == "call" else "P", "oi": float(c["open_interest"]),
                     "iv": sn.get("impliedVolatility"), "gamma": g.get("gamma"), "exp": exp, "vol": None})
    a = analyse(rows, gld, 100, ratio, False, "GOLD")
    return {**a, "spot": gold_px, "ratio": ratio, "source": "Alpaca GLD options (indicative feed) + Hyperliquid xyz:GOLD", "contracts": len(rows)}
def btc():
    j = get("https://www.deribit.com/api/v2/public/get_book_summary_by_currency", params={"currency": "BTC", "kind": "option"})["result"]
    rows, spot = [], None
    for x in j:
        _, d, k, t = x["instrument_name"].split("-")
        exp = dt.datetime.strptime(d, "%d%b%y").replace(hour=8, tzinfo=dt.timezone.utc)
        if exp < NOW or (exp - NOW).days > 60 or not x.get("mark_iv"): continue
        spot = x["underlying_price"]  # Deribit: 1 contract = 1 BTC, open_interest in BTC
        rows.append({"strike": float(k), "type": t, "oi": x["open_interest"], "iv": x["mark_iv"] / 100, "gamma": None, "exp": exp, "vol": x.get("volume")})
    a = analyse(rows, spot, 1, 1, True, "BTC")
    return {**a, "spot": spot, "source": "Deribit public options", "contracts": len(rows)}
if __name__ == "__main__":
    out = {"generated": NOW.isoformat(), "dealerSign": "estimated dealer sign (calls +, puts -)", "assets": {}}
    for name, fn in (("GOLD", gold), ("BTC", btc)):
        try: out["assets"][name] = fn()
        except Exception as e: print(f"{name} failed: {e!r}", file=sys.stderr); out["assets"][name] = None
    old = {}
    try: old = json.load(open("options.json"))
    except Exception: pass
    for n, v in out["assets"].items():  # failed asset keeps its previous frozen levels and old timestamp
        if v is None and old.get("assets", {}).get(n): out["assets"][n] = old["assets"][n]
    if not any(out["assets"].values()): sys.exit("Nothing succeeded; options.json not changed")
    for n, v in out["assets"].items():
        if v and "asOf" not in v: v["asOf"] = out["generated"]
    json.dump(out, open("options.json", "w"), indent=1)
