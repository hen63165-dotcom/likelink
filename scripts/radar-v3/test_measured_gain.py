import unittest
import numpy as np
from measured_gain import compare, features, replay


class ReplayTests(unittest.TestCase):
    def test_future_changes_do_not_change_inputs(self):
        s = {d: 50+d for d in range(10)}
        np.testing.assert_equal(features(s, 9), features({**s, 10: 70000}, 9))
        self.assertIsNone(features({9: 12}, 9))

    def test_unread_overlap_cancels(self):
        row = compare(['1','2','3'], [3,2,1], [3,1,2], [-1,-1,1], 2)
        self.assertEqual((row['model'], row['ranking'], row['low'], row['high']), (1,0,0,1))

    def test_complete_window_and_no_lookahead(self):
        items = {str(i): [(d, 100+10*d) for d in range(16)] for i in range(60)}
        calls = []
        def fit(x, y, live):
            calls.append(len(y))
            self.assertLessEqual(np.exp(x[:,1]).max(), np.exp(live[0,1])-39.99)
            return np.zeros(len(live))
        rows = replay(items, fit, min_train=60)
        self.assertEqual(calls, [60,120,180])
        self.assertTrue(all(r['ranking']==r['model']==20 for r in rows))

    def test_day_three_first_exact_threshold_and_missing(self):
        items = {str(i): [(d,100+10*d) for d in range(10)]+[(12,208),(13,209)] for i in range(60)}
        fit = lambda x, y, live: np.zeros(len(live))
        self.assertEqual(replay(items, fit, 60)[0]['model'], 0)
        for series in items.values():
            series.pop(-2)
        self.assertEqual(replay(items, fit, 60)[0]['model'], 20)


    def test_live_matches_replay_on_identical_pool_and_ignores_future(self):
        items = {str(100000+i): [(d, 100+10*d+i) for d in range(10)] +
                 [(12, 400 if i>=40 else 100), (13, 0)] for i in range(60)}
        fit = lambda x, y, live: live[:,1]
        live = replay(items, fit, 60, today=9)
        self.assertEqual(live, replay({i:s[:-2] for i,s in items.items()}, fit, 60, today=9))
        self.assertEqual(live['sides']['ranking'][0], ['100000',190])
        self.assertEqual(live['sides']['measured'][0], ['100059',249])
        historical = replay(items, fit, 60)[0]
        for name, side in [('model','measured'), ('ranking','ranking')]:
            self.assertEqual(sum(items[i][-2][1]*10>=11*c for i,c in live['sides'][side]),historical[name])


if __name__ == '__main__':
    unittest.main()
