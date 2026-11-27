---
"@effect/ui-native": minor
---

Add `Animation` and `LayoutAnimation` to `@effect/ui-native/kit`. `Animation.style` animates an element's `opacity` and `transform` on React Native's native driver, to targets or from scroll events, without JS in the frame loop. `LayoutAnimation` animates the commit of a step that asks for it with `$.viewTransition`. Apps that import neither bundle none of their code.
