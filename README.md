# MEDVALUE · Medicines Value Intelligence Platform

**England · May 2025 · Dapagliflozin**

[Explore the report with MUVE](https://medvalue-muve.ransom301998.workers.dev/) · [Open Power BI](https://app.powerbi.com/view?r=eyJrIjoiMzJlNWMyN2UtY2MxYS00MWZjLWJjZDctNzdkMGZhZGRmNTMwIiwidCI6IjE4NWMyNDk3LTIwZDEtNGNhMS05YzFmLWVlNjFkMWQ1NTU5OCJ9) · [View the aggregate data](data/may-2025) · [Product roadmap](https://github.com/users/ransom3098/projects/2/views/2)

Why does a prescription item cost more in one area than another? MEDVALUE uses NHS prescribing records to separate prescription volume, tablets per item and cost per tablet. It also lets readers test a budget scenario and trace the results back to SQL.

## What the data shows

| May 2025 | England |
|---|---:|
| Prescription items | 884,007 |
| Tablets | 25,729,068 |
| Net ingredient cost (NIC) | £33,622,881.40 |
| Actual cost | £31,855,877.04 |
| Actual cost per item | £36.04 |

**Surrey Heartlands averaged £49.16 NIC per item**, 29.25% above the £38.03 weighted average across 42 Integrated Care Boards (ICBs). The board averaged 37.62 tablets per item compared with 29.11 across the boards. Both figures for NIC per tablet round to £1.3068. The difference in tablets per item accounts for almost all of the cost difference.

![Comparison of tablets per item and net ingredient cost in Surrey Heartlands and across the 42 boards](docs/icb-comparison.svg)

**A budget scenario.** Holding May’s monthly expenditure constant for 12 months gives a £382.27m baseline. Increasing item volume by 5% while reducing cost per item by 10% gives £361.25m. The £21.02m decrease is illustrative. The calculation uses 1.05 × 0.90 = 0.945 and assumes the changes apply throughout the period.

## Explore the project

| Component | What to inspect |
|---|---|
| [Python pipeline](src/pipeline.py) | Validates inputs, detects repeat loads, stores records in SQLite and exports Power BI files. |
| [SQL schema and views](sql/schema.sql) | Reconciles national, presentation and ICB totals and builds quality and budget summaries. |
| [Power BI](powerbi) | Six Power Query scripts, 55 DAX measures, scenario tables and the 4K report theme. |
| [MUVE](muve) | A local calculator with optional model-assisted questions and web search through a Cloudflare Worker. |
| [Automated checks](tests) | Covers data quality, repeat imports, rollback and backups. |

## Run locally

From the repository root, use Python 3.12 or later with pandas for the pipeline. The synthetic demo has three fictional records and runs in memory.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python src/pipeline.py --demo
python -m unittest discover -s tests
```

For the report interface, use Node.js 24. No API key is needed for on-device calculations. Power BI requires internet access.

```sh
cd muve
node --test agent.test.js calculator.test.js
node server.js
```

Open the address printed in the terminal. Ask MUVE “Why is Surrey Heartlands above the benchmark?” Its local snapshot is fixed to May 2025. Include the board in the question because MUVE cannot see selections inside the Power BI report.

## Reproduce the May release

1. Filter the [NHSBSA English Prescribing Dataset with SNOMED Code](https://opendata.nhsbsa.net/dataset/english-prescribing-dataset-epd-with-snomed-code/resource/ede6bcf2-5d71-437f-a3fb-fc9817d7455c) to May 2025 and chemical code `0601023AG`. Preserve leading zeros, the original column names and the `YYYY-MM` month format. See the [example header](data/demo/EPD_SNOMED_209901.csv).
2. Save the complete filtered extract as `work/raw/EPD_SNOMED_202505.csv`. From the repository root run `python src/pipeline.py` to preview. Check the totals above before saving.
3. Run `python src/pipeline.py --apply` to create `work/Database/medvalue.db` and six CSV files in `work/Data/Exports/PowerBI/`. Run `python muve/snapshot.py` to compare SQL results with MUVE.
4. The Power BI queries use text parameters `PrescribingPath` and `NationalPath` for the full paths to `prescribing.csv` and `vw_national_summary.csv`. The repository includes model logic. Use the report link above to explore the published visuals.

## Checks and limits

The 32,561 source records include 883,990 items assigned to named ICBs and 17 unassigned items. They reconcile to all 884,007 items. The ICB benchmark divides total assigned NIC by total assigned items. National figures retain unassigned items.

An item can include multiple tablets. Item counts cannot identify individual patients, treatment indications or clinical outcomes. A single month cannot establish trends or demonstrate realised savings.

## Attribution

Independent analysis by Ransom Robins Fernando. Contains public sector information from the NHS Business Services Authority, licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The project is independent of the NHS. The data licence applies to the source information.
