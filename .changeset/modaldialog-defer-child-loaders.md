---
"xmlui": patch
---

A `DataSource` or `PushSource` inside a `ModalDialog` no longer runs while the dialog is closed. It starts when the dialog opens and is disposed when it closes, so re-opening the dialog fetches again (#2673).
