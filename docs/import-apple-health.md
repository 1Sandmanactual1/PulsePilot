# Import Apple Health workout summaries
On iPhone open Health, tap your profile picture, tap **Export All Health Data**, and share the export to a location you control. [Apple's instructions](https://support.apple.com/en-by/guide/iphone/iph5ede58c3d/ios) describe the XML export. In PulsePilot without signing in, use **Training → Settings → Import workout history**, choose the supported original ZIP or extracted XML, review, then import. Training shows **Apple Health workout history** separately.

Only dated completed workout summaries are imported: activity type, reported duration and optional validated distance. Source offsets are kept and never inferred. General Health records, notes, routes, provider names, GPS, heart rate and the original export are not saved or uploaded. Distances are not inferred when missing. Include only normal Apple Health XML; external declarations and entities are rejected. Files with more than 25,000 workout rows or 200,000 XML elements are rejected. Exact overlaps with different duration or distance are flagged and no rows in that file are written. Does not sync Apple Health live or access HealthKit device permissions.

[Apple HealthKit HKWorkout field documentation](https://developer.apple.com/documentation/healthkit/hkworkout) describes start/end, type, recorded duration and distance, but is not an official stable export schema specification.


### Original Apple export ZIP
Use the same Settings file chooser. A ZIP is supported only with a single exact
`apple_health_export/export.xml` entry. Archive limit: 30 MB; XML limit: 12 MB;
directory limit: 300 entries and 1 MB. The reader validates central/local
headers and CRC of the selected entry, bounds expansion, and never opens a
sibling payload or extracts files. Unsupported layout/compression/browser:
unzip on your device and choose export.xml instead (still subject to the XML
limit). General-purpose ZIP imports are not supported.
