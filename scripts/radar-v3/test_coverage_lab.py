import unittest
from hashlib import sha256

import coverage_lab as lab


def inputs():
    text = "race|2026-12-25|v2\nradar|100001|100|early"
    row = dict(item="100001", base=100, early=True, side="radar",
               store={"3":dict(grade="HIT", read="2026-12-28", orders=111),
                      "7":dict(grade="MISS", read="2027-01-01", orders=116),
                      "14":dict(grade="OPEN")})
    sheet = dict(opened=True, d="2026-12-25", opens="2027-01-01", text=text,
                 sha256=sha256(text.encode()).hexdigest(), picks=1, rows=[row])
    book = dict(kind="likelink-early-receipts/1", generatedAt="2027-01-01", sheets=[sheet],
                rule={"storeLines":{"3":10,"7":100,"14":50}})
    listing = dict(d="2027-01-01", at="2027-01-01T06:00:00Z", history=[],
                   outcomes=[dict(due="2026-12-31",rows=[dict(id="123456", to=400)])])
    return book, listing, lab.ordinal("2027-01-01")


class Coverage(unittest.TestCase):
    def test_unopened_and_undated_never_fill_readings(self):
        b, o, d = inputs()
        values = lab.additions(b, o, d)
        self.assertEqual(lab.merge({}, values, d-1), ({},0,0))
        data, added, conflicts = lab.merge({}, values, d)
        self.assertEqual((added, conflicts), (3,0))
        self.assertNotIn("123456", data)
        self.assertEqual(data["100001"][d], 116)

    def test_preserve_original_and_reject_conflicting_supplements(self):
        a = {"123456": {2:100}}
        values = {("123456",2):{120:2}, ("654321",3):{0:3,17:4}}
        self.assertEqual(lab.merge(a, values, 4), (a,0,2))
        earlier = lab.merge(a,values,3)[0]
        self.assertEqual(earlier["654321"][3],0)
        self.assertNotIn("654321",a)

    def test_schedule_uses_dates_not_future_results(self):
        b, _, d = inputs()
        w = lab.calendar(b)
        self.assertFalse(lab.scheduled(w,"100001",d-1,7))
        self.assertTrue(lab.scheduled(w,"100001",d,7))
        self.assertFalse(lab.scheduled(w,"100001",d,3))
        self.assertTrue(lab.scheduled(w,"100001",d+3,3))
        del b["sheets"][0]["rows"][0]["store"]
        self.assertEqual(w,lab.calendar(b))

    def test_invalid_seal_grade_or_date_fails(self):
        for field, val in [("sha256","0"*64), ("opens","2026-12-31"), ("picks",0)]:
            b,o,d=inputs()
            b["sheets"][0][field]=val
            with self.assertRaises(ValueError):
                lab.additions(b,o,d)
        b,o,d=inputs()
        b["sheets"][0]["rows"][0]["store"]["3"]["orders"]=98
        with self.assertRaises(ValueError):
            lab.additions(b,o,d)

    def test_shared_unread_cancels_and_exclusive_missing_counts(self):
        labels = {i:-1 for i in range(21)}
        labels[0] = 1
        self.assertEqual(lab.bounds(range(20), range(1,21), labels), (0,1))

    def test_thin_pool_and_original_order_are_preserved(self):
        a = [(str(i), 100, 1, [], [], None) for i in range(59)]
        self.assertEqual(lab.forecast({}, a, [], 100, 3)[2], "thin_pool")
        altered = [(r[0], 400, 99, [], [], None) for r in a]
        results, pool, status = lab.forecast({}, a, altered+[("99",20,0,[],[],None)], 100, 3)
        self.assertNotIn("original", results)
        self.assertEqual(pool[:59],a)
        self.assertEqual(status,"cold_start")


if __name__=="__main__":
    unittest.main()
