import datetime as dt
from pathlib import Path
import runpy
import unittest

api = runpy.run_path(str(Path(__file__).with_name('verified-yield.py')))


class ResearchTests(unittest.TestCase):
    def test_shared_missing_cancels(self):
        pool = {i: (0, (), y) for i, y in enumerate([None, 1, None, 0])}
        d = api['compare'](pool, [0, 1], [0, 2])
        self.assertEqual((d['low'], d['high'], d['delta']), (-1, 0, -1))
        self.assertEqual(d['headroom'], 0)

    def test_daily_cap_and_no_evidence(self):
        pool = {i: (0, (), int(i>=2)) for i in range(100)}
        d = api['compare'](pool, list(range(20)), list(range(2, 22)))
        self.assertEqual((d['ceiling'], d['headroom']), (20, 2))
        self.assertIsNone(api['report']([])['five_pp_feasible'])
        self.assertTrue(api['report']([d])['five_pp_feasible'])

    def test_exact_threshold_and_delayed_read(self):
        a = [['2026-12-01', 50], ['2026-12-08', 100], ['2026-12-12', 110]]
        day = api['ordinal']('2026-12-08')
        rows, _ = api['make_rows']({'a': a, 'b': a+[['2026-12-11', 109]]})
        self.assertEqual([rows[day][k][2] for k in ['a','b']], [1,0])
        with self.assertRaises(ValueError):
            api['make_rows']({'x': a+[['2026-12-08', 9]]})

    def test_no_lookahead_and_missing_items_still_compete(self):
        start = dt.date(2026, 1, 1)
        def series(n):
            return [[(start+dt.timedelta(days=i)).isoformat(), 20+i] for i in range(n)]
        items = {str(i): series(27) for i in range(61)}
        cutoff = api['replay'](items)
        self.assertTrue(cutoff)
        for k in list(items)[:60]:
            items[k] = series(31)
        self.assertEqual(cutoff, api['replay'](items)[:len(cutoff)])
        # Even with only one future reading, the last eligible day is retained.
        items = {str(i): series(23) for i in range(60)}
        items['0'] = series(27)
        last = api['replay'](items)[-1]
        self.assertEqual(last['pool'], 60)
        self.assertGreaterEqual(last['candidate']['missing'], 19)


if __name__ == '__main__':
    unittest.main()
