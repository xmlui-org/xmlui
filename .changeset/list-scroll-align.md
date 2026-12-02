---
"xmlui": patch
---

`List.scrollToIndex` and `scrollToId` take an optional second argument `{ align, offset }`. `align` is `start` (the default, unchanged), `center`, `end` or `nearest`; `offset` is added to the scroll position in pixels. The start-margin correction for content above the list still applies to every alignment (#3961).
