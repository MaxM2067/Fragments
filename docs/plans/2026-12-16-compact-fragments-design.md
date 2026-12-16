# Compact Fragments

Approved direction: compact cards, calm list background, minimal shadows and fewer animations.

- Main workspace: neutral pale surface, white bordered cards, 12px radii.
- Standard rows: 58px minimum, 32px icons with 38px progress rings, 44px action targets. Long titles wrap rather than disappear.
- Timer play/pause sits beside the completion button; elapsed time stays under the title.
- Daily minimum: amber edge and small gem, no decorative crystals.
- Header: Today, fragments and daily minimum in one row; historical metrics expand with a button. Preserve existing expansion preferences; new preferences default to collapsed.
- Groups: flat collapsed summaries and direct expand/collapse, preserving existing grouping and completion delay.
- Motion: remove particle bursts, layout animations, route fades/scales and card blur. Retain functional horizontal swipe and pressed feedback, respecting reduced motion.
- Navigation: compact white bar, green selection, 44px add action.
- Loading: lazy-load statistics and habit details to defer chart code. Keep only Inter font.
- Data: retain IndexedDB, timezone logic, rewards, timers, notes, backup and completion semantics.

Validation: TypeScript and production build; inspect diff for preserved actions. Browser visual verification depends on local-preview access.

## Approved extension to remaining screens

Apply the existing compact visual language throughout the app: neutral background, white bordered surfaces, small radii, green active states and 44px touch targets.

- Replace the vertical skip icon/label with a horizontal 100×44px button fitting the current 110px reveal. Exclude the hidden action from focus and pointer activation.
- Restyle the detail header, Notes/Stats tabs, note editor/toolbar, weekly chart, calendar and summary panel. Preserve keyboard positioning and all note/stat interactions.
- Restyle the habit form, category controls, active habit settings, timezone/week settings, backups and global statistics. Keep category drag reordering as a functional motion.
- Use direct state updates for tab switches, palettes, template expansion and form switches; remove decorative transitions and blur.
- Replace Mood navigation with Tasks and a placeholder. Remove Mood metrics/charts but retain historical mood data in logs and backups. Task functionality will be specified separately.

Validation: TypeScript and production build pass. Thirteen server-rendered scenarios cover standard/timer/multistep/money/day-counter cards, hidden/revealed skip controls, details, form variants, settings/backup controls, statistics and Tasks navigation. This checks component output, not browser interactions or visual fit. Browser visual checking remains unavailable after local-preview access was declined.

## Settings refinements

- Category rows reduced to approximately 48px, with 4px spacing and an explicit touch drag handle. Editing names and colors does not start a reorder gesture.
- Remove the duplicate Active Habits section from Settings.
- Move Delete Habit to the bottom of the edit form, below the form fields, and require a confirmation naming the habit. Cancel leaves state untouched; confirmation removes the habit and active timer, clears edit/detail selection, and returns to Habits. Creation does not show deletion.
- Keep Skip today / Skipped today labels visible on all viewport widths, wrapping header actions when necessary.
- Category filter buttons have intrinsic width and cannot shrink; their background spans the full label while the toolbar scrolls horizontally.

Validation: typecheck/build and diff whitespace check passed. Targeted checks verified delete cancellation/removal/timer cleanup/navigation; server-rendered creation/edit/settings screens; CSS declarations for filter sizing, category row height and visible skip label. Visual browser checking remains unavailable.
