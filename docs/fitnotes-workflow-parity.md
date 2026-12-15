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

## Published distance-and-time Track release

The [FitNotes exercise types](https://www.fitnotesapp.com/exercises/#exercise-types) distinguish category from measurement type: the default cardio type is Distance and Time, and Time Only is a separate type. Do not make the Cardio category itself a type: rep-based cardio entries must not turn into timed sets. Choose the Track fields by explicit type, retaining existing typed exercise choice on reload. The initial draft uses the first set from the latest earlier workout for the same exercise and type; within the workout each interval stays separately editable/checkable. Use explicit units and convert only known values. Keep backup distances marked unverified in imported data until their unit is verified; do not silently turn missing distance into a zero-distance record. History and Graph should use time and distance (and speed/pace only when both are known), not strength values.

Follow-on wiring for the first timed slice: signed-in and guest Training now route the selected supported timed exercise to the same Track controls, and dated cards, history and graph use the measurement journal. Both modes passed synthetic phone-width saves, independent edits and checkboxes, date-card reload, History/Graph navigation, and a read-only live Cardio picker smoke. This slice is not Time/Distance copy from previous workouts, a complete exercise-type/settings editor, full set-history actions, or the Body Tracker/Analysis release. Keep those open after deployment. In particular, confirm source selection from the dotted calendar and preserving measurements in the destination as a plan before calling Copy Workout complete.

## Training History details and actions

FitNotes [Training History](https://www.fitnotesapp.com/progress_tracking/#training-history) gives different controls when a user taps a workout date or a single set. Date details show exercise totals, View Workout and sets to edit or select for copying; set details show relevant measurements and single Edit Set / Copy Set actions. On a write the original dated record is targeted by stable identity, not by a list position. Copies use only measured, type-compatible rows and start unchecked in the current workout. Read-only archive data remain read-only, and missing or unverified distance is never treated as a measurement. Keep multi-set batch editing, whole-calendar workout copy, and other deeper history edge cases separate from this release.

## Whole-workout copy recheck

Use the official [copy workflow](https://www.fitnotesapp.com/home_screen/#copy-a-workout) as the reference. The selected Training date remains the destination. Open the copy calendar, with category dots on completed workout dates; selecting a different workout opens the set picker directly. Exercise checkboxes select or clear that exercise’s sets, individual checkboxes allow exceptions, and Edit changes values in the copy without altering the source. Cancel returns to the picker without writes. Copy writes selected strength, duration and distance sets together to the destination, unchecked; unsupported source rows are called out rather than inventing values. Do not mark Move Workout, merging into a conflicting exercise or routine, or pixel and native Android parity as verified from this release.

## Dedicated Body Tracker

Training’s Body Tracker now opens a distinct Track / History / Graph view and returns to the selected Training day. Dated body observations, comments, filters, goal lines, measurement configuration and existing weigh-ins are kept separate from editing the current profile weight. Disabling a measurement preserves its entries and clears the disabled History filter; another enabled measurement remains visible. The guest and signed-in stores are separate. Synthetic mobile browser tests cover dated saves, history, graph, disable/re-enable, return to the dated workout and cross-account isolation. Native reordering, the complete graph options and the Analysis destination are not verified by this milestone.

## Dedicated Analysis

Training’s Analysis now opens its own Breakdown and Yearly views, rather than Workout Calendar. In Yearly, choose workout days, sets or volume and narrow by category and exercise. Plan rows never inflate totals; mixed strength units are explicitly converted with the standard pound-to-kilogram factor. In Breakdown, select week/month/year and open an exercise’s History; Back restores the selected analysis controls and the original dated Training view. Guest and signed-in paths were exercised at phone width with fictional data. Recorded workout-duration graphs and the full native Analysis presentation still need their own verification.

## Persistent workout timing

The dated Time Workout action persists a running timer and a saved stop time across date changes or reload, independently from the rest timer. Manual times require an explicit next-day choice for crossing midnight and are validated before saving. The saved duration appears in Training and Calendar workout details; it does not estimate elapsed time from imported cardio sets. Guest and signed-in states are separate. Phone-width tests cover reload, date navigation, manual midnight, calendar readback, and isolation. Auto-start, auto-stop, OS timer notifications, and Analysis duration charts remain separate.

## Selective workout sharing

The dated Share Workout command opens a picker first. Choose exercises or individual completed sets, optionally include volume and set totals, and then explicitly Share or Cancel. Unselected rows, account information, and the workout comment are not exported. Synthetic browser checks verified one selected exercise in the actual text download, totals, canceled flow, and separate guest entry. Production smoke checks use Cancel only; the platform share sheet itself varies by device.
