let
    Source = Csv.Document(File.Contents(PrescribingPath),[Delimiter=",", Columns=25, Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    #"Promoted Headers" = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    #"Changed Type" = Table.TransformColumnTypes(#"Promoted Headers",{{"YEAR_MONTH", type text}, {"REGIONAL_OFFICE_NAME", type text}, {"REGIONAL_OFFICE_CODE", type text}, {"ICB_NAME", type text}, {"ICB_CODE", type text}, {"PRACTICE_NAME", type text}, {"PRACTICE_CODE", type text}, {"POSTCODE", type text}, {"BNF_CHEMICAL_SUBSTANCE", type text}, {"BNF_PRESENTATION_CODE", type text}, {"BNF_PRESENTATION_NAME", type text}, {"QUANTITY", Int64.Type}, {"ITEMS", Int64.Type}, {"TOTAL_QUANTITY", Int64.Type}, {"NIC", type number}, {"ACTUAL_COST", type number}, {"IS_UNIDENTIFIED", Int64.Type}, {"MISSING_ICB", Int64.Type}, {"MISSING_POSTCODE", Int64.Type}, {"NIC_PER_ITEM", type number}, {"ACTUAL_COST_PER_ITEM", type number}, {"NIC_PER_TABLET", type number}, {"ACTUAL_COST_PER_TABLET", type number}, {"COST_ADJUSTMENT", type number}, {"COST_ADJUSTMENT_PCT", type number}}, "en-GB")
in
    #"Changed Type"
