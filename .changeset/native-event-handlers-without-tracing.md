---
"xmlui": patch
---

Components wrapped with `captureNativeEvents` now fire markup handlers named after native library events (`EChart`'s `onDatazoom`, `onLegendselectchanged`, ...) whether or not `xsVerbose` is on. Trace entries for those events are still verbose-only, and events the component's metadata declares keep their standard path (#3977).
