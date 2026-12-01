---
"xmlui": patch
---

A labelled `Checkbox` or `Switch` with `labelPosition` `start`/`end` (or `before`/`after`) now sizes its outer box to its content, so it no longer takes most of an `HStack` row and `width="*"` siblings get the remainder. Side effect: in a centred `VStack` such a control now centres as a snug box instead of sitting at the left edge of a full-width box (#3968).
