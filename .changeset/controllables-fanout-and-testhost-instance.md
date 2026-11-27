---
"@effect/ui": minor
---

Add `BrowserHost.fanoutControllables` and `BrowserHost.layerControllables` so multiple `BrowserHost.Controllables` consumers (such as `DevTools.layer` and a second runtime controller) can compose without overwriting each other, and add `TestHost.Root.instance` (`ControlledInstance` and `Dispatched`) so `TestHost` tests can look up and dispatch to mounted nested child instances by their `MessageLog` instance number.
