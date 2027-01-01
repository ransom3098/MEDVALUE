let
    Source = Fact_Prescribing,
    #"Removed Other Columns" = Table.SelectColumns(Source,{"YEAR_MONTH"}),
    #"Removed Duplicates" = Table.Distinct(#"Removed Other Columns"),
    #"Added Custom" = Table.AddColumn(#"Removed Duplicates", "Month_Start", each Date.FromText([YEAR_MONTH] & "-01")),
    #"Changed Type" = Table.TransformColumnTypes(#"Added Custom",{{"Month_Start", type date}}),
    #"Added Custom1" = Table.AddColumn(#"Changed Type", "Year", each Date.Year([Month_Start])),
    #"Changed Type1" = Table.TransformColumnTypes(#"Added Custom1",{{"Year", Int64.Type}}),
    #"Added Custom2" = Table.AddColumn(#"Changed Type1", "Month_Number", each Date.Month([Month_Start])),
    #"Changed Type2" = Table.TransformColumnTypes(#"Added Custom2",{{"Month_Number", Int64.Type}}),
    #"Added Custom3" = Table.AddColumn(#"Changed Type2", "Month_Name", each Date.MonthName([Month_Start], "en-GB")),
    #"Changed Type3" = Table.TransformColumnTypes(#"Added Custom3",{{"Month_Name", type text}}),
    #"Added Custom4" = Table.AddColumn(#"Changed Type3", "Quarter", each "Q" & Text.From(Date.QuarterOfYear([Month_Start]))),
    #"Changed Type4" = Table.TransformColumnTypes(#"Added Custom4",{{"Quarter", type text}}),
    #"Added Custom5" = Table.AddColumn(#"Changed Type4", "Month_Label", each Date.ToText([Month_Start], "MMM yyyy", "en-GB")),
    #"Changed Type5" = Table.TransformColumnTypes(#"Added Custom5",{{"Month_Label", type text}})
in
    #"Changed Type5"
