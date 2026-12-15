# Free nutrition workflows

Product direction: ship useful nutrition and reporting capabilities for all PulsePilot users. No subscription features, upgrade prompts, ads, paid API dependency, or access to another product’s paywalled data. Account sign-in can still protect account-owned data. Guest data stays separate. Never infer unlogged intake or health measurements.

Design reference: [MyFitnessPal screen and Premium flow map](https://docs.google.com/document/d/1DX4WpxeUpPLoyyiOI16rOihaUB_jPnhWkLENjy1HVw0).

| Order | Capability | Release check |
| --- | --- | --- |
| 1 | Food contributors, honest daily and 7-day totals, calories and all three macros | Same data drives chart and ranking; selected dates work; missing and zero differ; one guest and two isolated signed-in accounts. |
| 2 | Dated diary, meal slots, serving previews, copy to another date, meals and recipes | Meal and date survive selection, portions match the label, copied meals go to the chosen date without duplication, old entries stay unchanged. Add date and meal support in the owner/guest ledger as needed; no blind migration. |
| 3 | Per-meal macro breakdown and optional calorie targets, different goals by day, exercise-calorie controls | Show actual vs user-set targets; respect period and explicit zeros; use only recorded exercise data and avoid double counting imports and device totals. Historical targets need their own provenance. |
| 4 | Weekly history and downloads, nutrition dashboard preferences, foods/meal contributors by longer periods | Export only the current guest/owner’s actual rows, no email or external provider required; make missing readings visibly different from zeros. |
| 5 | Useful advanced entry and planning: label-assisted food entry, multi-day logging, meal planning and shopping list; assess supported camera/barcode and voice entry separately | Explicit confirmation and clear fallback, no made-up labels, paid providers or required external account. Plan does not count as logged. Do not promise a camera/voice capability until it’s verified on target devices. |

Keep workout logging and calendars FitNotes-style, leave Coach in the center tab, and use brand-neutral Apps & Devices wording. On each release test phone-width dark/light contrast, no duplicate action rows, guest and two isolated accounts, plus the live Vercel entry points.


Dated diary release slice: signed-in Diary and guest Diary keep the date and meal visible through packaged-food lookup, serving review and save. Saving a guest entry with no meal does not guess a meal. Existing meals and recipes added on the signed-in Diary go to its selected date and meal; they are written as a batch. Different dates have separate lists and totals. Changing dates does not edit past records; older entries without a reliable date are not assigned one. Copying a meal from a different day remains separate.
