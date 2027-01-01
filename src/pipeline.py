"""MEDVALUE V1 | Refresh the dapagliflozin database and Power BI exports.

In Jupyter, run this file with %run. Default: preview on an in-memory copy.
Add --apply to import new months and refresh six CSVs. Use --project PATH to
override the MEDVALUE folder. Requires pandas. The database is created on first use.

Input: one complete dapagliflozin extract per month, EPD_SNOMED_YYYYMM.csv,
using the same columns and YYYY-MM month format as the May 2025 extract.
Do not drop a full all-medicines EPD file into this folder. Completeness
of a new extract must be checked against independent source totals.
"""

from contextlib import closing
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import math
import re
import sqlite3

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "work"
RAW = Path("raw")
VIEWS = ["vw_national_summary", "vw_presentation_analysis", "vw_icb_analysis",
         "vw_data_quality", "vw_budget_baseline"]
TEXT = """YEAR_MONTH REGIONAL_OFFICE_NAME REGIONAL_OFFICE_CODE ICB_NAME ICB_CODE
PRACTICE_NAME PRACTICE_CODE POSTCODE BNF_CHEMICAL_SUBSTANCE
BNF_PRESENTATION_CODE BNF_PRESENTATION_NAME""".split()
COUNTS = ["QUANTITY", "ITEMS", "TOTAL_QUANTITY"]
COSTS = ["NIC", "ACTUAL_COST"]
EXTRA = ["BNF_CHEMICAL_SUBSTANCE_CODE", "UNIDENTIFIED"]


def require(condition, message):
    if not condition:
        raise ValueError(message)


# 1. Detect monthly files and reproduce the 25 columns in the fact table.
def transform(path):
    match = re.fullmatch(r"EPD_SNOMED_([0-9]{4})(0[1-9]|1[0-2])\.csv", path.name)
    require(match, f"Expected EPD_SNOMED_YYYYMM.csv, found {path.name}")
    month = "-".join(match.groups())
    raw = pd.read_csv(path, dtype=str, keep_default_na=False,
                      usecols=TEXT + COUNTS + COSTS + EXTRA)
    require(len(raw) and raw.YEAR_MONTH.eq(month).all(), f"{path.name}: wrong month or empty file")
    require(raw.BNF_CHEMICAL_SUBSTANCE_CODE.eq("0601023AG").all()
            and raw.BNF_CHEMICAL_SUBSTANCE.eq("Dapagliflozin").all(),
            f"{month}: expected dapagliflozin only")
    require(raw.UNIDENTIFIED.isin(["N", "Y"]).all(), f"{month}: unexpected flag")
    require(not raw.duplicated().any(), f"{month}: duplicate analytical records")
    df = raw[TEXT].replace("", None).copy()
    for field in COUNTS + COSTS:
        values = pd.to_numeric(raw[field], errors="raise")
        require(values.map(math.isfinite).all() and (values > 0).all(),
                f"{month}: review missing, zero or negative {field}")
        if field in COUNTS:
            require((values % 1 == 0).all(), f"{month}: fractional {field}")
        df[field] = values.astype("int64" if field in COUNTS else "float64")
    require((df.QUANTITY * df.ITEMS == df.TOTAL_QUANTITY).all(),
            f"{month}: quantity mismatch")
    df["IS_UNIDENTIFIED"] = raw.UNIDENTIFIED.eq("Y").astype(int)
    for key in ["ICB", "POSTCODE"]:
        col = "ICB_CODE" if key == "ICB" else key
        df["MISSING_" + key] = raw[col].str.strip().isin(["", "-"]).astype(int)
    for label, denominator in [("ITEM", "ITEMS"), ("TABLET", "TOTAL_QUANTITY")]:
        for cost in COSTS:
            df[cost + "_PER_" + label] = df[cost] / df[denominator]
    df["COST_ADJUSTMENT"] = df.NIC - df.ACTUAL_COST
    df["COST_ADJUSTMENT_PCT"] = df.COST_ADJUSTMENT / df.NIC * 100
    return month, df


# 2. Compare all fields for an existing month. Never silently overwrite a revision.
def import_month(db, path):
    month, df = transform(path)
    old = pd.read_sql_query("SELECT * FROM prescribing WHERE YEAR_MONTH = ?",
                            db, params=(month,))
    if not old.empty:
        def normalise(frame):
            # SQLite NULL and pandas missing strings should compare equally.
            frame = frame.copy()
            frame[TEXT] = frame[TEXT].astype("string").fillna("")
            return frame.sort_values(list(df.columns)).reset_index(drop=True)
        try:
            pd.testing.assert_frame_equal(normalise(df), normalise(old[df.columns]),
                                          check_dtype=False, check_exact=False,
                                          rtol=0, atol=1e-8)
        except AssertionError:
            raise ValueError(f"{month}: source differs from saved rows. Review the revision.") from None
        print(f"{month} | SKIP | {len(df):,} rows already match")
        return False

    # Explicit INSERT keeps the month inside our transaction until all checks pass.
    fields = ", ".join(df.columns)
    marks = ", ".join(["?"] * len(df.columns))
    db.executemany(f"INSERT INTO prescribing ({fields}) VALUES ({marks})",
                   df.itertuples(index=False, name=None))
    print(f"{month} | STAGED | {len(df):,} new rows")
    return True


# 3. Compare national, product and board totals for every month separately.
def validate(db):
    data = {v: pd.read_sql_query(f"SELECT * FROM {v}", db) for v in VIEWS}
    national, products, boards, quality, budget = [data[v] for v in VIEWS]
    require(not national.empty, "No prescribing data")
    for n in national.itertuples():
        month = n.YEAR_MONTH
        p, i, q, b = [t[t.YEAR_MONTH == month] for t in (products, boards, quality, budget)]
        require(len(q) == len(b) == 1 and len(i) > 0 and len(p) > 0, f"{month}: incomplete views")
        missing = db.execute(
            "SELECT SUM(ITEMS), SUM(TOTAL_QUANTITY), SUM(NIC), SUM(ACTUAL_COST) "
            "FROM prescribing WHERE YEAR_MONTH=? AND MISSING_ICB=1", (month,)
        ).fetchone()
        require(q.quantity_exceptions.iloc[0] == 0 and p.records.sum() == n.total_records,
                f"{month}: check quantities or record count")
        require(i.total_items.sum() + q.unassigned_items.iloc[0] == n.total_items,
                f"{month}: nonzero item gap")
        for field, unassigned in zip(["items", "tablets", "nic", "actual_cost"], missing):
            expected = getattr(n, "total_" + field)
            for observed in [p[field].sum(), i["total_" + field].sum() + (unassigned or 0)]:
                require(math.isclose(expected, observed, rel_tol=0, abs_tol=0.0001),
                        f"{month}: {field} does not reconcile")
        require(math.isclose(b.annualised_cost.iloc[0], n.total_actual_cost * 12,
                             rel_tol=0, abs_tol=0.001), f"{month}: budget baseline mismatch")
        print(f"{month} | PASS | {n.total_items:,} items | {len(i)} ICBs | "
              f"{len(p)} presentations | £{n.total_actual_cost:,.2f} actual cost")
    return data


# 4. Generate all six CSVs before publishing. Stable filenames allow repeat refreshes.
def refresh(root, apply=False):
    root = Path(root).expanduser().resolve()
    source = root / "Database/medvalue.db"
    paths = sorted((root / RAW).glob("EPD_SNOMED_*.csv"))
    existed = source.is_file()
    require(paths, f"No monthly CSVs in {root / RAW}")
    print("APPLY" if apply else "PREVIEW | no saved changes")
    uri = source.as_uri()
    if apply:
        source.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(source if apply else ":memory:")) as db:
        if not apply and existed:
            with closing(sqlite3.connect(uri + "?mode=ro", uri=True)) as src:
                src.backup(db)
        db.executescript((ROOT / "sql/schema.sql").read_text(encoding="utf-8"))
        db.execute("BEGIN IMMEDIATE")
        changed = False
        for path in paths:
            if import_month(db, path):
                changed = True
        reports = validate(db)
        if not apply:
            print("Preview complete. No changes saved.")
            return

        out = root / "Data/Exports/PowerBI"
        out.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=out) as tmp:
            stage = Path(tmp)
            for name, report in reports.items():
                report.sort_values("YEAR_MONTH").to_csv(stage / (name + ".csv"), index=False)
            # A single detailed fact file keeps all national rows for dashboard filters.
            for j, chunk in enumerate(pd.read_sql_query("SELECT * FROM prescribing", db,
                                                         chunksize=50000)):
                chunk.to_csv(stage / "prescribing.csv", mode="w" if j == 0 else "a",
                             header=(j == 0), index=False)
            if changed and existed:
                # A second connection sees the committed version before this transaction.
                backups = source.parent / "Backups"
                backups.mkdir(exist_ok=True)
                backup = backups / datetime.now().strftime("before_%Y%m%d_%H%M%S_%f.db")
                with closing(sqlite3.connect(uri + "?mode=ro", uri=True)) as original:
                    with closing(sqlite3.connect(backup)) as dest:
                        original.backup(dest)
                print("Pre-import backup:", backup)
            db.commit()
            for file in sorted(stage.glob("*.csv")):
                file.replace(out / file.name)
    print("Exported 6 CSV files to", out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, default=PROJECT)
    parser.add_argument("--apply", action="store_true",
                        help="Import new months and replace the six generated CSVs")
    parser.add_argument("--demo", action="store_true", help="Preview a small synthetic extract")
    args = parser.parse_args()
    if args.demo:
        if args.apply:
            parser.error("--demo runs in memory only")
        with TemporaryDirectory() as folder:
            from shutil import copytree
            copytree(ROOT / "data/demo", Path(folder) / RAW)
            print("SYNTHETIC DEMO | fictional data")
            refresh(folder)
    else:
        refresh(args.project, args.apply)
