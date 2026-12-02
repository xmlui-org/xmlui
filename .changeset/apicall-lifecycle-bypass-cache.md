---
"xmlui": patch
---

APICall lifecycle handlers (`onSuccess`, `onError`, `onBeforeRequest`, …) no longer wait for the handler timeout when the Inspector is on under strict determinism; the handler cache now distinguishes lookups that bypass the scheduler from those that don't (#3956, #3924).
