import json
import unittest
from datetime import date, datetime
from unittest.mock import patch
import subprocess
from pathlib import Path

import numpy as np
import observable_growth as og
import observable_trial as trial
from tempfile import TemporaryDirectory


class ObservableGrowthTests(unittest.TestCase):
    def setUp(self):
        self.end = date(2027, 1, 1).toordinal()
        self.items = {str(100000+i): {
            self.end-j: round((200+i) * (1-(i%12)/150)**j) for j in range(42)
        } for i in range(70)}

    def test_pool_order_and_outcomes_agree_with_existing_js(self):
        items = {i: [[str(date.fromordinal(d)), n] for d,n in series.items() if d%5 or d==self.end]
                 for i,series in self.items.items()}
        js = """
          import {duelSheet} from './radar-v3/lib/missDuel.js';
          import {reached} from './radar-v3/lib/missLab.js';
          import {readFileSync} from 'node:fs';
          const sheet=duelSheet(JSON.parse(readFileSync(0,'utf8')),'2027-01-01');
          console.log(JSON.stringify([sheet.sides.ranking,[10,20,50,100].map(c=>reached(c,c*11/10,10))]));
        """
        expected, labels = json.loads(subprocess.check_output(
            ['node','--input-type=module','-e',js], input=json.dumps(items).encode(),
            cwd=Path(__file__).resolve().parents[2]))
        result = og.run(items, date.fromordinal(self.end))
        for h in (3,7):
            self.assertEqual([list(x) for x in result[h]['ranking']], expected)
            self.assertEqual(len(set(result[h]['picks'])),20)
        self.assertEqual([og.outcome({1:n,4:n*11//10},1,3) for n in (10,20,50,100)], labels)

    def test_forecast_has_no_access_to_future_or_immature_labels(self):
        for h in (3,7):
            today = self.end-9
            days = og.table(self.items,self.end,h)
            early = og.table(self.items,today,h)
            baseline = og.select(early,today,h)
            self.assertEqual(baseline['status'],'model')
            self.assertEqual(baseline['train'],(42-9-5-h-2)*70)
            for d in days:
                if d+h+1>=today:
                    days[d]=[(*r[:5],9999) for r in days[d]]
            self.assertEqual(og.select(days,today,h),baseline)

    def test_missing_day_and_fallback_are_not_gains(self):
        self.assertEqual(og.outcome({1:100,4:0,5:200},1,3),0)
        self.assertEqual(og.outcome({1:100,5:200},1,3),1)
        self.assertEqual(og.outcome({1:100,6:200},1,3),-1)
        self.assertEqual(og.select({},self.end,3)['status'],'thin_pool')
        self.assertFalse(og.summary([])['observed_99'])
        days=og.table(self.items,self.end,3)
        r=og.select({self.end:days[self.end]},self.end,3)
        self.assertEqual(r['picks'],r['ranking'])
        self.assertEqual(r['status'],'cold_start')

    def test_unverified_rows_train_only_the_availability_estimator(self):
        days=og.table(self.items,self.end,3)
        for d in days:
            days[d][0]=(*days[d][0][:5],-1)
        sizes=[]
        def fit(x,y,live):
            self.assertTrue(set(y).issubset({0,1}))
            sizes.append(len(y))
            return np.ones(len(live))
        with patch.object(og,'estimate',fit):
            row=og.select(days,self.end,3)
        self.assertEqual(sizes,[row['train'],row['measured']])
        self.assertGreater(sizes[0],sizes[1])
        self.assertEqual(row['picks'],row['ranking'])

    def test_conflicts_rejected_and_future_ignored(self):
        stamp='2027-01-01'
        for ages in ([[stamp,14],[stamp,13]],[[stamp,-1]],[[stamp,False]]):
            with self.assertRaises(ValueError):
                og.parse({'123456':ages},date.fromordinal(self.end))
        self.assertFalse(og.parse({'123456':[['2027-01-02',12]]},date.fromordinal(self.end)))


    def test_shared_missing_outcomes_cancel(self):
        row = {"ranking":[[str(i),100] for i in range(20)],"picks":[[str(i),100] for i in range(1,21)]}
        pair=trial.paired(row,{"20":140},3)
        self.assertEqual([pair[k] for k in ("model","ranking","missingModel","missingRanking","low","high")],
                         [1,0,19,20,0,1])

    def test_no_early_pass_missing_day_or_overwrite(self):
        with TemporaryDirectory() as tmp:
            folder=Path(tmp)
            for j in range(38):
                day=trial.START+j*trial.DAY
                orders={str(i):2**j for i in range(40)}
                first=[[str(i),orders[str(i)]] for i in range(20)]
                second=[[str(i),orders[str(i)]] for i in range(20,40)]
                pred=dict(as_of=str(day),version=og.VERSION)
                for h in og.LINES:
                    pred[str(h)]=dict(day=str(day),horizon=h,status="model",ranking=first,picks=second)
                row=dict(day=str(day),utc=str(day)+"T12:00:00+00:00",version=og.VERSION,
                         orders=orders,library="test",predictions=pred if j<30 else None)
                (folder/(str(day)+".json")).write_text(json.dumps(row))
            self.assertFalse(trial.report(folder,trial.FINISH-trial.DAY)[3]["complete"])
            for h in og.LINES:
                final=trial.report(folder,trial.FINISH)[h]
                self.assertTrue(final["complete"])
                self.assertEqual(final["slots"],600)
                self.assertFalse(final["passed"])  # 600/600 on both sides is a tie
            source=json.dumps({"at":str(trial.START),"calls":[],"baseline":{"naive":[],"random":[]}}).encode()
            with patch.object(trial,"datetime") as clock:
                clock.now.return_value=datetime.fromisoformat(str(trial.START)+"T12:00:00+00:00")
                with self.assertRaises(FileExistsError):
                    trial.record(folder,source)
            (folder/(str(trial.START)+".json")).unlink()
            self.assertFalse(trial.report(folder,trial.FINISH)[7]["complete"])

if __name__=='__main__':
    unittest.main()
