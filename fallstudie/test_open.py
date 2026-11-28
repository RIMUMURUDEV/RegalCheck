import unittest
from analyse import analyse
import test_analyse


class Opening(unittest.TestCase):
    setUp = test_analyse.TestAnalyse.setUp

    def test_empty_at_open(self):
        rows = self.path.read_text().splitlines()
        self.path.write_text(
            "\n".join(
                x.rsplit(",", 3)[0] + ",0,0,0" if x.startswith("A,2026-12-12,") else x
                for x in rows
            )
        )
        a = analyse(self.path)[0]
        self.assertEqual((a["leer_ab"], a["leere_stunden"]), (8, 12))
