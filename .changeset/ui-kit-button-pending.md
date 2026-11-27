---
"@effect/ui-kit": minor
---

Add controlled `pending` and optional `pendingAnnouncement` props to `Button`. A pending button keeps its focus behaviour, sets `aria-busy` and `data-pending`, and, once mounted, blocks presses and their native submit or reset actions. A pending attempt that reaches one second is announced once. Clear `pending` to allow the next press.
