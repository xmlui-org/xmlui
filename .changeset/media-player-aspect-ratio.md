---
"xmlui": patch
---

`MediaPlayer` takes an `aspectRatio` property, as `Image` does, so a video reserves its frame before the poster or the media loads. Applies to `kind="video"`; ignored for audio (#3965).
