let
    Source = Fact_Prescribing,
    #"Removed Other Columns" = Table.SelectColumns(Source,{"BNF_PRESENTATION_CODE", "BNF_PRESENTATION_NAME"}),
    #"Removed Duplicates" = Table.Distinct(#"Removed Other Columns")
in
    #"Removed Duplicates"
