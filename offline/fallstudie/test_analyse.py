import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from analyse import analyse
from beispiel import erzeugen

class TestAnalyse(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)/"test.csv"
        erzeugen(self.path)

    def test_unterschied(self):
        a,b,c = analyse(self.path)
        self.assertEqual((a["absatz"],b["absatz"],a["basis"],a["leere_stunden"]),(24,24,48,8))
        self.assertEqual([x["hinweis"] for x in (a,b,c)],
                         ["Verfügbarkeit prüfen","Absatzrückgang prüfen","Beobachten"])

    def test_keine_zukunftsdaten(self):
        a = analyse(self.path,"2026-11-14")[0]
        self.assertEqual((a["n"],a["basis"],a["hinweis"]),(1,46,"Vergleich unzureichend"))

    def test_datenfehler(self):
        rows = self.path.read_text().splitlines()
        for bad in [rows[:-1],rows+[rows[1]],rows[:-1]+["C,2026-12-12,19,16,4,13"],
                    rows[:-1]+["C,2026-12-12,19,17,4,13"]]:
            self.path.write_text("\n".join(bad))
            with self.assertRaises(ValueError):
                analyse(self.path)

    def test_ausverkauf_am_ende(self):
        rows = self.path.read_text().splitlines()
        rows[-1] = "C,2026-12-12,19,16,16,0"
        self.path.write_text("\n".join(rows))
        self.assertEqual(analyse(self.path)[2]["hinweis"],"Zeitpunkt des Ausverkaufs offen")
