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
