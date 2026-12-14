# Import a completed TCX activity
In Garmin Connect on the web, open an already recorded activity and choose **Export to TCX** in its activity actions. See [Garmin's timed activity export instructions](https://support.garmin.com/en-GB/?faq=W1TvTPW8JZ6LfJSfK512Q8&identifier=1555457&tab=topics).

In PulsePilot without signing in, open **Training → Settings → Import workout history → Completed activity (.tcx)**. Pick a file up to 4 MB, review the dates and reported summaries, then choose **Import completed activities**. See **Completed TCX activity history** in Training. A date/time is shown with the source offset; UTC is shown for source Z. Lap durations are added as reported and don't imply elapsed time or moving time. Unavailable distance is not estimated.

This guest import supports recorded Activity summaries in the Garmin TCX v2 namespace. It doesn't validate the full XSD, restore workouts or courses, infer missing timezones, import FIT/GPX, sync devices, or merge with native/CSV/manual totals. GPS, HR, XML and trackpoints are neither retained nor uploaded. Same sport plus instant is the duplicate identity; if summaries conflict, nothing in that file is changed.
