"""Isolated daily local receipts for observable-growth-1. No network or deployment."""
import argparse
import hashlib
import json
import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import sklearn

import observable_growth as model

START = date(2027, 1, 2)
DAY = timedelta(days=1)
N = 30
FINISH = START+(N-1+max(model.LINES)+1)*DAY


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def check(ok):
    if not ok:
        raise ValueError("unexpected date, source, version or receipt")


def snapshot(raw, now):
    today = now.date()
    check(now.utcoffset()==timedelta(0) and START <= today <= FINISH)
    doc = json.loads(raw)
    check(doc["at"] == str(today))
    orders = {i:s[today.toordinal()] for i,s in model.parse(doc,today).items() if today.toordinal() in s}
    picks = model.run(doc,today) if today < START+N*DAY else None
    return dict(day=str(today),utc=now.isoformat(),version=model.VERSION,library=sklearn.__version__,
                source=digest(raw),orders=orders,predictions=picks)


def record(folder, raw):
    now = datetime.now(timezone.utc)
    result = snapshot(raw,now)
    check(datetime.now(timezone.utc).date()==now.date())
    data = json.dumps(result,separators=(",",":"),allow_nan=False).encode()
    folder.mkdir(mode=0o700,parents=True,exist_ok=True)
    path = folder/(result["day"]+".json")
    with open(path,"xb",opener=lambda p,flags: os.open(p,flags,0o600)) as f:
        f.write(data)
    return digest(data)


def paired(prediction, counts, h):
    base = dict(prediction["ranking"])
    picks = dict(prediction["picks"])
    check(len(base)==len(picks)==len(prediction["ranking"])==len(prediction["picks"])==model.K)
    check(all(base[i]==picks[i] for i in base.keys() & picks.keys()))
    ids = sorted(base.keys() | picks.keys())
    y = [model.outcome({0:(base|picks)[i],h:counts[i]},0,h) if i in counts else -1 for i in ids]
    return model.compare(ids,[int(i in base) for i in ids],[int(i in picks) for i in ids],y)


def report(folder, through):
    receipts, gaps = {}, []
    libraries = set()
    for j in range((min(FINISH,through)-START).days+1):
        day = START+j*DAY
        path = folder/(str(day)+".json")
        if not path.is_file():
            gaps.append(str(day))
            continue
        r = json.loads(path.read_text())
        stamp = datetime.fromisoformat(r["utc"])
        check(r["day"]==str(day) and stamp.date()==day and stamp.utcoffset()==timedelta(0))
        check(r["version"]==model.VERSION and all(type(c) is int and c>=0 for c in r["orders"].values()))
        libraries.add(r["library"])
        if j<N:
            p = r["predictions"]
            check(p["as_of"]==str(day) and p["version"]==model.VERSION)
            for h in model.LINES:
                pred = p[str(h)]
                check(pred["day"]==str(day) and pred["horizon"]==h)
                check(pred["status"] in ("thin_pool","cold_start","model"))
                if pred["status"]!="thin_pool":
                    check(all(r["orders"].get(i)==c for side in ("ranking","picks") for i,c in pred[side]))
        receipts[day] = r
    out = dict(through=str(through),gaps=gaps,receipts=len(receipts),libraries=sorted(libraries),
               scope="local receipts, no independent timestamp")
    for h in model.LINES:
        rows, thin = [], []
        for day,r in receipts.items():
            if not r["predictions"]:
                continue
            p = r["predictions"][str(h)]
            if p["status"]=="thin_pool":
                thin.append(str(day))
                continue
            due = day+h*DAY
            if due in receipts and due+DAY in receipts:
                counts = receipts[due+DAY]["orders"] | receipts[due]["orders"]
                rows.append(dict(**paired(p,counts,h),status=p["status"]))
        sums = model.summary(rows)
        complete = (through>=FINISH and len(libraries)==1 and not gaps and sums["mornings"]==N)
        sums["passed"] = bool(complete and not sums["fallback"] and sums["observed_99"]
             and sums["low"]>0 and sums["wins"]>sums["losses"] and sums["sign_p"]<=0.025)
        sums.update(thin=thin,complete=complete)
        out[h]=sums
    return out


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder",type=Path)
    parser.add_argument("--source",type=Path)
    args=parser.parse_args()
    if args.source:
        print(record(args.folder,args.source.read_bytes()))
    print(json.dumps(report(args.folder,datetime.now(timezone.utc).date()),allow_nan=False))
