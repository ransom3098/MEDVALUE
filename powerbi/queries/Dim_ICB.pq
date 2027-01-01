let
    Source = Fact_Prescribing,
    #"Removed Other Columns" = Table.SelectColumns(Source,{"ICB_CODE", "ICB_NAME"}),
    #"Removed Duplicates" = Table.Distinct(#"Removed Other Columns"),
    #"Added Custom" = Table.AddColumn(#"Removed Duplicates", "ICB Short Name", each let
    raw = Text.Trim([ICB_NAME]),

    name = Text.Replace(
        Text.Replace(raw, "NHS ", ""),
        " INTEGRATED CARE BOARD", ""
    )

in
    if [ICB_CODE] = "QU9"
    then "Bucks, Oxfordshire and Berks West"
    else Text.Proper(name, "en-GB")),
    #"Changed Type" = Table.TransformColumnTypes(#"Added Custom",{{"ICB Short Name", type text}})
in
    #"Changed Type"
