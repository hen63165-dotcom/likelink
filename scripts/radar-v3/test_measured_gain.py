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


if __name__ == '__main__':
    unittest.main()
