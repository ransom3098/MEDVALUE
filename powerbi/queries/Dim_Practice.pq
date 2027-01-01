let
    Source = Fact_Prescribing,
    #"Removed Other Columns" = Table.SelectColumns(Source,{"PRACTICE_CODE", "PRACTICE_NAME"}),
    #"Removed Duplicates" = Table.Distinct(#"Removed Other Columns")
in
    #"Removed Duplicates"
