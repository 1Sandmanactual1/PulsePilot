# PulsePilot history imports

Use Settings → Import health & fitness history. Training, Diary, and Progress show the resulting data, not import controls. Account imports are scoped to the signed-in identity in this browser, and guest imports remain on this browser in separate storage. No uploaded original files, device credentials, or new cloud permission changes.

## Supported in this release slice

- Strength CSV: standard dated completed-set exports or explicit column mapping for another CSV. Dates and weight units must be confirmed. Individual completed sets appear in Training on the source dates. Identical files are rejected; matching records from manual logging and supported backups are surfaced before saving, with possible duplicates skipped by default. Intentional repeated sets within a single export are preserved.
- Existing supported standalone workout database backup, FIT and TCX completed activity files, and Apple Health export XML/ZIP workout summaries: use existing readers.
- Meal totals CSV: explicit date format, standard meal names and calories/macros in kcal and grams. Original meal and date are preserved. No guesses at foods, recipes or missing nutrients. Existing meal slots are skipped. Chart totals include imported meals; individual-food rankings do not. A logged total must be removed before adding individual items to replace it.
- Weight CSV: Date and Weight, explicit source units and date format, original unit displayed in Progress. No changes to current profile weight or goals.

- MyFitnessPal and compatible CSV archives: choose the ZIP in Settings, then the CSV report archive option. Review meal totals, weigh-ins, and named exercise rows with an explicit duration separately. All dates and weight units require explicit selection, and each report has its own confirm button. Unrecognized files, extra measurements, notes, steps, and aggregate tracker values aren’t stored. Archive contents stay in the browser. Ranges and labels vary by export version; compatible columns are matched by structure, not filename.

## Next coverage to verify, not currently supported

- Compatible individual food rows, saved foods/recipes when available, more measurements, and standalone daily steps and calorie summaries.
- Apple Health weight and other metrics beyond currently supported workout summaries, Garmin/Google/Fitbit/Samsung Health archival formats, additional recognized JSON/CSV schemas and supported ZIP bundles. Verify with manufacturer documentation plus public or synthetic samples; don't infer format from the file extension. Unknown, encrypted, proprietary and unsupported fields should be explicitly skipped or rejected, not interpreted by guesswork.
- Signed-in cross-device sync requires an explicit owner-scoped storage design and migration plan. Do not call device-local imports remotely backed up; do not copy guest files into an account implicitly.

Keep uploads bounded, parse without execution, preview with source/date/unit/count/skips, write only on explicit confirm, and keep data separated by owner and mode. Preserve workout and food history, account settings, Coach, and the existing auth/billing behavior.
