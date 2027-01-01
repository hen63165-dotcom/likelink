"""Independent Radar V3 challenger. Read-only, no access to sealed experiments."""
import argparse
from collections import defaultdict
from datetime import date
import json
import math
from pathlib import Path
from statistics import median

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from threadpoolctl import threadpool_limits

from measured_gain import compare

VERSION = "observable-growth-1"
LINES = {3: 10, 7: 25}
K, MIN_POOL, MIN_TRAIN, MAX_TRAIN = 20, 60, 1200, 150000


def parse(doc, through):
    """Accept private items.json or the smaller, selected public evidence archive."""
    if "calls" in doc:
        if date.fromisoformat(doc["at"]) < through:
            raise ValueError("source predates requested day")
        groups = doc["baseline"]
        entries = ((r["id"], r["readings"]) for r in doc["calls"] + groups["naive"] + groups["random"])
    else:
        entries = doc.items()
    series = defaultdict(dict)
    for item, readings in entries:
        if not isinstance(item, str) or not item.isascii() or not item.isdigit():
            raise ValueError("invalid identifier")
        for stamp, value, *_ in readings:
            when = date.fromisoformat(stamp)
            if when > through:
                continue
            if type(value) is not int or not 0 <= value <= 2**53-1:
                raise ValueError("invalid count")
            if series[item].setdefault(when.toordinal(), value) != value:
                raise ValueError("conflicting daily readings")
    return series


def features(counts, d, h):
    """Only fixed calendar lags. Absent readings stay unknown, never zero orders."""
    c = counts.get(d)
    week = next((lag for lag in (7, 6, 8, 5, 9) if d-lag in counts), None)
    if c is None or c < 10 or not week or counts[d-week] == 0:
        return None
    pace = (c/counts[d-week]-1)*7/week
    need = (c*LINES[h]+99)//100
    lags = [counts.get(d-i) for i in range(10)]
    changes = [(a-b)*h/need if a is not None and b is not None else math.nan
               for a, b in zip(lags, lags[1:])]
    observed = [x for x in changes[:7] if math.isfinite(x)]
    positives = sum(max(x, 0) for x in observed)
    concentration = max(observed)/positives if positives else math.nan
    # Changes in the corresponding 30-day window are a proxy, not daily sales.
    old = counts.get(d-30)
    leaving = counts.get(d-30+h)
    turnover = (leaving-old)/need if old is not None and leaving is not None else math.nan
    recent = [int(x is not None) for x in lags[1:]]
    availability = [sum(recent), week, math.log(c), *recent]
    growth = [pace, math.log(c), need, concentration, turnover, len(observed),
              median(observed) if observed else math.nan, sum(x > 0 for x in observed), *changes]
    return pace, availability, growth


def outcome(counts, d, h):
    after = counts.get(d+h, counts.get(d+h+1))
    # Match missLab.js reached exactly, including its floating point boundary.
    return -1 if after is None else int(after >= counts[d]*(1+LINES[h]/100) and after > counts[d])


def table(series, through, h):
    days = defaultdict(list)
    for item, counts in sorted(series.items()):
        for d in counts:
            if d > through or d < through-105:
                continue
            x = features(counts, d, h)
            if x is not None:
                y = outcome(counts, d, h) if d+h+1 <= through else None
                days[d].append((item, counts[d], *x, y))
    return days


def estimate(x, y, live):
    if len(np.unique(y)) == 1:
        return np.full(len(live), float(y[0]))
    model = HistGradientBoostingClassifier(max_iter=65, learning_rate=.06, max_leaf_nodes=9,
        min_samples_leaf=40, l2_regularization=6, random_state=0, early_stopping=False)
    return model.fit(x, y).predict_proba(live)[:, 1]


def select(days, d, h):
    pool = days.get(d, [])
    stamp = date.fromordinal(d).isoformat()
    result = dict(day=stamp, horizon=h, pool=len(pool))
    if len(pool) < MIN_POOL:
        return dict(result, status="thin_pool")
    # Outcome may arrive one day late. Keep that entire day outside training.
    blocks, n = [], 0
    for t in sorted(days, reverse=True):
        if t+h+1 >= d:
            continue
        if t < d-60 or n+len(days[t]) > MAX_TRAIN:
            break
        blocks.append(days[t])
        n += len(days[t])
    train = [r for block in reversed(blocks) for r in block]
    y = np.asarray([r[5] for r in train], dtype=int)
    measured = y != -1
    ids = [r[0] for r in pool]
    ranking = sorted(range(len(pool)), key=lambda i: (-pool[i][2], ids[i]))
    result.update(train=n, measured=int(measured.sum()), ranking=ranking[:K])
    if n < MIN_TRAIN or min((y == 1).sum(), (y == 0).sum()) < 20:
        return dict(result, status="cold_start", picks=ranking[:K])
    with threadpool_limits(limits=1):
        read = estimate(np.asarray([r[3] for r in train]), measured.astype(int),
                        np.asarray([r[3] for r in pool]))
        gain = estimate(np.asarray([r[4] for r in train])[measured], y[measured],
                        np.asarray([r[4] for r in pool]))
    score = read*gain
    if not np.isfinite(score).all():
        raise ValueError("invalid prediction")
    picks = sorted(ranking, key=lambda i: -score[i])[:K]
    return dict(result, status="model", picks=picks)


def summary(rows):
    valid = [r for r in rows if "slots" in r]
    w = sum(r["model"] > r["ranking"] for r in valid)
    l = sum(r["model"] < r["ranking"] for r in valid)
    n = w+l
    p = min(1, 2*sum(math.comb(n, i) for i in range(min(w, l)+1))/2**n) if n else None
    sums = {k:sum(r[k] for r in valid) for k in
            ("model","ranking","slots","shared","missingModel","missingRanking","low","high")}
    if valid and all("ceiling" in r for r in valid):
        sums["ceiling"] = sum(r["ceiling"] for r in valid)
    return dict(**sums, mornings=len(valid), insufficient=len(rows)-len(valid),
                fallback=sum(r["status"]=="cold_start" for r in valid), wins=w, losses=l,
                ties=len(valid)-n, sign_p=p, observed_99=bool(sums["slots"] and 100*sums["model"] >= 99*sums["slots"]))


def run(doc, as_of, replay=False):
    last = as_of.toordinal()
    series = parse(doc, as_of)
    result = dict(version=VERSION, as_of=str(as_of), scope="retrospective" if replay else "research_only",
                  source="selected_public_archive" if "calls" in doc else "items")
    for h in LINES:
        days = table(series, last, h)
        if not replay:
            r = select(days, last, h)
            for k in ("picks","ranking"):
                if k in r:
                    r[k] = [days[last][i][:2] for i in r[k]]
            result[h] = r
            continue
        rows = []
        for d in range(last-45, last-h):
            r = select(days, d, h)
            rows.append(r)
            if "picks" not in r:
                continue
            pool = days[d]
            picks, rank = r.pop("picks"), r.pop("ranking")
            priorities = np.zeros(len(pool))
            priorities[picks] = 1
            y = [row[5] for row in pool]
            r.update(compare([row[0] for row in pool], [row[2] for row in pool], priorities, y))
            r["ceiling"] = min(K, y.count(1))
            if r["ranking"] != sum(y[i] == 1 for i in rank):
                raise ValueError("ranking mismatch")
        result[h] = dict(summary=summary(rows), days=rows)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("as_of", type=date.fromisoformat)
    parser.add_argument("--replay", action="store_true")
    args = parser.parse_args()
    print(json.dumps(run(json.loads(args.source.read_text()), args.as_of, args.replay), allow_nan=False))
