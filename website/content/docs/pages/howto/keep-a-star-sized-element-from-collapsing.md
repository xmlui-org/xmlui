# Stop a `width="*"` element from collapsing next to a flexible sibling

A `width="*"` child takes the **remaining** space in a stack: the parent's
size minus the space its siblings use. The trap is a sibling that uses more
than you expect. A widthless `VStack` (or `CVStack`) inside an `HStack` expands
across the row instead of hugging its content, so the `width="*"` element gets
only what is left, sometimes a thin strip. A widthless `HStack`, `Text` or
`Button` hugs its content and does not cause this.

The fix is to give the `VStack` a **definite width** (a fixed size) or
`width="fit-content"` so it hugs its content and the `*` element has a stable
share of the row.

```xmlui-pg copy display name="Flexible input beside a fixed button column" height="200px"
<App>
  <HStack width="100%" verticalAlignment="center">
    <TextBox initialValue="This field fills the row" width="*" />
    <VStack width="8rem" itemWidth="fit-content" gap="$space-1">
      <Button label="Send" />
      <Button label="Skip" />
    </VStack>
  </HStack>
</App>
```

Here the button column is pinned to `8rem`, so the `TextBox` reliably fills
everything else. Remove the `width="8rem"` and the column expands across the row — the field
can collapse to a sliver, which is the usual "my `width="*"` input shrank to
nothing" symptom.

The next example puts three siblings next to the same star-sized `Text`. Only
the widthless `VStack` squeezes it; the widthless `HStack` and the `VStack`
with `fit-content` both hug their content:

```xmlui-pg copy display name="Which widthless sibling squeezes the star" height="260px"
<App>
  <VStack gap="$space-3">
    <HStack>
      <Text testId="star-vstack" width="*" value="star" backgroundColor="$color-primary-200" />
      <VStack testId="sib-vstack" backgroundColor="$color-surface-200"><Text value="Hi" /></VStack>
    </HStack>
    <HStack>
      <Text testId="star-hstack" width="*" value="star" backgroundColor="$color-primary-200" />
      <HStack testId="sib-hstack" backgroundColor="$color-surface-200"><Text value="Hi" /></HStack>
    </HStack>
    <HStack>
      <Text testId="star-fit" width="*" value="star" backgroundColor="$color-primary-200" />
      <VStack testId="sib-fit" width="fit-content" backgroundColor="$color-surface-200"><Text value="Hi" /></VStack>
    </HStack>
  </VStack>
</App>
```

**Hug content instead of a fixed size.** When you don't want to hard-code a
width, `width="fit-content"` makes a container take *only* its content's
width, leaving the rest of the row for the `*` element:

```xmlui /width="fit-content"/
<HStack width="100%">
  <Text value="Grows to fill" width="*" />
  <Badge value="hugs" width="fit-content" />
</HStack>
```

**Rules of thumb:**

- Beside a `*` sibling, give a nested `VStack` a definite width or
  `fit-content`. A widthless `VStack` expands; a widthless `HStack`, `Text` or
  `Button` hugs.
- `fit-content` = "only as wide as my content." `width="*"` = "the rest."
  A fixed value (`8rem`, `120px`) = exactly that.
- For when `fit-content` is needed and when a child already hugs, see
  [Make a component hug its content with `fit-content`](/docs/howto/know-when-to-use-fit-content).
- Same rule applies vertically with `height`. See also
  [Set the width of an input field in an HStack](/docs/howto/set-width-for-input-fields-in-a-horizontal-layout)
  and the star-size explanation in [Layout](/docs/guides/layout).
