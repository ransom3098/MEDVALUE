"""Regression tests use invented records only and never open the live database."""
from contextlib import closing
from pathlib import Path
from shutil import copyfile
import sqlite3
import tempfile
import unittest

from src.pipeline import ROOT, VIEWS, refresh


class RefreshTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.source = self.root / 'raw/EPD_SNOMED_209901.csv'
        self.db = self.root / 'Database/medvalue.db'
        self.source.parent.mkdir()
        copyfile(ROOT / 'data/demo' / self.source.name, self.source)

    def test_preview_creates_no_database(self):
        refresh(self.root)
        self.assertFalse(self.db.exists())
        self.assertFalse((self.root / 'Data').exists())

    def test_apply_twice(self):
        refresh(self.root, True)
        refresh(self.root, True)
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*),SUM(ITEMS) FROM prescribing').fetchone(), (3, 9))
            self.assertEqual(db.execute('SELECT unassigned_items FROM vw_data_quality').fetchone(), (1,))
        exports = self.root / 'Data/Exports/PowerBI'
        self.assertEqual({p.stem for p in exports.glob('*.csv')}, set(VIEWS) | {'prescribing'})

    def test_changed_month_requires_review(self):
        refresh(self.root, True)
        self.source.write_text(self.source.read_text().replace(',165,', ',166,'))
        with self.assertRaisesRegex(ValueError, 'revision'):
            refresh(self.root, True)
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT SUM(ACTUAL_COST) FROM prescribing').fetchone(), (297,))

    def test_invalid_second_month_rolls_back_first(self):
        feb = self.source.with_name('EPD_SNOMED_209902.csv')
        feb.write_text(self.source.read_text().replace('2099-01', '2099-02').replace(',140,', ',141,'))
        with self.assertRaisesRegex(ValueError, 'quantity mismatch'):
            refresh(self.root, True)
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM prescribing').fetchone(), (0,))

    def test_pre_import_backup(self):
        refresh(self.root, True)
        feb = self.source.with_name('EPD_SNOMED_209902.csv')
        feb.write_text(self.source.read_text().replace('2099-01', '2099-02'))
        refresh(self.root, True)
        backup, = (self.db.parent / 'Backups').glob('*.db')
        with closing(sqlite3.connect(backup)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM prescribing').fetchone(), (3,))
