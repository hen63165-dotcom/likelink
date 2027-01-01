"""Offline pool expansion. Does not write to the model, the trial or the source files."""
import argparse
from collections import defaultdict
from datetime import date
from hashlib import sha256
import json
from math import comb
from pathlib import Path

import observable_growth as og


def require(condition):
    if not condition:
        raise ValueError("invalid or inconsistent coverage input")


def ordinal(stamp):
    day = date.fromisoformat(stamp)
    require(str(day) == stamp)
    return day.toordinal()


def additions(book, listing, end):
    """Map (ID, observed day) to possible values and their earliest public release."""
    values = defaultdict(dict)

    def add(item, day, n, release):
        require(isinstance(item, str) and item.isascii() and item.isdigit() and 6 <= len(item) <= 20)
        require(type(n) is int and 0 <= n <= 2**53-1 and day <= release <= end)
        versions = values[item, day]
        versions[n] = min(release, versions.get(n, release))

    require(book["kind"] == "likelink-early-receipts/1" and ordinal(book["generatedAt"]) == end)
    require(book["rule"]["storeLines"] == {"3":10, "7":100, "14":50})
    seen = set()
    for sheet in book["sheets"]:
        day, release = ordinal(sheet["d"]), ordinal(sheet["opens"])
        require(day not in seen and day <= end and release == day+7)
        seen.add(day)
        require(sheet["opened"] is (release <= end))
        if not sheet["opened"]:
            continue
        require(sha256(sheet["text"].encode()).hexdigest() == sheet["sha256"])
        header, *lines = sheet["text"].split("\n")
        require(header == f"race|{sheet['d']}|v2" and len(lines) == len(sheet["rows"]) == sheet["picks"])
        for line, row in zip(lines, sheet["rows"]):
            if "item" not in row:
                require(line.startswith("doors|k:") and row["side"] == "doors")
                continue
            item, base = row["item"], row["base"]
            flag = {True:"early", False:"not", None:"unread"}[row["early"]]
            require(line == f"{row['side']}|{item}|{base}|{flag}" and base > 0)
            add(item, day, base, release)
            for h, pct in book["rule"]["storeLines"].items():
                grade = row["store"][h]
                if grade["grade"] in ("OPEN", "UNREAD"):
                    require("read" not in grade and "orders" not in grade)
                    continue
                read, count = ordinal(grade["read"]), grade["orders"]
                require(read >= day+int(h))
                expected = "HIT" if count*100 >= base*(100+pct) else "MISS"
                require(grade["grade"] == expected)
                add(item, read, count, max(read, release))

    require(ordinal(listing["d"]) == end and listing["at"][:10] == listing["d"])
    seen = set()
    for morning in listing["history"]:
        day = ordinal(morning["d"])
        require(day <= end and day not in seen)
        seen.add(day)
        for row in morning["items"]:
            add(row["id"], day, row["orders"], day)
    # 'outcomes' can contain late measurements without an actual reading date.
    # Never infer an observation date from the scheduled date.
    return values


def merge(base, values, as_of):
    series = {i: dict(rows) for i, rows in base.items()}
    conflicts = added = 0
    for (item, day), versions in values.items():
        visible = [v for v, released in versions.items() if released <= as_of]
        if not visible:
            continue
        existing = series.get(item, {}).get(day)
        if len(visible) != 1 or (existing is not None and existing != visible[0]):
            conflicts += 1
        elif existing is None:
            series.setdefault(item, {})[day] = visible[0]
            added += 1
    return series, added, conflicts


def live_rows(series, day, h):
    result = []
    for item, counts in sorted(series.items()):
        x = og.features(counts, day, h)
        if x is not None:
            result.append((item, counts[day], *x, None))
    return result


def calendar(book):
    """Only scheduled dates from already released selections. No outcome fields."""
    windows = defaultdict(set)
    for sheet in book["sheets"]:
        if not sheet["opened"]:
            continue
        release = ordinal(sheet["opens"])
        for row in sheet["rows"]:
            if "item" in row:
                # At release the 3 and 7 day dates have passed or arrived.
                # The 14-day measurement remains on the original schedule.
                windows[row["item"]].add((release, ordinal(sheet["d"])+14))
    return windows


def scheduled(windows, item, day, h):
    return any(release <= day and target in (day+h, day+h+1)
               for release, target in windows.get(item, ()))


def bounds(a, b, y):
    left, right = set(a), set(b)
    require(len(left) == len(right) == og.K)
    diff = sum(y[i] == 1 for i in left) - sum(y[i] == 1 for i in right)
    return (diff - sum(y[i] == -1 for i in right-left),
            diff + sum(y[i] == -1 for i in left-right))


def forecast(train, before, pool, day, h):
    # Keep original inputs exactly as they were. Append only genuinely new IDs.
    old_ids = {r[0] for r in before}
    candidates = before + [r for r in pool if r[0] not in old_ids]
    if len(candidates) < og.MIN_POOL:
        return {}, candidates, "thin_pool"
    forecasts = {}
    for name, group in (("original", before), ("expanded", candidates)):
        prediction = og.select({**train, day:group}, day, h)
        if "picks" in prediction:
            forecasts[name] = {key:[group[i][0] for i in prediction[key]]
                               for key in ("picks","ranking")}
    return forecasts, candidates, prediction["status"]


def current_sheet(doc, book, listing, *, planned=False):
    """Private local candidate lists only. Never called from the official trial."""
    today = date.fromisoformat(doc["at"])
    day = today.toordinal()
    original = og.parse(doc, today)
    expanded, added, conflicts = merge(original, additions(book, listing, day), day)
    windows = calendar(book)
    result = dict(as_of=str(today), planned_only=planned, scope="research_only",
                  additional_readings=added, conflicts=conflicts)
    for h in og.LINES:
        train = og.table(original, day, h)
        before = train.get(day, [])
        pool = eligible(expanded, before, windows, day, h, planned)
        forecasts, candidates, status = forecast(train, before, pool, day, h)
        bases = {r[0]:r[1] for r in candidates}
        lists = {side:{k:[[i,bases[i]] for i in ids] for k,ids in sides.items()}
                 for side,sides in forecasts.items()}
        result[h] = dict(status=status, original=len(before), expanded=len(candidates), lists=lists)
    return result


def eligible(series, before, windows, day, h, planned):
    pool = live_rows(series, day, h)
    old_ids = {r[0] for r in before}
    require(old_ids.issubset({r[0] for r in pool}))
    if planned:
        pool = [r for r in pool if r[0] in old_ids or scheduled(windows, r[0], day, h)]
    return pool


def compare_pools(doc, book, listing, *, planned=False):
    today = date.fromisoformat(doc["at"])
    end = today.toordinal()
    original = og.parse(doc, today)
    extra = additions(book, listing, end)
    _, added, conflicts = merge(original, extra, end)
    windows = calendar(book)
    out = dict(as_of=str(today), planned_only=planned, scope="exploratory retrospective pool comparison",
               additional_readings=added, conflicts=conflicts)
    for h in og.LINES:
        # Freeze training to the original source. Add candidates only to the
        # prediction morning; select() excludes that morning from training.
        train = og.table(original, end, h)
        rows = []
        for day in range(end-45, end+1):
            visible, _, _ = merge(original, extra, day)
            before = train.get(day, [])
            old_ids = {r[0] for r in before}
            pool = eligible(visible, before, windows, day, h, planned)
            row = dict(day=date.fromordinal(day).isoformat(), original=len(before), expanded=len(pool))
            rows.append(row)
            if day+h+1 > end or len(pool) < og.MIN_POOL:
                continue
            forecasts, candidates, row["status"] = forecast(train, before, pool, day, h)
            # Both sides see the same outcome source. Only use readings available
            # by the end of the fallback day, including the release delay.
            known, _, _ = merge(original, extra, day+h+1)
            y = {i:og.outcome(known[i], day, h) for i, *_ in candidates}
            for name, sides in forecasts.items():
                for side, ids in sides.items():
                    row[name+"_"+side] = dict(hits=sum(y[i]==1 for i in ids),
                                              missing=sum(y[i]==-1 for i in ids))
            row["extra_selected"] = sum(i not in old_ids for i in forecasts["expanded"]["picks"])
            expanded = forecasts["expanded"]
            row["rank_low"], row["rank_high"] = bounds(expanded["picks"], expanded["ranking"], y)
            if "original" in forecasts:
                row["low"], row["high"] = bounds(expanded["picks"], forecasts["original"]["picks"], y)
        paired = [r for r in rows if "original_picks" in r]
        extra_only = [r for r in rows if "expanded_picks" in r and "original_picks" not in r]
        out[h] = dict(paired=totals(paired, True), newly_eligible=totals(extra_only, False),
                      too_small=sum(r["expanded"] < og.MIN_POOL for r in rows[:-(h+1)]),
                      pending=h+1, days=rows)
    return out


def totals(rows, paired):
    out = dict(mornings=len(rows), slots=len(rows)*og.K, extra_selected=sum(r["extra_selected"] for r in rows),
               fallback=sum(r["status"]=="cold_start" for r in rows))
    for source in (("expanded","original") if paired else ("expanded",)):
        for key in ("picks","ranking"):
            name = source+"_"+key
            out[name] = {s:sum(r[name][s] for r in rows) for s in ("hits","missing")}
    for prefix, rival in [("rank_", "expanded_ranking"), ("", "original_picks")]:
        if not paired and not prefix:
            continue
        diff = [r["expanded_picks"]["hits"]-r[rival]["hits"] for r in rows]
        w, l = sum(x>0 for x in diff), sum(x<0 for x in diff)
        n = w+l
        p = min(1,2*sum(comb(n,i) for i in range(min(w,l)+1))/2**n) if n else None
        stats = dict(wins=w, losses=l, ties=diff.count(0), sign_p=p,
                     low=sum(r[prefix+"low"] for r in rows), high=sum(r[prefix+"high"] for r in rows))
        out.update({prefix+k:v for k,v in stats.items()})
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--planned", action="store_true")
    parser.add_argument("--sheet", action="store_true", help="emit private current-day research lists")
    args = parser.parse_args()
    run = current_sheet if args.sheet else compare_pools
    print(json.dumps(run(*(json.loads((args.folder/(k+".json")).read_text())
                                    for k in ("evidence","early","open-list")), planned=args.planned), allow_nan=False))
