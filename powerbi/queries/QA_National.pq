let
    Source = Csv.Document(
        File.Contents(NationalPath),
        [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]
    ),

    Headers = Table.PromoteHeaders(
        Source,
        [PromoteAllScalars=true]
    ),

    Keep = Table.SelectColumns(
        Headers,
        {
            "YEAR_MONTH",
            "total_records",
            "total_items",
            "total_tablets",
            "total_nic",
            "total_actual_cost"
        }
    ),

    Typed = Table.TransformColumnTypes(
        Keep,
        {
            {"YEAR_MONTH", type text},
            {"total_records", Int64.Type},
            {"total_items", Int64.Type},
            {"total_tablets", Int64.Type},
            {"total_nic", type number},
            {"total_actual_cost", type number}
        },
        "en-GB"
    )
in
    Typed
