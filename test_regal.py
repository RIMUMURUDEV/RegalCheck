from contextlib import closing
import io, unittest, tempfile
from pathlib import Path
from unittest.mock import patch
from openpyxl import Workbook, load_workbook
import data
from data import DAY, date, ROOT
from forecast import forecast
from planning import plan, dispatch
from app import app


class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.patch = patch.object(data, "DB", Path(cls.tmp.name) / "test.sqlite")
        cls.patch.start()
        with patch.object(data, "demo", return_value=[]):
            data.init()
        cls.client = app.test_client()
        cls.headers = {"X-Regal": "local"}
        cls.post = classmethod(
            lambda cls, k, v: cls.client.post("/api/" + k, json=v, headers=cls.headers)
        )
        cls.raw = (ROOT / "Beispiel.csv").read_bytes()

    @classmethod
    def tearDownClass(cls):
        cls.patch.stop()
        cls.tmp.cleanup()

    def upload(self, raw, name="Test", ext="csv"):
        return self.client.post(
            "/api/import",
            headers=self.headers,
            data={"file": (io.BytesIO(raw), "daten." + ext), "source": name},
        )

    def test_csv_atomic(self):
        self.assertEqual(self.upload(self.raw).json["count"], 120)
        self.assertEqual(self.upload(self.raw).status_code, 400)
        self.assertEqual(self.upload(self.raw, "Demo").status_code, 400)
        with closing(data.connect()) as db:
            self.assertEqual(
                db.execute("SELECT COUNT(*) FROM daily WHERE source='Test'").fetchone()[
                    0
                ],
                120,
            )
        q = dict(
            source="Test",
            shop="Würzburg",
            item="Vollmilch",
            start="2026-09-01",
            end="2026-12-17",
            asof="2026-12-18",
        )
        self.assertEqual(len(self.post("overview", q).json["rows"]), 108)
        self.assertEqual(len(self.post("forecast", q).json["f"]["scores"]), 4)

    def test_invalid(self):
        head = ";".join(data.FIELDS) + "\n"
        a = "A;B;01.01.2026;5;0;2;0;3;2,49;1;2;0;1\n"
        for bad in [
            a + a,
            a + a.replace("01.01", "03.01"),
            a + a.replace("01.01", "02.01"),
            a.replace(";5;", ";-1;"),
            a.replace(";3;", ";2;"),
            a.replace("2,49", "NaN"),
            a.replace("A;", "=A;"),
        ]:
            self.assertEqual(self.upload((head + bad).encode(), "Bad").status_code, 400)
        self.assertEqual(self.upload((head + a).encode(), "Bad").status_code, 200)
        self.assertEqual(
            self.upload(
                (
                    head
                    + a.replace("01.01", "02.01")
                    .replace(";5;", ";3;")
                    .replace(";0;3;2,", ";0;1;2,")
                ).encode(),
                "Bad",
            ).status_code,
            200,
        )

    def test_excel(self):
        w = Workbook()
        w.create_sheet("Daten")
        w.active = 1
        w.active.append(data.FIELDS)
        w.active.append(["A", "B", date(2026, 1, 1), 2, 3, 4, 0, 1, 2.1, 1, 4, 0, 1])
        out = io.BytesIO()
        w.save(out)
        self.assertEqual(self.upload(out.getvalue(), "Excel", "xlsx").json["count"], 1)

    def test_scenario(self):
        self.post(
            "save",
            dict(title="Plan", data={"q": {"source": "Test"}, "r": {"margin": 123}}),
        )
        self.assertEqual(self.post("saved", {}).json[0]["data"]["r"]["margin"], 123)

    def test_exports(self):
        for fmt in ["csv", "xlsx", "pdf"]:
            res = self.post(
                "export",
                dict(
                    title="Prüfung",
                    context="Würzburg",
                    fmt=fmt,
                    rows=[["Artikel", "Wert"], ["=Test", 1.25]],
                ),
            )
            self.assertEqual(res.status_code, 200)
            if fmt == "xlsx":
                s = load_workbook(io.BytesIO(res.data)).active
                self.assertEqual(s["B2"].value, 1.25)
                self.assertNotEqual(s["A2"].data_type, "f")
            if fmt == "pdf":
                self.assertTrue(res.data.startswith(b"%PDF"))
            if fmt == "csv":
                self.assertIn(b"'=Test", res.data)


class Models(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = [
            dict(
                zip(
                    "source shop item day opening delivery sold waste rest price cost life promo active".split(),
                    r,
                )
            )
            for _, r in zip(range(730), data.demo())
        ]
        cls.start = date.fromisoformat(cls.rows[-1]["day"]) + DAY
        cls.f = forecast(cls.rows, cls.start)
        cls.last = cls.rows[-1]

    def test_demo_balance(self):
        for i, x in enumerate(self.rows):
            self.assertEqual(
                x["opening"] + x["delivery"], x["sold"] + x["waste"] + x["rest"]
            )
            if i:
                self.assertEqual(x["opening"], self.rows[i - 1]["rest"])

    def test_no_future(self):
        future = dict(self.last, day=self.start.isoformat(), sold=999999)
        self.assertEqual(self.f, forecast(self.rows + [future], self.start))
        self.assertEqual(len(self.f["scores"]), 4)
        self.assertEqual(self.f["best"], self.f["scores"][0]["name"])
        self.assertGreater(self.f["folds"], 1)

    def test_holdout_is_separate(self):
        cutoff = (self.start - 14 * DAY).isoformat()
        changed = [
            dict(row, sold=row["sold"] + 100) if row["day"] >= cutoff else row
            for row in self.rows
        ]
        other = forecast(changed, self.start)
        self.assertEqual(self.f["scores"], other["scores"])
        self.assertEqual(self.f["best"], other["best"])
        self.assertTrue(all(x["day"] < cutoff for x in other["tests"]))
        self.assertAlmostEqual(
            other["control"]["metrics"]["bias"],
            self.f["control"]["metrics"]["bias"] - 100,
        )

    def test_short_history(self):
        result = forecast(self.rows[-12:], self.start)
        self.assertEqual(result["best"], "Moving Average")
        self.assertIsNone(result["control"]["metrics"])

    def test_fifo_expiration(self):
        self.assertEqual(dispatch([(1, 5), (3, 7)], 0, 3), ([(3, 7)], 0, 2))
        self.assertEqual(dispatch([(1, 5), (3, 7)], 0, 6), ([(3, 6)], 0, 0))

    def test_published_example(self):
        self.assertEqual(self.f["control"]["n"], 10)
        self.assertEqual(self.f["control"]["metrics"]["mae"], 8.5)
        self.assertEqual(self.f["best"], "Ridge")
        self.assertEqual(sum(r["demand"] for r in self.f["days"]), 510)

    def test_reference_dates(self):
        self.assertEqual(self.start, date(2026, 12, 18))
        self.assertEqual(self.rows[0]["day"], "2024-12-18")

    def test_restrictions(self):
        for life in [1, 2, 6, 40]:
            for lead in [0, 2, 6]:
                for budget in [0, 200, 1000]:
                    p = plan(
                        self.f,
                        dict(self.last, life=life),
                        dict(
                            stock=5,
                            capacity=150,
                            lead=lead,
                            pack=7,
                            minimum=15,
                            gap=2,
                            budget=budget,
                        ),
                    )
                    self.assertLessEqual(p["spent"], budget)
                    prev = -5
                    for i, r in enumerate(p["days"]):
                        q = r["delivery"]
                        self.assertLessEqual(q + r["opening"], 150)
                        self.assertEqual(
                            q + r["opening"], r["sold"] + r["rest"] + r["waste"]
                        )
                        self.assertEqual(r["sold"] + r["missing"], r["demand"])
                        if q:
                            self.assertGreaterEqual(i, lead)
                            self.assertGreaterEqual(i - prev, 2)
                            self.assertGreaterEqual(q, 15)
                            self.assertEqual(q % 7, 0)
                            prev = i
                        if life == 1:
                            self.assertEqual(r["rest"], 0)

    def test_manual(self):
        for opts in [
            dict(manual=[1] * 7),
            dict(lead=2, manual=[24] * 7),
            dict(capacity=1, stock=2),
            dict(budget=0, manual=[60] * 7),
        ]:
            with self.assertRaises(ValueError):
                plan(self.f, self.last, opts)
        p = plan(self.f, self.last, dict(allowed=[False] * 7))
        self.assertEqual(p["delivery"], 0)


if __name__ == "__main__":
    unittest.main()
