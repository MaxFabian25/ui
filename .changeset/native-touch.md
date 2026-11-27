---
"@effect/ui-native": minor
---

Add `Pressable` and `Pan` to `@effect/ui-native/kit`. `Pressable` has `pressIn`, `pressOut`, `longPress`, `pressedStyle`, `hitSlop` and the Android ripple and touch sound. `Pan` takes a touch once it moves `threshold` points along `axis` and reports React Native's `PanResponder` gesture state. A scroll view that starts dragging, or that is still moving when a touch starts, now takes the touch, so no `press` is sent.

`Native.ViewHost` gains `ui`, Fabric's UIManager, and `commit`, which commits the surface outside a render.
