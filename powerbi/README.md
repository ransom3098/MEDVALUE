# Power BI model

The six report pages cover the executive overview, presentation mix, geographical comparisons, budget scenarios, data quality and validation. The public report is linked in the main README. These source files document the model logic and theme. The binary PBIX, its cached rows and the visual layouts stay outside this repository.

1. Run the pipeline with the May extract. In Power Query create two text parameters. Set `PrescribingPath` to the full path of `prescribing.csv` and `NationalPath` to the full path of `vw_national_summary.csv`.
2. Use the [queries](queries) in the Advanced Editor, starting with Fact_Prescribing. Name each query after its filename without the extension. The fact query uses UTF-8 to match the Python export.
3. Connect Dim_Date, Dim_ICB, Dim_Practice and Dim_Presentation to Fact_Prescribing using YEAR_MONTH, ICB_CODE, PRACTICE_CODE and BNF_PRESENTATION_CODE respectively. Check each dimension key is unique and use single-direction filtering from dimension to fact. Leave QA_National disconnected.
4. Create the four [scenario tables](scenario-tables.dax) individually. Rename each generated Value column to match its parameter table name. Leave these tables disconnected. Use Dim_Scenario[SortOrder] to sort the scenario labels.
5. The [DAX query](measures.dax) defines 55 measures for the query session. Save the measures into the model to use them in visuals. The [4K theme](MEDVALUE-V1-4K.json) supplies colours and type settings.
6. Select May 2025 and clear any ICB, practice or product filters. The National QA measure compares the record count, items, tablets, NIC and actual cost against the SQL export. It checks agreement between processing stages. Source completeness requires a separate check.

For a filter test, Greater Manchester has 44,938 items and Dorset has 12,419. Selecting both gives 57,357 items. Clearing the filters restores 884,007.
