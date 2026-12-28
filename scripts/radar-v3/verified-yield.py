"""Offline research only. Forecast a *measured* 10% gain at day 3 or 4.
Read a local items.json without any network. Never export listing identifiers.
"""
import datetime as dt
import json
import sys
from collections import defaultdict
from math import log2

K = 20
MIN_POOL = 60
MIN_TRAIN = 300


def ordinal(day):
    return dt.date.fromisoformat(day).toordinal()


def make_rows(items):
    # One row per eligible listing and selection date. Do not require survival.
    rows = defaultdict(dict)
    latest = None
    for item, series in items.items():
        counts = {}
        for record in series:
            d, c = ordinal(record[0]), record[1]
            if not isinstance(c, int) or isinstance(c, bool) or c < 0:
                continue
            if d in counts and counts[d] != c:
                raise ValueError("inconsistent daily count")
            counts[d] = c
            latest = d if latest is None else max(latest, d)
        for d, c in counts.items():
            if c < 10:
                continue
            gap = next((i for i in (7, 6, 8, 5, 9) if d-i in counts), None)
            if gap is None or not counts[d-gap]:
                continue
            pace = (c / counts[d-gap] - 1) * 7 / gap
            # Four recent days only. No total series length or future coverage.
            freq = sum(d-i in counts for i in range(1, 5))
            size = min(5, int(log2(c / 10)))
            after = counts.get(d+3, counts.get(d+4))
            hit = None if after is None else int(after*10 >= c*11)
            rows[d][item] = (pace, (size, freq), hit)
    return rows, latest


def select(features, history):
    # Estimate P(read) independently of growth. Prior equivalent to 30
    # observations at the historical global read rate in each sparse cell.
    read, total = history[None]
    prior = (read+1)/(total+2)

    def score(i):
        pace, cell = features[i]
        yes, n = history.get(cell, (0, 0))
        coverage = (yes+30*prior)/(n+30)
        return max(0, pace)*coverage

    def key(i):
        return -features[i][0], i

    rank = sorted(features, key=key)[:K]
    candidate = sorted(features, key=lambda i: (-score(i), *key(i)))[:K]
    return rank, candidate


def compare(pool, rank, candidate):
    results = {}
    for name, ids in [('rank', rank), ('candidate', candidate)]:
        results[name] = dict(hits=sum(pool[i][2] == 1 for i in ids),
                             missing=sum(pool[i][2] is None for i in ids))
    # Shared unread outcomes cancel exactly under either interpretation.
    new, removed = set(candidate)-set(rank), set(rank)-set(candidate)
    delta = results['candidate']['hits'] - results['rank']['hits']
    ceiling = min(len(rank), sum(r[2] == 1 for r in pool.values()))
    return dict(**results, swaps=len(new), delta=delta, ceiling=ceiling,
                headroom=ceiling-results["rank"]["hits"],
                low=delta-sum(pool[i][2] is None for i in removed),
                high=delta+sum(pool[i][2] is None for i in new))


def replay(items):
    rows, last = make_rows(items)
    if last is None:
        return []
    history = defaultdict(lambda: [0, 0])
    result = []
    for d in range(min(rows, default=last), last-3):
        # Today's readings may be used, including yesterday's delayed follow-up.
        for _, cell, label in rows.get(d-4, {}).values():
            for group in (None, cell):
                history[group][0] += int(label is not None)
                history[group][1] += 1
        pool = rows.get(d, {})
        if len(pool) < MIN_POOL or history[None][1] < MIN_TRAIN:
            continue
        inputs = {i: (pace, cell) for i, (pace, cell, _) in pool.items()}
        rank, candidate = select(inputs, history)
        result.append(dict(day=dt.date.fromordinal(d).isoformat(), pool=len(pool),
                           **compare(pool, rank, candidate)))
    return result


def report(days):
    slots = K * len(days)
    gain = sum(d['delta'] for d in days)
    headroom = sum(d['headroom'] for d in days)
    return dict(
        mornings=len(days), slots=slots,
        hits={s: sum(d[s]['hits'] for d in days) for s in ('rank','candidate')},
        missing={s: sum(d[s]['missing'] for d in days) for s in ('rank','candidate')},
        verified_gain=gain, possible_growth_gain=[sum(d[k] for d in days) for k in ('low','high')],
        max_extra_verified_hits=headroom,
        max_extra_verified_pp=100*headroom/slots if slots else None,
        five_pp_feasible=100*headroom >= 5*slots if slots else None,
        days=days)


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf8') as file:
        print(json.dumps(report(replay(json.load(file))), indent=2))
