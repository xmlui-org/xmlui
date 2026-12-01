---
"xmlui": patch
---

Compound-component API methods (`<method>`) bypass the FIFO handler scheduler: they run in their caller's turn, so queuing one behind the handler that awaits it could only deadlock until `defaultHandlerTimeoutMs`. The scheduler now emits a `determinism-handler-queued` entry (with `behind`, the labels it waits for) whenever a handler queues behind another on its trace, the `concurrency-handler-timeout` entry carries `traceId` and `queuedOnTrace`, and both `concurrency` and `scheduler` entries are kept in the trace buffer instead of being evicted by render-pass storms (#3956).
