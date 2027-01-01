"""Cross-check the public calculator against the released SQL summaries."""
import csv
import json
import unittest
from src.figure import ROOT, render


def table(name):
    with (ROOT / 'data/may-2025' / ('vw_' + name + '.csv')).open(encoding='utf-8') as f:
        return list(csv.DictReader(f))


class SnapshotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        code = (ROOT / 'muve/calculator.js').read_text(encoding='utf-8')
        payload = code.split('const [data,model]=', 1)[1]
        cls.data = json.JSONDecoder().raw_decode(payload)[0][0]

    def test_control_totals(self):
        national, = table('national_summary')
        quality, = table('data_quality')
        baseline, = table('budget_baseline')
        for row, key in [(national, 'national'), (quality, 'qa')]:
            self.assertEqual(row['YEAR_MONTH'], '2025-05')
            for field in row.keys() - {'YEAR_MONTH'}:
                self.assertAlmostEqual(float(row[field]), self.data[key][field], places=5)
        self.assertEqual(int(national['total_items']), 884007)
        self.assertAlmostEqual(float(baseline['annualised_cost']), self.data['baseline'] * 12, places=4)

    def test_board_and_medicine_values(self):
        for key, name, code, field, prefix, count in [
            ('boards', 'icb_analysis', 'ICB_CODE', 'code', 'total_', 42),
            ('products', 'presentation_analysis', 'BNF_PRESENTATION_NAME', 'name', '', 4)
        ]:
            rows = table(name)
            entries = {x[field]: x for x in self.data[key]}
            self.assertEqual(len(entries), count)
            self.assertEqual(len(rows), count)
            self.assertEqual(set(entries), {r[code] for r in rows})
            for row in rows:
                for metric in ('items', 'tablets', 'nic', 'cost'):
                    col = prefix + ('actual_cost' if metric == 'cost' else metric)
                    self.assertAlmostEqual(float(row[col]), entries[row[code]][metric], places=5)

    def test_readme_figure(self):
        self.assertEqual(render(), (ROOT / 'docs/icb-comparison.svg').read_text(encoding='utf-8'))
