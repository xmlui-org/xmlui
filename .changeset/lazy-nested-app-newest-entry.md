---
"xmlui": patch
---

A lazy playground (`NestedApp` in a doc page) no longer stays blank after a jump scroll or an `#anchor` link. Its visibility observer acts on the newest intersection record the browser delivers rather than the oldest, so a placeholder whose initial "not visible" record arrives together with the "visible" one from the scroll mounts instead of staying hibernated (or being unmounted while on screen).
