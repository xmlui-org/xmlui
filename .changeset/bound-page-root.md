---
"xmlui": patch
---

With `scrollWholePage="false"`, a `Page` is now bounded by the app's content area on every layout, so a `height="*"` child inside a routed page scrolls on its own. Before, the `Page` root kept `flex-shrink: 0` and a `min-height: 100%` floor, grew to its content inside the clipped container, and nothing scrolled unless the `Page` itself was given `height="*" minHeight="0"` (#3706, #3975).
