"""Read-only replay and separate prospective trial. Predict a verifiable three-day gain per slot.
Use fixed calendar lags, never length of the retained history. Train after the
fourth day. An absent follow-up costs a slot but is not evidence of a decline.
"""
import datetime as dt
import json
import numpy as np


def features(counts, d):
    c = counts[d]
    week = next((g for g in (7, 6, 8, 5, 9) if d-g in counts), None)
    if c < 10 or week is None or counts[d-week] <= 0:
        return None
    pace = (c / counts[d-week] - 1) * 7 / week
    target = (c + 9) // 10
    history = [counts.get(d-i) for i in range(8)]
    changes = [(a-b)/target if a is not None and b is not None else np.nan
               for a, b in zip(history, history[1:])]
    # A one-day spike leaves little evidence of repeat growth.
    residual = sum(changes[:4]) - max(0, *changes[:4])
    return [pace, np.log(c), target, week, sum(x is not None for x in history),
            residual, sum(x > 0 for x in changes), *changes]


def compare(ids, pace, scores, outcomes, k=20):
    order = sorted(range(len(ids)), key=lambda i: (-pace[i], ids[i]))
    rank = set(order[:k])
    model = set(sorted(order, key=lambda i: -scores[i])[:k])
    if min(len(rank), len(model), len(set(ids))) < k or len(set(ids)) != len(ids):
        raise ValueError("invalid pool")
    def missing(group):
        return sum(int(outcomes[i] == -1) for i in group)
    def hits(group):
        return sum(int(outcomes[i] == 1) for i in group)
    delta = hits(model) - hits(rank)
    return dict(model=hits(model), ranking=hits(rank), slots=k, shared=len(model & rank),
                missingModel=missing(model), missingRanking=missing(rank),
                low=delta-missing(rank-model), high=delta+missing(model-rank))


def replay(items, fit, min_train=2000, max_train=150000, *, today=None):
    rows = []
    last = 0
    for item, series in items.items():
        counts = {}
        for d, c in series:
            if today is not None and d > today:
                continue
            if not float(c).is_integer() or (d in counts and counts[d] != c):
                raise ValueError("invalid order count")
            counts[d] = int(c)
            last = max(last, d)
        for d, c in counts.items():
            x = features(counts, d)
            if x is None:
                continue
            after = counts.get(d+3, counts.get(d+4))
            label = -1 if after is None else int(10*after >= 11*c)
            rows.append((d, item, x, label))
    if not rows:
        return [] if today is None else None
    rows.sort()
    days, ids, x, outcomes = map(np.asarray, zip(*rows))
    result = []
    for d in ([today] if today is not None else np.unique(days[days+4 <= last])):
        tr = np.flatnonzero(days+4 <= d)[-max_train:]
        at = np.flatnonzero(days == d)
        if len(tr) < min_train or len(at) < 60 or (outcomes[tr] == 1).sum() < 20:
            continue
        predictions = fit(x[tr], (outcomes[tr] == 1).astype(int), x[at])
        if len(predictions) != len(at) or not np.isfinite(predictions).all():
            raise ValueError("invalid scores")
        if today is not None:
            # Same sort keys and tie-breaks as compare. Only base counts leave Python.
            order = sorted(range(len(at)), key=lambda i: (-x[at[i], 0], ids[at[i]]))
            def picks(indices):
                return [[str(ids[at[i]]), int(round(np.exp(x[at[i], 1])))] for i in indices[:20]]
            return dict(d=dt.date.fromordinal(int(d)).isoformat(), pool=len(at),
                        sides=dict(ranking=picks(order),
                                   measured=picks(sorted(order,key=lambda i:-predictions[i]))))
        result.append(dict(day=dt.date.fromordinal(int(d)).isoformat(), pool=len(at),
                           **compare(ids[at], x[at, 0], predictions, outcomes[at])))
    return result if today is None else None


def audit(items, rows_of, classifier, *, today=None):
    def fit(x, y, live):
        model = classifier(max_iter=150, learning_rate=0.06, max_leaf_nodes=15,
                           min_samples_leaf=40, l2_regularization=5, random_state=0)
        return model.fit(x, y).predict_proba(live)[:, 1]
    rows = replay({k: rows_of(v) for k, v in items.items()}, fit, today=today)
    if today is not None:
        return rows
    for row in rows:
        print("measured-gain-v1", json.dumps(row, sort_keys=True), flush=True)
    print("measured-gain-v1 mornings", len(rows), flush=True)
