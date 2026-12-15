# PulsePilot Training: FitNotes acceptance map

The official [Workout Tracking](https://www.fitnotesapp.com/workout_tracking/) and [Progress Tracking](https://www.fitnotesapp.com/progress_tracking/) flows, plus the owner's six Android screenshots (December 15), define the behavior. A similar tool elsewhere is not a pass. Use PulsePilot's original visual identity and preserve its main navigation, signed-in/guest separation, and Settings-only import. Never change an existing user's workouts to prove a release.

## Requested six-screen sequence

1. Training opens on the selected workout date. Each exercise gets its own selectable set table, with initial, partial, or full completion in its header. Completion reflects saved sets and the uncompleted slots in a plan. Test 0/4, 1/4, 4/4, and uncheck back from 4/4. Reopen the same date and verify the progress math, order, and account.
2. Tap the table to reach Track on the same date and exercise. A set's row opens that set for editing. Its checkbox changes completion only. Check out of order; edit another slot without marking it complete. Check imported-only dated history separately: the raw backup is not a writable destination. No duplication, source note loss, or invented sets.
3. History stays under the same exercise's Track / History / Graph tabs. List dates newest first with aligned measurements and retain notes. From a dated block open the real workout; return to the same exercise and tab. Verify range-independent history and units.
4. The day header's overflow opens workout-wide actions, not chart settings. Settings, Copy Workout, Comment Workout, Time Workout, Share Workout, Body Tracker, Analysis. Test each destination, return path, and save; do not treat a temporary timer or generic Progress link as full parity.
5. Graph uses the existing exercise tabs. The labelled metric dropdown changes the plotted measurement. Cover the relevant metric set per exercise, including highest set volume vs summed workout volume, weight at selected reps, and running personal records. Test missing values, unequal date spacing, and measured zero. Do not treat an alternate bar chart as a pass.
6. The adjacent graph overflow changes chart points, trend, zero-based vertical axis, the custom date range, and sharing. Verify toggles are applied to the displayed series and range, point selection still works when point markers are off, image export captures the active configuration, and each result returns to Graph.

## Release order and remaining acceptance

- First milestone: individual day cards, set progress/edit behavior, linked exercise views, graph controls, workout menu.
- Before calling parity complete: verify import edits with a non-destructive, persistently keyed overlay; cardio/timed tracking and completion; set-level copy and comments through History; full Body Tracker and Analysis destinations; timer persistence; display/share parity; library and navigation edges; signed-in and guest flows on the supported devices.
- Keep known working date/calendar filtering, routine data, duplicate protection, guest boundaries, and Settings navigation. State only what was exercised on the current release.

## Live screen walk, December 15 (before the native set edit milestone)

| PulsePilot opening action | Live result and return | Exact FitNotes acceptance still open |
| --- | --- | --- |
| Training → populated date → exercise name | One card per imported exercise; Track opens with same exercise and date and exposes History and Graph | Native imported sets initially had no Edit action and disabled checkboxes. Apply an edit overlay, then compare Track, day card, and history on reload. Keep mixed-source cards and navigation consistent. |
| Track → History → dated block | Dated set rows and whole-workout link; ring and measured amount are represented separately | Per-set tap/long press and copy of selected sets; source date and return tab must survive. Do not copy existing completion. |
| Track → Graph → metric dropdown / adjacent menu | Eight strength options observed; separate points, trend, zero-axis, custom dates and share controls. | FitNotes shape and tap semantics by exercise type; timed/distance metrics, return/selection across mode switches, test actual share artifact and supported-platform fallback. |
| Training → Calendar / Copy Workout | Weekday date view with Month/List, exercise filter, category dots, and separate copy picker. | Route and selection/confirmation parity, copy from all applicable sources, annotations, blocked overwrite, restore original destination after cancel. |
| Training → Add Exercise → library / New Exercise | Signed-in has categories, Cardio, and a New Exercise form including Distance and Time. Guest has category/search but no equivalent new-exercise or Cardio controls in that picker. | Same picker/workout state for both modes where supported; exercise type determines Track fields. Verify subcategory, recent/favorites, and back without adding anything. |
| Training → workout overflow → Comment / Time / Share | Comment editor and workout timer actually opened; no private note entered or timer started. Share not executed on real data. | Exact menu order and subflows, persisted elapsed time, relaunch/cancel behavior, and opt-in share verification with artificial records only. |
| Training → workout overflow → Routines → Create routine | Routine form opens with its date, names, notes, and Save; exited without writing. | Full day/exercise/set editing paths, applying and switching routine days, return to same context in signed-in and guest. |
| Training → workout overflow → Body Tracker / Analysis | Body Tracker leads to general Progress; Analysis leads to Workout Calendar. Neither is corresponding FitNotes interaction. | Build dedicated destinations, not aliases. The FitNotes [Body Tracker](https://www.fitnotesapp.com/body_tracker/) has measurement configuration and actual Track/History/Graph; disabling must preserve its entries. |
