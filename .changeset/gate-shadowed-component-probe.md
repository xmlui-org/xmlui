---
"xmlui": patch
---

Production standalone boots no longer request `components/<Name>.xmlui` for every built-in tag the app uses. The shadow-collision warning probe now runs only for a dev-served app (`xmlui start`) or with `xsVerbose` on (#3822).
