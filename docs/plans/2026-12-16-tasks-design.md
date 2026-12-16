# Tasks

Approved by the user on 2026-12-16.

Tasks use independent categories, schedules and occurrence progress. Reuse the compact habit form, cards and notes/statistics detail where applicable; omit icon selection, main-goal and passive day-counter controls. Settings contains two collapsible category managers.

The Tasks list has independent persistent category/time grouping and collapse preferences. Time groups are Morning, Daytime, Evening; Done Today is last and collapsed initially. Completion stays in place for three seconds, unless Keep in list is enabled.

Date defaults to today in the app timezone. One-time tasks have a date; repeating tasks additionally choose daily, weekly, monthly or custom weekdays. Weekly/monthly anchor to the chosen date. Monthly dates clamp to the last day of shorter months. Unfinished tasks remain overdue; recurrence never produces a backlog of duplicate cards. Completing late advances the next occurrence past the completion date. Preserve historical occurrence progress and the original task order.

Implementation sequence:
1. Add task types, date scheduling/progress utilities and boundary tests.
2. Add independent persistence and compatible backup payloads.
3. Share form fields, add schedule controls and separate category managers.
4. Wire navigation, task list, occurrence actions, timers and details.
5. Check types/build, run recurrence tests and inspect mobile UI.

## Requested refinement: exact local time and compact filters

User requested optional 24-hour exact times and start/end ranges beside the date, shown beneath task names. Preserve day-period assignments. Store wall-clock HH:mm without timezone conversions; sort time groups by start time with untimed tasks last and stable ties. End before start denotes the following day. Keep date recurrence behavior. Compact both task and habit category filters; icon-only grouping control retains accessible labels. Verify clock validation, labels, stable sorting, unchanged recurrence, types and build.

## Requested refinement: period views and carry

Add a persistent header period selector: Yesterday, Today, Tomorrow, This week, This month. Compute calendar boundaries from timezone-aware today and the week-start setting. Show one representative task card per period, preserving current-day completion before projecting future repeats. Carry incomplete one-time tasks indefinitely without rewriting their original due date or losing partial progress. Show Yesterday as read-only historical data and label completed groups by period. Bind actions to the displayed occurrence; early completion must not replay the same future repeat. Replace unfiltered Scheduled with period filtering. Validate date/year/leap boundaries, custom/monthly repeats, carry, completed history, early completion, no duplicate cards and interactive period selection.

## Requested refinement: All and topmost periods

Add All as an unbounded period with one representative per stored task, including far-future and completed one-time tasks. Keep category filters and occurrence actions. Move the period panel to the very top by removing the Tasks heading and summary counts. Persist All through existing task-list preferences; verify unbounded selection, past completion access and compact panel order.

## Requested refinement: shared icon collections

Enable icon selection in task creation/editing using the same interaction as habit settings. Extract a shared collapsible picker and provide Outline / 3D collection switches. Bundle 30 static Microsoft Fluent Emoji 3D assets and their MIT attribution locally. Use stable 3d-prefixed IDs and the shared icon resolver for all previews, lists and detail headers. Preserve chosen task icons on save; retain legacy outline IDs and task default. Verify both forms, reopen/edit state, asset validity, unique IDs, save behavior, types and build.

## Requested refinement: Flags

Add a third Flags collection with 30 country/region flags including all 13 requested flags. Bundle MIT-licensed flag-icons 4:3 SVGs and attribution locally. Stable flag-prefixed IDs resolve through the shared icon renderer; flags use transparent containers like 3D icons. Reopen the selected flag’s collection automatically. Verify requested coverage, unique IDs, local assets, task/habit save and reopen, build and existing tests.

## Requested refinement: 30 more 3D icons and themed browsing

Expand the local Fluent Emoji collection from 30 to 60 with the requested activities, creativity, tech/transport, food and craft subjects. Categorize old and new 3D icons and add theme filters plus labeled sections within the existing picker. Preserve IDs, transparent containers, local loading, task/habit save behavior and flags/outline collections. Reopen on the selected icon’s theme. Verify asset dimensions/alpha type, unique IDs, category coverage, selection/save/reopen, types/build and existing task tests.
