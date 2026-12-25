"""The learn lab (the owner, 24.12: "keep going until it beats the simple ranking, without lying").

Why: on the blind test's 400-item sample there are about seven winners a morning and the simple ranking already holds
two thirds of the best score anyone could get there (3 days: 131 of a possible 197 over 27 mornings), so little room
is left to win it. The whole measured pool holds far more winners than 20 places: that is where an order can differ.

Fixed before the first run (a look back on the radar's real readings, never a sealed result):
  - pool, pace, simple ranking and hit are the miss lab's (radar-v3/lib/missLab.js): read that morning, >= 10 orders,
    a pace against a reading 5-9 days older; +10% in 3 days, +25% in 7, and at least one more order;
  - ONE contender, `learned`: gradient-boosted trees on what was readable that morning (FEATURES below), trained again
    every morning only on mornings whose outcome day is already behind it (n' + h + 1 <= n), at least 2,000 rows;
  - beside it, for understanding only: `misses` (the sealed miss duel's rule), `best` (perfect knowledge);
  - verdict on the later half of the mornings only: more mornings won than lost against the simple ranking, a
    two-sided sign test p <= 0.025 (two horizons are read) and a higher hit share. Mornings overlap, so the same
    count is printed on every (h+1)th morning too. Losses are printed.
Read only, no network; totals only, never an item.   python3 scripts/radar-v3/learn-eval.py <state dir>
"""
import datetime as dt
import json
import math
import os
import sys

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier

K, MIN_ORDERS, MIN_TRAIN, MAX_TRAIN, P = 20, 10, 2000, 150_000, 0.025
LINES = {3: 10, 7: 25}
FEATURES = ["pace", "pace3", "step1", "log_orders", "need", "noise_z", "jump_share", "readings", "age", "leaving",
            "older_pace", "price", "price_vs_usual", "price_vs_week", "price_vs_yesterday", "price_vs_low"]


def day(s):
    return dt.date.fromisoformat(s).toordinal()


def rows_of(series):
    by = {}
    for r in series if isinstance(series, list) else []:
        try:
            n, o = day(r[0]), float(r[1])
        except (TypeError, ValueError, IndexError):
            continue
        if math.isfinite(o) and o >= 0:
            by[n] = o
    return sorted(by.items())


def facts(rows, i, prices, h):
    """What was readable on the morning of rows[i], from readings up to it only; None when outside the pool."""
    n, c = rows[i]
    if c < MIN_ORDERS:
        return None
    older, week = None, [rows[i]]
    three = one = None
    for j in range(i - 1, -1, -1):
        gap = n - rows[j][0]
        if gap > 9:
            break
        if gap == 1:
            one = rows[j]
        if three is None and 2 <= gap <= 4:
            three = rows[j]
        if gap >= 5 and (older is None or abs(gap - 7) < abs(n - older[0] - 7)):
            older = rows[j]
    if older is None or older[1] <= 0:
        return None
    pace = (c / older[1] - 1) * 7 / (n - older[0])
    week = [r for r in rows[max(0, i - 9):i + 1] if r[0] >= older[0]]
    rise = c - older[1]
    jump = max([b[1] - a[1] for a, b in zip(week, week[1:])] + [0]) / rise if rise > 0 and len(week) >= 3 else math.nan
    fading = three is not None and c - three[1] <= 0
    marked = fading or (h == 3 and jump >= 0.8)
    before = [r for r in rows[:i] if 12 <= n - r[0] <= 16]
    past = dict(rows[:i])
    a, b = past.get(n - 30), past.get(n - 30 + h)
    need = max(1, math.ceil(c * LINES[h] / 100))
    p = [x for x in prices if x[0] <= n and x[0] >= n - 21]
    f5 = [math.nan] * 5
    if p:
        now, prev = p[-1][1], [x[1] for x in p[:-1]]
        wk = [x[1] for x in p if 4 <= n - x[0] <= 9]
        yd = [x[1] for x in p if 1 <= n - x[0] <= 3]
        lg = lambda q: math.log(now / q) if q > 0 and now > 0 else math.nan
        f5 = [math.log(now) if now > 0 else math.nan, lg(float(np.median(prev))) if prev else math.nan,
              lg(wk[-1]) if wk else math.nan, lg(yd[-1]) if yd else math.nan, lg(min(prev)) if prev else math.nan]
    x = [pace, (c / three[1] - 1) * 7 / (n - three[0]) if three and three[1] > 0 else math.nan,
         c - one[1] if one else math.nan, math.log(c), need, rise / math.sqrt(c + older[1]), jump, i + 1, n - rows[0][0],
         (b - a) / c if a is not None and b is not None else math.nan,
         (older[1] / before[-1][1] - 1) if before and before[-1][1] > 0 else math.nan, *f5]
    return pace, marked, x


def table(items, prices, h):
    """Every (morning, item) of the pool: day, id, pace, marked, features, outcome (None = never read on its day)."""
    out = []
    for iid, series in items.items():
        rows = rows_of(series)
        if len(rows) < 2:
            continue
        at = dict(rows)
        pr = prices.get(iid) or []
        for i in range(1, len(rows)):
            n, c = rows[i]
            f = facts(rows, i, pr, h)
            if f is None:
                continue
            after = at.get(n + h, at.get(n + h + 1))
            y = None if after is None else int(after >= c * (1 + LINES[h] / 100) and after >= c + 1)
            out.append((n, iid, *f, y))
    return out


def sign_p(w, l):
    n = w + l
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(min(w, l) + 1)) / 2 ** n) if n else None


# The audit (written after the first reading, run 51473058807, to try to break it): a stored series may be trimmed as
# it grows, so how long it is could whisper about its future; `strict` drops every fact that rests on that length, and
# `readings` leaves the store's prices out as well.
STRICT = [i for i, f in enumerate(FEATURES) if f not in ("readings", "age", "leaving", "older_pace")]
READINGS = [i for i in STRICT if not FEATURES[i].startswith("price")]


def fnv(s):
    h = 0x811C9DC5
    for ch in s:
        h = ((h ^ ord(ch)) * 0x01000193) & 0xFFFFFFFF
    return h


def scores(X, Y, tr, at, cols):
    m = HistGradientBoostingClassifier(max_iter=150, learning_rate=0.06, max_leaf_nodes=15, min_samples_leaf=40, l2_regularization=5, random_state=0)
    A = X[:, cols]
    use = np.array([len(np.unique(c[~np.isnan(c)])) > 1 for c in A[tr].T])  # a fact nobody had yet teaches nothing
    return dict(zip(at.tolist(), m.fit(A[tr][:, use], Y[tr]).predict_proba(A[at][:, use])[:, 1].tolist()))


def audit(items, prices, h, last):
    """The strict orders on the whole pool as run live (an unread pick is no hit), and on a 400-item sample a morning."""
    t = sorted((r for r in table(items, prices, h) if r[0] + h <= last), key=lambda r: (r[0], r[1]))
    D, X = np.array([r[0] for r in t]), np.array([r[4] for r in t], dtype=float)
    Y = np.array([-1 if r[5] is None else r[5] for r in t])
    ms = []
    for n in sorted(set(D.tolist())):
        tr, live = np.where((D + h + 1 <= n) & (Y >= 0))[0][-MAX_TRAIN:], np.where(D == n)[0]
        if len(tr) < MIN_TRAIN or (Y[live] >= 0).sum() < 60 or Y[tr].sum() < 20:
            continue
        s = {"strict": scores(X, Y, tr, live, STRICT), "readings": scores(X, Y, tr, live, READINGS)}
        iso = dt.date.fromordinal(n).isoformat()
        sample = sorted(live.tolist(), key=lambda i: fnv(f"{iso}|{t[i][1]}"))[:400]
        row = {"n": n}
        for name, pool in (("pool", live.tolist()), ("sample", sample)):
            tops = {"ranking": sorted(pool, key=lambda i: (-t[i][2], t[i][1]))[:K], **{k: sorted(pool, key=lambda i: (-v[i], -t[i][2], t[i][1]))[:K] for k, v in s.items()}}
            row[name] = {k: (int((Y[v] == 1).sum()), int((Y[v] >= 0).sum()), [t[i][1] for i in v]) for k, v in tops.items()}
        ms.append(row)
    late = ms[len(ms) // 2:]
    for name in ("pool", "sample"):
        for part, set_ in (("earlier half", ms[:len(ms) // 2]), ("later half", late), (f"later half, every {h + 1}th", late[::h + 1])):
            for side in ("ranking", "strict", "readings"):
                a, b = (sum(m[name][side][j] for m in set_) for j in (0, 1))
                w = sum(m[name][side][0] > m[name]["ranking"][0] for m in set_)
                l = sum(m[name][side][0] < m[name]["ranking"][0] for m in set_)
                p = sign_p(w, l)
                u = len({i for m in set_ for i in m[name][side][2]})
                print(f"  audit {h} days · {name.ljust(6)} · {part} · {side.ljust(8)} {a} hits of {K * len(set_)} named, {b} read, {u} different products" + ("" if side == "ranking" else f" · won {w} lost {l} (p {'-' if p is None else round(p, 4)})"), flush=True)


def run(items, prices, h, last):
    t = table(items, prices, h)
    t = [r for r in t if r[0] + h <= last]
    t.sort(key=lambda r: (r[0], r[1]))
    D = np.array([r[0] for r in t])
    X = np.array([r[4] for r in t], dtype=float)
    Y = np.array([-1 if r[5] is None else r[5] for r in t])
    mornings = []
    for n in sorted(set(D.tolist())):
        tr = np.where((D + h + 1 <= n) & (Y >= 0))[0][-MAX_TRAIN:]
        te = np.where((D == n) & (Y >= 0))[0]
        if len(tr) < MIN_TRAIN or len(te) < 60 or Y[tr].sum() < 20:
            continue
        live = np.where(D == n)[0]
        s = scores(X, Y, tr, live, list(range(len(FEATURES))))
        rank = sorted(te.tolist(), key=lambda i: (-t[i][2], t[i][1]))
        orders = {"ranking": rank, "misses": [i for i in rank if not t[i][3]],
                  "learned": sorted(te.tolist(), key=lambda i: (-s[i], -t[i][2], t[i][1])),
                  "best": sorted(te.tolist(), key=lambda i: -Y[i])}
        # As it would run live: twenty named before anyone knows which will be read again; the unread are counted.
        lv = {"ranking": sorted(live.tolist(), key=lambda i: (-t[i][2], t[i][1]))[:K],
              "learned": sorted(live.tolist(), key=lambda i: (-s[i], -t[i][2], t[i][1]))[:K]}
        mornings.append({"n": n, "pool": len(te), "winners": int(Y[te].sum()),
                         "hits": {k: int(Y[v[:K]].sum()) for k, v in orders.items()},
                         "live": {k: (int((Y[v] == 1).sum()), int((Y[v] >= 0).sum())) for k, v in lv.items()},
                         "same": len({t[i][1] for i in orders["learned"][:K]} & {t[i][1] for i in rank[:K]})})
    return mornings


def tally(ms, side):
    w = sum(m["hits"][side] > m["hits"]["ranking"] for m in ms)
    l = sum(m["hits"][side] < m["hits"]["ranking"] for m in ms)
    hits = sum(m["hits"][side] for m in ms)
    return hits, K * len(ms), w, l, sign_p(w, l)


def lines(h, ms):
    iso = lambda n: dt.date.fromordinal(n).isoformat()
    if not ms:
        return [f"learn {h} days: no morning to grade"]
    late = ms[len(ms) // 2:]
    out = [f"learn {h} days, +{LINES[h]}%: {len(ms)} mornings {iso(ms[0]['n'])}..{iso(ms[-1]['n'])}, the later half from {iso(late[0]['n'])} · pool a morning {min(m['pool'] for m in ms)}-{max(m['pool'] for m in ms)}, winners {min(m['winners'] for m in ms)}-{max(m['winners'] for m in ms)}"]
    for name, part in (("earlier half", ms[:len(ms) // 2]), ("later half", late), (f"later half, every {h + 1}th morning", late[::h + 1])):
        for side in ("ranking", "learned", "misses", "best"):
            a, b, w, l, p = tally(part, side)
            out.append(f"  {name} · {side.ljust(8)} {a}/{b} ({round(100 * a / b, 1) if b else '-'}%)" + ("" if side == "ranking" else f" · won {w} lost {l} (p {'-' if p is None else round(p, 4)})"))
    for side in ("ranking", "learned"):
        a, b = (sum(m["live"][side][j] for m in late) for j in (0, 1))
        out.append(f"  later half as run live · {side.ljust(8)} {a}/{b} read ({round(100 * a / b, 1) if b else '-'}%), unread {K * len(late) - b}")
    out.append(f"  picks shared with the ranking, a morning: {round(sum(m['same'] for m in late) / len(late), 1)} of {K}")
    out.append("  later half, morning by morning (learned:ranking): " + " ".join(f"{m['hits']['learned']}:{m['hits']['ranking']}" for m in late))
    a, b, w, l, p = tally(late, "learned")
    out.append(f"  leads: {'YES' if w > l and p is not None and p <= P and a > tally(late, 'ranking')[0] else 'no'}")
    return out


def sheet(items, prices, last):
    """This morning's sheet for the sealed learn duel (radar-v3/lib/learnDuel.js): item numbers and base orders only."""
    out = {"d": dt.date.fromordinal(last).isoformat(), "pool": 0, "sides": {}}
    for h in LINES:
        t = sorted(table(items, prices, h), key=lambda r: (r[0], r[1]))
        D, X = np.array([r[0] for r in t]), np.array([r[4] for r in t], dtype=float)
        Y = np.array([-1 if r[5] is None else r[5] for r in t])
        tr, live = np.where((D + h + 1 <= last) & (Y >= 0))[0][-MAX_TRAIN:], np.where(D == last)[0]
        if len(tr) < MIN_TRAIN or Y[tr].sum() < 20 or len(live) < 60:
            return None
        s = scores(X, Y, tr, live, STRICT)
        pick = lambda key: [[t[i][1], int(math.exp(X[i][FEATURES.index("log_orders")]) + 0.5)] for i in sorted(live.tolist(), key=key)[:K]]
        out["pool"] = len(live)
        out["sides"][f"learned{h}"] = pick(lambda i: (-s[i], -t[i][2], t[i][1]))
        out["sides"]["ranking"] = pick(lambda i: (-t[i][2], t[i][1]))
        print(f"learn sheet: {h} days, trained on {len(tr)} known outcomes ({int(Y[tr].sum())} grew)", flush=True)
    return out


def main():
    making = len(sys.argv) > 1 and sys.argv[1] == "sheet"
    args = sys.argv[2:] if making else sys.argv[1:]
    d = args[0] if args else "hunter-in"
    items = json.load(open(os.path.join(d, "items.json")))
    try:
        raw = json.load(open(os.path.join(d, "prices.json")))
    except (OSError, ValueError):
        raw = {}
    raw = raw.get("ledger", raw) if isinstance(raw, dict) else {}
    prices = {k: [(day(r[0]), float(r[1])) for r in v if isinstance(r, list) and len(r) > 1 and r[1]] for k, v in raw.items() if k in items and isinstance(v, list)}
    last = max(r[-1][0] for r in map(rows_of, items.values()) if r)
    if making:
        made = sheet(items, prices, last)
        # cleanSheet explicitly takes only its original sides. Never replace
        # a learned selection if this independent run fails.
        if made:
            try:
                from measured_gain import audit as live_gain
                made["measuredGain"] = live_gain(items, rows_of, HistGradientBoostingClassifier, today=last)
            except Exception:
                print("measured-gain-v1 unavailable", flush=True)
        with open(args[1], "w") as f:
            json.dump(made, f)
        print("learn sheet: made" if made else "learn sheet: too little known yet; none made")
        return
    print(f"learn: {len(items)} measured items, {len(prices)} with a price record · a look back, never a sealed result", flush=True)
    longest = max(len(v) for v in items.values() if isinstance(v, list))
    print(f"learn: the longest series holds {longest} readings; {sum(len(v) == longest for v in items.values() if isinstance(v, list))} items hold that many", flush=True)
    # Research runner only, after the sheet mode return. Separate replay,
    # fixed before its first run. Never writes to the sealed duel.
    from measured_gain import audit as measured_audit
    measured_audit(items, rows_of, HistGradientBoostingClassifier)
    for h in LINES:
        audit(items, prices, h, last)
    for h in LINES:
        for x in lines(h, run(items, prices, h, last)):
            print(x, flush=True)


if __name__ == "__main__":
    main()
