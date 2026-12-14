# Map another strength CSV
Use **Training → Settings → Import workout history → Map another strength CSV**. Choose a completed-set CSV up to 3 MB, 25,000 rows and 60 named columns. This is a generic mapper, not a verified importer for a named vendor.

1. Select the source date, exercise, reps and recorded weight columns. Choose one explicit date format: YYYY-MM-DD, ISO date/time with UTC or offset, M/D/YYYY, or D/M/YYYY. For an ISO timestamp, the calendar day comes from the timestamp as written, not the browser's timezone.
2. Choose kg, lb, or a separate per-row kg/lb column. A weight must have been recorded; enter zero only if zero appears in the original data. Notes/category are optional. Map a completion status column when present, and confirm that entries are completed sets rather than a routine or plan.
3. Preview mapped rows, review overlapping sets, and import. This uses the same guest Training history as the FitNotes CSV picker, so exact equivalent exports don't add duplicates and overlapping sets are not silently deleted or overwritten.

Guest files are parsed locally and never uploaded. The mapper does not infer timezone, load, completion, or date order; it does not import cardio, plans, headers based on vendor identity, or synchronize devices/accounts. Use the separate TCX/native import for supported cardio-oriented sources.
