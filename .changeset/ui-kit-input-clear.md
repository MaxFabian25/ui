---
"@effect/ui-kit": minor
---

Add `InputWithClear` to pair a controlled text or search `Input` with a native Clear button. The button sends an empty value through the input's existing `onUpdate` and returns focus to the input without submitting the form. Empty, read-only, and disabled fields cannot be cleared. The input and button render as siblings, and existing `Input` calls still return a single input builder.
