-- MEDVALUE | Dapagliflozin prescribing, SQLite 3.25+
CREATE TABLE IF NOT EXISTS "prescribing" (
"YEAR_MONTH" TEXT,
  "REGIONAL_OFFICE_NAME" TEXT,
  "REGIONAL_OFFICE_CODE" TEXT,
  "ICB_NAME" TEXT,
  "ICB_CODE" TEXT,
  "PRACTICE_NAME" TEXT,
  "PRACTICE_CODE" TEXT,
  "POSTCODE" TEXT,
  "BNF_CHEMICAL_SUBSTANCE" TEXT,
  "BNF_PRESENTATION_CODE" TEXT,
  "BNF_PRESENTATION_NAME" TEXT,
  "QUANTITY" INTEGER,
  "ITEMS" INTEGER,
  "TOTAL_QUANTITY" INTEGER,
  "NIC" REAL,
  "ACTUAL_COST" REAL,
  "IS_UNIDENTIFIED" INTEGER,
  "MISSING_ICB" INTEGER,
  "MISSING_POSTCODE" INTEGER,
  "NIC_PER_ITEM" REAL,
  "ACTUAL_COST_PER_ITEM" REAL,
  "NIC_PER_TABLET" REAL,
  "ACTUAL_COST_PER_TABLET" REAL,
  "COST_ADJUSTMENT" REAL,
  "COST_ADJUSTMENT_PCT" REAL
);

CREATE VIEW IF NOT EXISTS vw_icb_analysis AS

WITH totals AS (

    SELECT
        YEAR_MONTH,
        ICB_CODE,
        ICB_NAME,

        SUM(ITEMS) AS total_items,

        SUM(TOTAL_QUANTITY) AS total_tablets,

        SUM(NIC) AS total_nic,

        SUM(ACTUAL_COST) AS total_actual_cost

    FROM prescribing

    WHERE MISSING_ICB = 0

    GROUP BY
        YEAR_MONTH,
        ICB_CODE,
        ICB_NAME
),

metrics AS (

    SELECT
        *,

        total_nic /
        NULLIF(total_items, 0)
        AS nic_per_item,

        total_actual_cost /
        NULLIF(total_items, 0)
        AS actual_cost_per_item,

        1.0 * total_tablets /
        NULLIF(total_items, 0)
        AS tablets_per_item,

        total_nic /
        NULLIF(total_tablets, 0)
        AS nic_per_tablet,

        SUM(total_nic) OVER (
            PARTITION BY YEAR_MONTH
        )
        /
        NULLIF(
            SUM(total_items) OVER (
                PARTITION BY YEAR_MONTH
            ), 0
        ) AS benchmark

    FROM totals
)

SELECT
    *,

    RANK() OVER (
        PARTITION BY YEAR_MONTH
        ORDER BY total_items DESC
    ) AS volume_rank,

    RANK() OVER (
        PARTITION BY YEAR_MONTH
        ORDER BY total_actual_cost DESC
    ) AS expenditure_rank,

    nic_per_item - benchmark
        AS variance_gbp,

    (nic_per_item - benchmark)
        / NULLIF(benchmark, 0)
        AS variance_ratio

FROM metrics;

-- Scope: dapagliflozin only. If more medicines are added, group and join by
-- chemical code as well as month throughout the pipeline, including the ICB view.
-- IF NOT EXISTS leaves existing view definitions unchanged on repeat runs.
-- Keep unrounded values for downstream calculations. Format only for display.

BEGIN;

-- 1. Keep all rows in national reporting, including unassigned items.
-- Divide the combined cost by combined items for an item-weighted average.
-- NULLIF gives NULL for a zero denominator so an undefined rate is visible.
CREATE VIEW IF NOT EXISTS vw_national_summary AS
SELECT YEAR_MONTH,
       COUNT(*) AS total_records,
       SUM(ITEMS) AS total_items,
       SUM(TOTAL_QUANTITY) AS total_tablets,
       SUM(NIC) AS total_nic,
       SUM(ACTUAL_COST) AS total_actual_cost,
       SUM(NIC) / NULLIF(SUM(ITEMS), 0) AS nic_per_item,
       SUM(ACTUAL_COST) / NULLIF(SUM(ITEMS), 0) AS actual_cost_per_item
FROM prescribing
GROUP BY YEAR_MONTH;

-- 2. Sum by product first. Then join to the national row for the same month.
-- p means product and n means national. 1.0 prevents integer division.
-- Both share columns are fractions. Format them as percentages in Power BI.
CREATE VIEW IF NOT EXISTS vw_presentation_analysis AS
WITH products AS (
    SELECT YEAR_MONTH, BNF_PRESENTATION_CODE, BNF_PRESENTATION_NAME,
           COUNT(*) AS records,
           SUM(ITEMS) AS items,
           SUM(TOTAL_QUANTITY) AS tablets,
           SUM(NIC) AS nic,
           SUM(ACTUAL_COST) AS actual_cost
    FROM prescribing
    GROUP BY YEAR_MONTH, BNF_PRESENTATION_CODE, BNF_PRESENTATION_NAME
)
SELECT p.*,
       p.nic / NULLIF(p.items, 0) AS nic_per_item,
       1.0 * p.items / NULLIF(n.total_items, 0) AS item_share,
       p.nic / NULLIF(n.total_nic, 0) AS nic_share
FROM products p
JOIN vw_national_summary n ON p.YEAR_MONTH = n.YEAR_MONTH;

-- 3. The three flags contain 0 or 1. SUM counts the flagged records.
-- unassigned_items counts prescription items, not records.
-- A missing quantity also needs investigation, so it is counted as an exception.
CREATE VIEW IF NOT EXISTS vw_data_quality AS
SELECT YEAR_MONTH,
       COUNT(*) AS total_records,
       SUM(IS_UNIDENTIFIED) AS unidentified,
       SUM(MISSING_ICB) AS missing_icb,
       SUM(MISSING_POSTCODE) AS missing_postcode,
       SUM(CASE WHEN MISSING_ICB = 1 THEN ITEMS ELSE 0 END) AS unassigned_items,
       SUM(CASE WHEN QUANTITY * ITEMS = TOTAL_QUANTITY
                THEN 0 ELSE 1 END) AS quantity_exceptions
FROM prescribing
GROUP BY YEAR_MONTH;

-- 4. The 12-month figure assumes every month matches this baseline month.
-- Select exactly one baseline month in the simulator. Never add annualised
-- costs across months. Keep growth and cost assumptions editable in the UI.
CREATE VIEW IF NOT EXISTS vw_budget_baseline AS
SELECT YEAR_MONTH,
       total_items AS monthly_items,
       total_actual_cost AS monthly_cost,
       actual_cost_per_item,
       total_items * 12 AS annualised_items,
       total_actual_cost * 12 AS annualised_cost
FROM vw_national_summary;

COMMIT;
