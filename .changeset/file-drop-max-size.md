---
"@effect/ui-kit": minor
---

Add an optional `maxSize` in bytes to `FileDrop`. Picking or dropping a file above the limit now emits `Rejected` with the reason `file-too-large`.
