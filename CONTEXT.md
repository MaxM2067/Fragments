# Project Context: Fragments (V3)

## Overview
**Fragments** is a mobile-first habit tracker. The main list uses a compact, calm workspace: pale neutral background, white cards with thin borders, small category icons and semantic accent colors. The same neutral surface system is used in details, forms, settings, statistics and Tasks.

## Tech Stack
- **Framework:** React 19 (Vite)
- **Language:** TypeScript
- **Styling:**
  - TailwindCSS (local PostCSS build).
  - `theme.css`: Central hub for CSS variables (colors, shadows, border-radius, stroke thickness).
  - Framer Motion (functional card swipe and category drag reordering only).
- **Icons:** Lucide React (Customized sizing/stroke for better visibility).
- **Persistence:** IndexedDB (`fragments-db`, `kv` store), with legacy LocalStorage migration and fallback (`habitly_habits`, `habitly_categories`, `habitly_logs`, `habitly_timezone`, `habitly_detail_tab`, `habitly_show_full_month`, `habitly_notes_*`).
- **Charts:** Recharts (Customized for high-contrast, bold visuals).

## Design Philosophy: "Compact Fragments"
- **Background:** All screens use `--color-workspace`. Shared panels, headers and segmented controls are defined in `theme.css`.
- **Core Principle: Speed & Lightweight UI.** Performance and responsiveness are the top priorities. The app must feel "snappy" even on mid-range mobile devices.
- **Animations:** No layout/shared-layout animations, particle celebrations, animated group heights or route transitions in the main interaction path. Keep only the short horizontal swipe transform and pressed feedback. Respect reduced motion preferences.
- **Graphics:** Use static assets for decorative elements (like crystals). Avoid infinite loops of filters (`drop-shadow`) or heavy `backdrop-blur` (limit to `md` or `sm` intensity) in the main interaction path.
- **Color Language:**
  - **Orange (`--color-accent` / Amber):** Used for "Doing" progress — circular rings, step counters, timers, and the default "Play" button.
  - **Blue (`--color-fragment`):** Used for "Rewards" — fragment gems, celebration particles, and statistics.
  - **Green (`--color-success` / Emerald):** Used for "Completion" — filled check buttons and success indicators.
  - **Gold (`--color-gold` / Amber Gradient):** Used for **"Daily Minimum"** — mandatory habits. Represented by a thin amber card edge and small gem marker. The compact header shows completed/total and marks the gem when the minimum is met.
- **Structure:** Main cards use 12px corners, thin borders and no shadows or blur; standard card minimum height is 58px, icon 32px, ring 38px, action targets 44px. Long names can increase card height. Filters use a muted green selection. Header details are collapsed by default for new preferences.

## Core Concepts
- **Fragments (Frags):** The reward unit. Logic distinguishes between completing a habit and earning fragments.
- **Multi-Step Logic:** For habits with sub-steps (e.g., 25 pushups), fragments are awarded only upon completing a full "cycle" (defined by `goal` / `stepValue`).
- **Main Habits:** Users can pin up to 2 habits. They are highlighted with an amber Star badge and stay at the top of the list.
- **Daily Minimum:** Mandatory habits marked with an amber edge and small gem. Completion contributes to the compact Daily Min count in `HeaderDashboard`.
- **Day Counter Habits:** A special passive habit type (`habitType: 'day_counter'`) that tracks consecutive days since a start date. Instead of daily check-ins, it runs automatically.
  - **Visuals:** Displays a prominent circular badge with the number of days elapsed instead of a check button. The badge turns green when the `dayCounterGoalDays` is reached.
  - **Fragment Rewards:** Fragments are accrued automatically based on a configured frequency (`dayCounterFragEveryDays`) and value (`dayCounterFragValue`). `App.tsx` handles this calculation and distribution upon app load/day rollover.
  - **Reset Mechanism:** Can be manually reset via the Habit Detail screen, which updates `dayCounterStartedAt` while preserving the historical fragment logs.
- **Micro-Progress:** Every habit icon is wrapped in a SVG circular ring that fills in real-time (for timers) or by segments (for steps).
- **Habit Grouping:** Habits are grouped by Time of Day or Category. Groups are collapsible (spoilers) if they contain more than one habit.
- **Header Statistics:** A collapsible/expandable dashboard (`HeaderDashboard`) providing Today, Yesterday, Week, and Month fragment counts. Today and Daily Minimum stay in a single compact row; the other metrics expand on click.
- **Done Today Group:** Completed habits move to a separate "Done Today" group at the bottom unless they are marked to stay in place.
- **Keep in List:** Users can toggle "Keep in list when done" for any habit. This keeps the habit in its original group/position even after completion, allowing for over-completion without moving the card.
- **Habit Detail Screen:** Clicking a habit card opens a dedicated detail view with two persistent tabs:
    - **Notes:** A rich-text editor for habit journals, auto-saved per-habit. **Habits with active notes are marked with a Pencil icon in the main list and detail header.**
    - **Stats:** Comprehensive activity tracking including a swipeable weekly bar chart and a full-month calendar grid.

### 3. Analytics & Reflections

The app heavily emphasizes subjective tracking alongside hard habits.

#### Notes & Journaling
Users can leave a note (`contentEditable` div) for any given day on any habit.
-   **Notes Template**: Users can define a rich-text template (supporting bold, italic, and lists) in the habit settings (e.g., specific reflection questions). This template automatically populates the note field for new days if a custom note hasn't been written yet.
-   The "Notes" tab acts like a specialized micro-journal filtered by that habit.
-   If a user has written notes for a habit, a small **Pencil** icon appears next to the habit's name on the card and detail page to indicate the presence of journal entries.
-   Currently, notes are per-habit, per-day (IndexedDB key: `habitly_notes_[habitId]`).

## Project Structure
- `theme.css`: **The source of truth for styling.** Defines colors, shadows, and default progress ring stroke thickness.
- `App.tsx`: Central state management, persistence, and routing. Handles cycle-based fragment logic.
- `types.ts`: Interface definitions for `Habit`, `Category`, `DailyLog`, and `DailyProgress`.
    -   `isMain`: boolean | Optional boolean marking a habit as a primary goal (max 2 per user).
    -   `dailyMinimum`: boolean | Optional boolean marking a habit as essential for a successful day.
    -   `keepInListWhenDone`: boolean | Optional boolean keeping the habit visible in the active list even after completion.
    -   `createdAt`: number | Timestamp of creation (unix epoch).
    -   `notesTemplate`: string | Optional HTML string representing a default template for daily notes, customizable per habit.
- `utils/`:
  - `dateUtils.ts`: Centralized logic for timezone-aware date formatting (`YYYY-MM-DD`) and current time calculations.
- `components/`:
  - `HabitDetail.tsx`: **The new primary interaction point.** Features a sticky header, persistent UI state (tab/view), and two functional tabs (Notes/Stats).
  - `HabitForm.tsx`: Features a **sticky compact header** with a persistent "Save/Create" button. Default goal format is set to **"Times"**.
  - `HabitCard.tsx`: Interactive and **clickable** (click anywhere to open **Habit Detail**). Uses compact action buttons and an amber marker for "Daily Min"; no particle bursts or decorative crystals.
  - `HabitGroup.tsx`: Manages the **collapsible/expandable state** of habit clusters. Shows a flat compact summary when collapsed.
  - `HabitList.tsx`: Handles the high-level grouping logic and renders `HabitGroup` components.
  - `HeaderDashboard.tsx`: A **click-to-expand compact header** that displays statistics and the "Daily Minimum" goal tracker. Keeps Today and the daily minimum visible when collapsed, with an accessible expanded state.
  - `Statistics.tsx`: Detailed blue-accented fragments dashboard and charts.
  - `BottomNav.tsx`: White, thin-bordered navigation bar with green active state and a compact add button.

## Key Logic
- **Full-Cycle Fragments:** If a habit has 25 steps to 1 fragment, 50 steps earned gives 2 fragments. Logic recalculates based on `Math.floor(steps / stepsCount)`.
- **Timer Persistence:** Timers are tracked globally in `App.tsx` and protected against tab inactivity or accidental refreshes.
- **Standardized Rounding:** Almost all containers use `rounded-block` which reads from the CSS variable `--radius-block` in `theme.css`.
- **Intelligent Grouping:** Groups with only **one** item automatically hide their collapse toggle and "stacked" visual to maintain a clean UI.
- **Descending Stacking:** Habit groups use a descending `z-index` so that shadows from previous cards always fall correctly over subsequent group headers.
- **Completion Delay & Animations:** When a habit is completed (and "Keep in list" is OFF), it remains strictly in its original position for **3 seconds** (no intra-group sorting jumps). After the delay, it moves directly into the "Done Today" group without layout animation. The delay gives time to undo.
- **UI State Persistence:** Sorting method (`sortBy`), active filter (`filterCategoryId`), and group expansion states (`collapsedGroups`) are persisted in IndexedDB.
    - The "Done Today" group is **collapsed by default** when it first appears.
    - Habit Detail's **active tab** (`habitly_detail_tab`) and **stat view** (`habitly_show_full_month`) are persisted globally.
    - **Category Order:** The order of categories is persisted and governs the sequence of filter buttons and habit groups (when sorted by category).
- **Enhanced Statistics:**
    - **Dashboard-Style Summary:** Features a flat white bordered panel with 6 metrics (This/Last Week, Month, Year).
    - **Goal Indicators:** Weekly charts include a dashed goal line and "Gem" icons inside bars that meet/exceed the target.
    - **Manual Completion Logic:** For "Minutes" habits completed without a timer, stats automatically count the goal value (or 1m) to ensure completion visibility.
- **Timezone-Awareness:** All date generation and rollover logic is tied to the `userTimezone` (persisted). The app uses `Intl.DateTimeFormat` via `dateUtils.ts` to ensure that "Today" is calculated relative to the user's selected location, not UTC.

## Guidelines for AI / Developers
1. **Styling Integrity:** **NEVER** use hardcoded hex codes for primary colors or shadows. Always check `theme.css` variables.
2. **Visual Hierarchy:** Dark text on neutral/white surfaces, muted slate secondary text and green active states. White text only on solid colored actions or category indicators.
3. **Animations:** Keep the main list free of decorative animations and layout measurements. Use motion only for the functional swipe; prefer direct updates elsewhere.
4. **Mobile Polish:** Every button must have state (`active:scale-95`). Use `safe-bottom` for the navigation area.
5. **Logic Guardrails:** When modifying completion counts, ensure you use the `Math.floor` cycle logic for multi-step fragments.
6. **Timezone Integrity:** **NEVER** use `new Date().toISOString()` or direct `Date` string conversion for day tracking. Always use `getTodayInTimezone(userTimezone)` from `dateUtils.ts` to prevent day-offset bugs for international users.
## Loading and performance
- Statistics and Habit Detail are lazy-loaded so Recharts is outside the initial list bundle.
- Load only the Inter font family.
- Timers retain timestamp-based persistence and the one-second display update. Full timer render/storage isolation is a separate optimization, not part of the compact redesign.

## Unified screens (2026-12-16)
- All screens use a calm neutral background, thin borders, no decorative shadows/blur and compact typography.
- Shared styles: `.surface-panel`, `.screen-header`, `.segmented-control` in `theme.css`. Controls maintain 44px touch targets and visible keyboard focus.
- Skip reveal: a single horizontal 100×44px button fits the 110px reveal area, with a small minus and “Skip today”. Hidden skip buttons are disabled and removed from keyboard focus.
- Habit Detail: compact responsive sticky header; Notes/Stats segmented controls with `aria-pressed`; instant tab switching; flat editors, chart/calendar panels and summary metrics. The formatting toolbar preserves its keyboard offset without motion animation.
- Habit Form and Settings use matching panels and controls. Preserve category drag reordering, note templates, backup import/export, timezone and week-start preferences.
- Tasks replaces Mood in navigation and `ViewState`. Tasks supports scheduled one-time and repeating tasks; see the Tasks section below. Mood UI, its summary metric and chart are removed. Historical `DailyLog.mood` values remain for backup compatibility.
- No decorative Framer Motion transitions in details, forms or settings. Recharts animations are disabled for the existing charts.

## Settings and habit controls
- Settings contains compact category management, timezone/week preferences and backup controls. It does not duplicate the habit list.
- Category rows are about 48px tall with 4px gaps; drag starts only from the grip handle, keeping name/color/delete controls independent.
- Delete Habit is at the bottom of the edit form (hidden during creation), with a named confirmation. Confirmed deletion stops any active timer and returns to Habits. Historical logs/notes retain existing deletion semantics.
- The edit header always shows “Skip today” / “Skipped today”, including narrow screens; header actions wrap if needed.
- Habit category filters never shrink: each has intrinsic content width, and overflow scrolls horizontally so labels and selection backgrounds stay aligned.

## Tasks (2026-12-16)
- Independent `Task` definitions, task categories and `TaskRecords` are stored in IndexedDB under `fragments_tasks`, `fragments_task_categories`, and `fragments_task_records`. Backup schema 1 includes optional task fields; older backups import with empty task data.
- Tasks shares `HabitForm` (task mode), `HabitCard` (without skip swipe) and the lazy-loaded notes/statistics detail. Task IDs have a `task-` prefix. Task progress and statistics remain separate from habit logs. Task notes use the existing notes store and are included in backups.
- Settings uses two independent, initially collapsed `CategoryManager` sections: Habit categories and Task categories. Category order drives task filters and category groups.
- The + button opens New Task while viewing Tasks or a task form/detail. New Task shares the icon picker with Habits and omits Main Goal and passive Day Counter; existing goal formats, notes template, daily minimum and Keep in list remain.
- Task date defaults to `today` in the configured app timezone. One-time tasks expose the date only; Repeating exposes daily, weekly, monthly or multiple custom weekdays (ordered by the week-start preference). Monthly dates clamp in short months and restore the original day next month.
- `utils/taskUtils.ts` performs calendar-only date arithmetic. An incomplete occurrence remains overdue with its progress. Completing it advances recurrence strictly beyond its completion date, avoiding duplicate backlog cards. Completed one-time tasks disappear after their completion day.
- The task list has independent persisted filters, time/category grouping and collapsed groups. Every section can collapse, including one-item sections. Done Today is last and initially collapsed, with a three-second move delay. Yesterday/Today/Tomorrow/This week/This month filter the list by period, including future occurrences; the old unfiltered Scheduled section is replaced by these period views.
- Task timers persist their timestamps inside occurrences and resume after reload; they stop on completion unless Keep in list is enabled and retain the two-hour cap. Backup import stops restored task timers.
- Validation: `npm run check`; `npm run test:tasks` (calendar boundaries, overdue recurrence, completion/undo and goal calculations).

## Task clock times and compact filters (2026-12-16)
- `TaskSchedule.startTime` and optional `endTime` store zero-padded 24-hour `HH:mm` strings as device-local wall times, independently of the app timezone. Existing untimed tasks remain valid. Time modes: No time, At time, Time range. Manual text inputs accept 24-hour `HH:mm` (e.g. `12:55`) for both single times and interval endpoints. Typing four digits automatically inserts the colon (`1255` → `12:55`) in all clock fields, with a numeric keyboard and caret preservation during edits. Required/pattern validation blocks incomplete or invalid values; local drafts let users clear and replace a time without hiding its controls. An end earlier than the start is shown as ending the next day.
- Task cards show the clock time/range below the name. In By Time mode each Morning/Daytime/Evening/Done Today group sorts by start time, untimed tasks last, stable ties. By Category preserves task order. Exact time never changes the selected time-of-day group or recurrence dates.
- Habits and Tasks use smaller category text/padding and 2px gaps while retaining 44px touch targets. The grouping toggle uses only Clock/LayoutGrid, with an accessible action label and tooltip.

## Task periods and automatic carry (2026-12-16)
- The topmost Tasks control is the period panel: All, Yesterday, Today (default for legacy preferences), Tomorrow, This week, This month. The Tasks title, completion counter and minimum summary row are removed to leave more room for cards. Selection is persisted inside task-list preferences and backed up. Weeks are calendar weeks respecting the configured week start; months are full calendar months. Boundaries derive from the app’s timezone-aware `today` string using calendar arithmetic.
- `getTaskPeriodRange` and `getTaskPeriodEntry` select one representative per task: current-day progress/completion when applicable, the next relevant pending occurrence, or a completion in the selected period. Repeated weekly/monthly occurrences never duplicate a task card within a period. A completion today remains visible as done even when further repetitions fall in the same week/month.
- Unfinished one-time tasks carry indefinitely into Today, Tomorrow and wider periods. Carry is a projection (`displayDate`); the original `dueDate` and partial progress remain intact, so period navigation never rewrites stored dates. The card subtitle displays the original due date. Completion stops carry; completion history remains in the appropriate past/week/month view.
- Yesterday is a read-only historical snapshot with notes/detail access. Later completions/progress do not appear retroactively; without per-edit snapshots, progress updated later is shown as empty for that historical day. The done group uses the selected period’s label.
- Actions receive the displayed occurrence’s original `dueDate`, rather than implicitly mutating today’s occurrence. Future tasks can be completed early; completion is recorded on actual today and consumes the selected due date before calculating the next repeat. Starting another occurrence’s timer pauses the previous timer for that task.
- Existing grouping, compact categories, local HH:mm times and completion delay remain. The old Scheduled section is removed so tasks outside the selected period do not leak into the list.

## Compact task schedule subtitle (2026-12-16)
- Task cards show a single 10px muted gray subtitle inside the card under the name: `Wed, Dec 16`, followed by ` · HH:mm` or the existing time range when set. Only tasks with a scheduled date show this subtitle; no Due prefix, extra due-date footer or Repeating label appears. Completed tasks have no completion caption, bottom Undo button or footer spacing; undo uses the existing minus control inside the card.
- Repeating tasks replace the occurrence date with a small static circular-arrow icon and the schedule: `Every day`, `Every Wed`, selected short weekdays such as `Sat Sun` (ordered by the week-start preference), or `Monthly · day 16` using the original monthly anchor. All seven custom weekdays display `Every day`. The time/time range stays alongside the schedule. One-time tasks keep the date subtitle.

## All tasks view (2026-12-16)
- All removes date bounds (`getTaskPeriodRange` returns `null`) and shows one card per stored task, including tasks scheduled for future months/years, overdue tasks and old completed one-time tasks. Current-day progress is preferred, then the next pending occurrence, then the latest completion. Completed tasks remain in the collapsible Done group.
- All retains category/daily-minimum filters, time/category grouping and occurrence-specific actions. Its selection is persisted using existing preferences and backups.

## All chronological ordering (2026-12-16)
- All sorts active cards by the displayed occurrence’s original `dueDate`, then device-local start time, with untimed tasks last on that date and stable ties. Overdue dates precede current/future dates; repeats use the selected next occurrence rather than the task’s original start date.
- All + By Time uses chronological date sections instead of Morning/Daytime/Evening, preventing a far-future morning task from preceding today’s evening task. Date sections remain collapsible. All + By Category preserves category sections and sorts their contents by date/time. Done stays last. Other periods retain their existing day-period grouping and sorting.

## Shared icon collections (2026-12-16)
- Creation/edit forms for Tasks and Habits use the same collapsible `IconPicker`, with Outline, 3D and Flags collection switches above a six-column grid. Selecting an icon closes the picker. Reopening selects the collection containing the current icon and marks the chosen item.
- Existing Lucide icon IDs remain compatible; the task list icon is also selectable. New 3D IDs use `3d-` prefixes and resolve through `getIconById`, so cards, collapsed group previews, detail headers and form previews all use the chosen icon. Task saves preserve the selected icon rather than forcing `task`.
- Sixty static 256×256 RGBA PNGs from Microsoft Fluent Emoji are bundled under `public/icons/3d/`, approximately 1.9 MB total, with MIT license and a pinned-source manifest. `iconAssets.ts` lists the assets; collection metadata and rendering are in `constants.tsx`. Images are local, lazy-loaded and have no decorative animation. A 28px minimum render size keeps the 3D shapes legible in the existing 32px icon container.
- Sources: https://github.com/microsoft/fluentui-emoji at commit `1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`; license `public/icons/3d/LICENSE.txt`; source paths `public/icons/3d/SOURCES.json`.

- 3D icon containers have transparent backgrounds in cards, collapsed-group previews, detail headers and picker previews. Outline icons retain their category-colored/neutral plates; picker selection highlights remain visible.

## Flag collection (2026-12-16)
- The shared Tasks/Habits icon picker includes a Flags collection of 30 named country/region flags, including Japan, United States, United Kingdom, Italy, Philippines, Hong Kong, Singapore, Vietnam, Spain, Uruguay, Brazil, Argentina and Israel. Additional flags: Russia, France, Germany, Portugal, Canada, Australia, China, South Korea, Thailand, Indonesia, Malaysia, India, United Arab Emirates, Turkey, Switzerland, Netherlands and Ukraine.
- `flagAssets.ts` defines stable `flag-<code>` IDs. Local 4:3 SVGs are stored in `public/icons/flags/`; license and pinned source manifest are included. Source: https://github.com/lipis/flag-icons, MIT, commit `0d7e1dc47b147f33201fcc745cf741c55d9973ac`.
- `getIconCollection` resolves Outline/3D/Flags, so reopening a chosen flag returns to Flags. `isImageIcon` gives both 3D assets and flags transparent containers in cards, collapsed groups, details and form previews. Flags render as images with their aspect ratio preserved and without relying on device emoji fonts. Existing icon IDs and backups remain compatible.

## Expanded 3D themes (2026-12-16)
- Added 30 Fluent Emoji 3D PNGs, bringing the 3D collection to 60. All use transparent backgrounds and the existing local renderer. The source manifest remains pinned to the same Microsoft commit and license.
- `iconAssets.ts` assigns every old/new 3D icon to Everyday, Sport & activity, Interests & creativity, Tech & transport, Food & drinks, or Tools & crafts. `IconPicker` shows theme filters (including All) beneath the collection tabs and labeled sections inside the scrollable six-column grid. Reopening a selected 3D icon opens its theme so its selected state remains visible. Outline and Flags keep their existing grids.
- New sport/activity: running, swimming, boxing, dancing, basketball, football. Interests/creativity: open book, decorative notebook, fountain pen, pencil, paintbrush, crayon, guitar, puzzle. Tech/transport: AI robot, train, car, satellite. Food/drinks: croissant, doughnut, burger, teacup, cake, avocado, bubble tea. Tools/crafts: hammer, screwdriver, yarn, thread, sewing needle.

## Detail header icons (2026-12-17)
- The shared Notes/Stats detail header displays the selected task/habit icon before its name at every viewport width, including phones narrower than 420px. The old mobile CSS rule hiding this icon is removed. The icon keeps its fixed 32px slot while long names truncate; 3D and flag icons retain transparent backgrounds.

## Habit interval timers (2026-12-18)
- Habits offer an Interval Timer goal format with ordered spoken phrases, positive whole-second interval durations and a round count. Total time is the sum of the interval durations multiplied by the round count. The timer configuration is stored with the habit and included in backups.
- The regular habit card's Play/Pause button runs the interval sequence and its existing continuous icon ring tracks the full workout. The inline counter displays session elapsed and total time in minutes and seconds. A completed session stops automatically, awards the configured fragments once and allows another session with the same routine.
- Interval timers persist their session endpoint alongside their start timestamp, and their elapsed progress and active timer state are saved together.
- Background audio: the same-origin `/api/interval-speech` function generates mono PCM phrases using the server-side eSpeak NG (Spellophone) engine. Vite serves the same handler in dev/preview, and Vercel includes its WASM and dictionary files. Node.js 24 is the supported server runtime. No external TTS provider or API key is required.
- Once phrases are generated, IndexedDB caches their audio clips per habit configuration. The client builds one WAV containing all rounds and exact silence between cues, starts it with the existing Play gesture, and uses the media element's playback position for progress. Native media playback can continue on a locked Android screen without JavaScript having to schedule new utterances. When preparation fails, the card displays a retry action and ordinary speech synthesis is available while the screen is on. A restored timer after full page reload retains timestamp progress but requires Play again for background media playback.
- Android media controls (2026-12-20): the currently selected interval audio session exposes the habit name, artwork, elapsed/total workout time and Play/Pause/Stop through the Media Session API. Pause saves progress and retains the media element for resume; completion saves the full session and leaves it paused for a new complete session on Play. A short silent tail allows the browser to pause before the media file ends; it is excluded from workout progress and rewards. Editing, skipping, deleting or manually changing progress releases the retained audio; starting another interval replaces the paused media session. The browser and Android determine how long paused controls remain visible.
- Settings includes one global interval timer voice preference and a preview using the same preparation path as the timer. English US is the pronunciation for Latin-script cues while other detected scripts retain their own language. The standard multilingual synthesizer uses a measured 145 words/min pace and speeds up longer phrases when necessary to fit the interval. Voice preferences are persisted and included in backups. Changing them invalidates cached clips (audio cache version 3); an already playing session retains its original audio until stopped.
- Natural interval voices (2026-12-19): Bella, Luna, Rosie and Kiki are female US English neural voices generated locally by KittenTTS Nano int8, via the pinned `@biwills/kittentts` SDK and ONNX Runtime Web in a module worker. These are the only selectable voices in Settings. Bella is the default, and legacy standard voice preferences migrate to Bella while existing neural choices are preserved. The model/voices (~28 MB) are downloaded from the SDK's pinned, SHA-256-verified open model revision and cached on-device; the ~13 MB WASM runtime is self-hosted under `/tts-ort/`. These assets are lazy-loaded when an interval habit is prepared or a voice is previewed. The model uses one WASM thread and releases after inactivity. No TTS API key, per-phrase cloud request or server inference is required for English neural cues. Other detected languages use the standard multilingual engine internally. The same preparation path handles voice previews and workouts; neural PCM is trimmed and resampled to 22050 Hz before the existing cache and continuous WAV playback.

## In-app timer player
- Pressing Play on a habit or task pins its name, elapsed time and playback control above the shared bottom navigation. Task controls follow the original occurrence even when the displayed period changes.
- The latest Play selects the player. A strong horizontal swipe in either direction or the Hide button dismisses it while timing continues. Selection lives in app memory across screens and screen locks. A fresh launch starts with the player hidden, independently of persisted timer progress.

## Frequently used habits
- The Habits filters are ordered All, Frequently used (lightning icon), Daily Minimum (gem icon), then categories. Both icon-only filters have accessible labels and titles. The optional Frequently used filter is visible by default; Settings controls its visibility. It lists habits with recorded progress today or in the previous six calendar days in the app timezone. Each active day counts once. For stable ordering in all habit lists, ranking uses the previous seven completed calendar days (excluding today): more active days rank first, then more recent activity, then original habit order. The ranking updates on calendar-day rollover in the app timezone, not on check-ins, partial progress, timers or undo. Frequently used membership still uses today and the previous six days. Today's skipped habits and passive day counters are excluded from Frequently used. The existing 3-second transfer to Done Today and Keep in list preference remain unchanged.

## Fractional habit rewards
- Habit Frag Value accepts tenths. Each habit carries its own remainder across dates. Daily progress stores earned tenths alongside whole fragments credited on that date. Legacy records contain whole fragments only. A completed cycle still counts toward Daily Minimum even before a whole fragment is earned.
- Saving a different Frag Value reprices that habit's logged reward cycles at the new rate, in calendar order. New reward entries store cycle counts. For older records the count is estimated from the credited amount and the previous rate, since historical rates were not saved. Habit settings and updated logs are persisted in one IndexedDB transaction.

## Daily notes
- The detail view selector offers Notes (full one-column editor), Preview (one-column, up to five visible text lines), Grid (two equal columns, five-line cards), and Stats. The selected view uses the existing globally persisted detail-tab preference; older Notes/Stats values remain valid. Today's note is always fully open in Preview, without a collapse button; Grid still previews today normally. Each card shows a single left-aligned date, with the year as two digits only outside the current app calendar year. Preview cards use a 16px Show more control with a tap area extending over the read-only preview. Show more expands a single historical note in Preview or a single note in Grid into the full editor; in Grid it spans both columns while the other cards remain in chronological order. Show less collapses it; switching views resets individual expansion. Hidden/preview editors stay mounted so notes, Undo, search and keyboard behavior are preserved. Search previews scroll to the first matching word if it is below the visible lines.
- Tasks and habits share the journal editor. Opening today's field previews the owner's template. Only edits with content create a stored day. Clearing a day removes it from storage, and an empty historical field disappears on blur.
- On phones, the notes collection starts 2px from either screen edge. Note fields use 4px of horizontal padding, with compact indents for list markers and nested content.
- Notes has a search icon before the detail header actions. It expands to a full-width search field with Clear and Close. Search is case-insensitive, matches literal words/substrings across inline formatting and searches saved daily/legacy notes, not an unfilled template. Days without matches are hidden without unmounting editors; a focused note stays visible until blur. Clicking/focusing outside the header restores the normal header while retaining the query and filtering; Clear restores all days. Search uses CSS Highlight ranges, never writes search marks into note HTML or undo history, and temporarily reveals collapsed section bodies while searching.
- The Notes toolbar highlight command toggles selected text: fully marked selections lose their highlight, mixed/unmarked selections gain it. Partial unmarking preserves adjacent highlights and other inline formatting; the selection remains active for a second press. Applies to both Habit and Task notes.
- Startup cleanup and backup import remove empty rich text and dated entries identical to the owner's current template. Legacy undated text, checked items and embedded media are preserved.

## Appearance
- Settings offers Light, Dark and Graphite with compact palette previews. Graphite uses black backgrounds, neutral gray cards and blue selections. Light is the initial theme. The device preference is read from localStorage before first paint and applies across the app, including native controls and chart labels.
- Dark palette tokens live in `theme.css`. The Tailwind configuration maps existing text, surface and border shades to separate tokens and preserves the light palette.

## Detail header actions
- Notes and Stats share the list's completion, undo and timer controls. A habit action updates today in the app timezone. Task details retain the occurrence date selected in the list, including future and overdue occurrences. Yesterday's task history stays read-only, and passive day counters keep their reset action.

## Mobile note caret visibility
- The document viewport uses `interactive-widget=resizes-content` on supporting mobile browsers (notably Android Chrome), so the layout viewport and fixed toolbar end directly at the on-screen keyboard. The shared Notes toolbar is portaled outside the scrolling editor into the app shell, with a fixed bottom position and no translate animation. For browsers that resize only the visual viewport, its inset is updated directly via a CSS variable from visual viewport geometry, without React renders or changes to padding during viewport scrolling. The app footer/player is hidden while the note keyboard opens/is visible and restored after dismissal, not stopped.
- Caret repositioning happens after viewport resize settles (220 ms), and only when the caret is close to or below the lower portion of the usable area. During typing auto-scroll intervenes near the visible edge with a 400 ms cooldown. Manual drags cancel pending corrections; viewport scroll itself never schedules a correction. Reduced-motion preferences disable smooth scrolling.
- There is no preallocated blank spacer on focus/keyboard opening. After resizing settles, visual-only browsers receive only their occluded layout space as padding; additional padding is added only if the actual remaining scroll range cannot bring the caret to the target position. Padding is stable during scroll and removed on keyboard dismissal. Native keyboard drawing is controlled by the OS.
- Validation: `node --experimental-strip-types --test utils/noteKeyboardGeometry.test.ts utils/noteCaretScroll.test.ts` checks the geometry and scroll bounds. Native mobile keyboard behavior requires device verification.

## Note editing undo
- The shared Habit/Task Notes and notes-template toolbar has Undo as its first button. Both use the same portaled NoteToolbar, keyboard anchoring, footer hiding, caret scrolling, highlight toggle, list/checklist/toggle commands and bounded Undo. Template edits update the draft HTML, committed only when the habit/task form is saved. Reopening a disabled template editor starts a fresh Undo history. Up to five recent changes are kept in memory for each mounted daily note, including text edits, deletions, paste and rich-text commands. Consecutive typing/backspaces at the same caret are grouped (700 ms pause or 2 s maximum per batch); moving the caret, formatting and discrete edits start separate steps. The button is disabled when there is nothing to undo. Undo restores HTML and selection, uses normal autosave and does not deliberately blur the editor. The history is not persisted across screen unmount/reload; Redo is not implemented. Ctrl/Cmd+Z uses the same history.
- Toolbar controls retain 44px touch targets; the eight buttons fit phone widths from about 360px and can scroll horizontally from the left on narrower screens.
- Validation: `node --experimental-strip-types --test utils/noteUndo.test.ts`.

## Category icons
- Habit and task categories may have a name, a library icon, or both. Settings uses the same Outline, 3D and Flags collections as the habit and task forms. An icon-only category uses the icon's library name for accessibility.
- Filters, group headings and form selectors show the icon before the optional name. Habit groups and chart series use category IDs so categories with empty or matching names remain independent.

## Collapsible note sections
- The shared Habit/Task Notes toolbar and notes-template editor include Toggle section. It inserts an initially expanded block with an editable title, a separate disclosure triangle, and an indented rich-text body. Existing selected content becomes the body, otherwise it starts empty; the caret starts in the title. Toggle blocks can be nested inside their bodies.
- Enter in a nonempty title creates the next toggle at the same nesting level; in the middle of a title it moves the trailing formatted text into the next title, leaving the original body intact. Enter on an entirely empty toggle ends the list. Tap inside the expanded body to edit its content; Enter on its final empty line exits to ordinary text after the block. The heading uses a full-width text flow rather than a two-column grid, with an independently positioned triangle, so a native line break cannot land in a narrow marker column. The triangle alone changes visibility, without removing the body or intentionally opening the keyboard. Collapsed and expanded state, title and body are stored in the existing note HTML and preserved in backups. Empty toggles count as intentional note content. The existing Undo/autosave path receives changes, including visibility changes, and delegated handlers survive HTML restoration. Cross-boundary formatting or partial destructive edits that would merge the toggle structure are blocked.
- Toggle editing normalizes browser selection boundaries back into the title before inserting another section or deleting selected text. Malformed saved toggle wrappers are repaired on display, preserving surviving heading/body content and nested toggles; changes are saved with the next edit (templates on Save). Input also repairs malformed wrappers before autosave. Each disclosure control remains independent.
- Notes toolbar retains 44px touch targets, reduced horizontal gaps, and horizontal scrolling on very narrow screens. Light/dark colors use shared theme tokens. The disclosure button extends to the left of the title, with the triangle vertically centered on the first line. The title uses the bullet list's 0.875em indent, and the body is offset by 0.5em per level.
- Validation: `npm run check` and the existing note undo/caret tests pass; `utils/noteToggle.browser.test.ts` contains DOM regression cases. Browser execution was blocked by local server/socket restrictions, so actual mobile editing still needs verification.
