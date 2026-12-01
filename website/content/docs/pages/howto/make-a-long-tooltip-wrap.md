# Make a long tooltip wrap

`tooltipMarkdown` never wraps a long sentence: the popup grows as wide as the text. To wrap,
wrap the component in a `Tooltip` and give the popup a width, either with `maxWidth` on the
`Tooltip` itself or with a `tooltipTemplate` holding a width-bound `Markdown`.

## Why a long tooltip does not wrap

Nothing caps a tooltip's width. One sentence is one line, and the popup is as wide as that
line, until the viewport edge forces a break. Blank lines give you separate paragraphs (see
[Show a multi-line or formatted tooltip](/docs/howto/show-a-multi-line-or-formatted-tooltip)),
but each paragraph is still as wide as its text, and a computed sentence that grows past one
line's worth runs off again. `tooltipMarkdown` on a `Button` offers nowhere to put a width:
layout properties on the button style the button.

## Wrap the trigger in a Tooltip and give the content a width

The `Tooltip` component's `tooltipTemplate` is a component tree, not a string, so a `Markdown`
inside it takes `maxWidth` like any other component and its text wraps:

```xmlui-pg copy display name="The same sentence, unwrapped and wrapped" height="240px"
<App>
  <HStack padding="$space-16" gap="$space-4">
    <Button
      label="tooltipMarkdown"
      tooltipMarkdown="Applies to item-one, item-two, item-three and item-four, all of which will be rebuilt the next time you save" />
    <Tooltip>
      <property name="tooltipTemplate">
        <Markdown
          maxWidth="36ch"
          content="Applies to item-one, item-two, item-three and item-four, all of which will be rebuilt the next time you save" />
      </property>
      <Button label="tooltipTemplate" />
    </Tooltip>
  </HStack>
</App>
```

Hover each button. The first tooltip is one long line; the second wraps at 36 characters.
`ch` units size the width in characters, so the cap tracks the font (see
[Use `ch` when width should track character count](/docs/howto/size-with-font-relative-units)).

## Shorter: put the width on the Tooltip

Layout properties on the `Tooltip` component style the popup itself, so for text-only
content a `maxWidth` on the `Tooltip` plus its `markdown` property is enough, with no template:

```xmlui-pg copy display name="maxWidth on the Tooltip" height="240px"
<App>
  <HStack padding="$space-16" gap="$space-4">
    <Tooltip maxWidth="36ch" markdown="Applies to item-one, item-two, item-three and item-four, all of which will be rebuilt the next time you save">
      <Button label="Tooltip with maxWidth" />
    </Tooltip>
  </HStack>
</App>
```

Use the template when the content is more than text: a heading, an icon, a list of
components.

## Computed tooltips

The template is a component tree, so the computed string goes in the `Markdown`'s `content`
property. The same function that fed `tooltipMarkdown` feeds it, and blank lines still
render as paragraphs, now wrapped:

```xmlui-pg copy display name="A computed tooltip that wraps" height="260px"
<App>
  <script>
    function describeChange(change) {
      const files = change.files.map(file => '`' + file + '`').join(', ');
      return '**' + change.title + '**\n\nApplies to ' + files + ', all of which are rebuilt when you save.';
    }
  </script>
  <HStack padding="$space-16" gap="$space-4">
    <Items data="{[
      { title: 'Rename the worklist route', files: ['app/Main.xmlui', 'server/routes/worklist.ts', 'server/routes/index.ts'] },
      { title: 'Fix the tooltip', files: ['app/components/Toolbar.xmlui'] }
    ]}">
      <Tooltip>
        <property name="tooltipTemplate">
          <Markdown maxWidth="40ch" content="{describeChange($item)}" />
        </property>
        <Button label="{$item.title}" />
      </Tooltip>
    </Items>
  </HStack>
</App>
```

## Which to use

- Two or three fixed lines you control: blank lines in `tooltipMarkdown`, as in
  [Show a multi-line or formatted tooltip](/docs/howto/show-a-multi-line-or-formatted-tooltip).
  No wrapper, no width to pick.
- Text that is computed, or can grow: a `Tooltip` with a width. The width is the only
  thing you decide; line breaks take care of themselves.
- Content that is more than text: `tooltipTemplate`.

## Things to know

- **Keep the trigger's layout properties on the trigger.** Layout properties on `Tooltip`
  style the popup, not the wrapped component. A `Button width="*"` in an `HStack` keeps its
  `width="*"` when you wrap it:

```xmlui-pg copy display name="A star-width trigger inside a Tooltip" height="200px"
<App>
  <HStack padding="$space-16" gap="$space-4" width="480px">
    <Button label="Fixed" />
    <Tooltip maxWidth="30ch" markdown="This button still fills the remaining width of the row, and this tooltip wraps at thirty characters.">
      <Button label="Fills the rest" width="*" />
    </Tooltip>
  </HStack>
</App>
```

- **`Tooltip` needs a child.** With no child it renders nothing. The template
  is the popup; the child is the trigger.
- **Icon-only triggers.** The `tooltip` / `text` string also serves as the accessible name of
  a nameless trigger such as an `Icon`. A template has no string, so give the `Tooltip` a
  short `text` as well when the trigger has no label of its own; the template still wins
  for what is displayed.
- **Placement** is the `Tooltip`'s own `side`, `align`, `sideOffset` and `showArrow`
  properties, the same options `tooltipOptions` takes.

## See also

- [Show a multi-line or formatted tooltip](/docs/howto/show-a-multi-line-or-formatted-tooltip):
  paragraph breaks with `tooltipMarkdown`
- [Customize Tooltip appearance](/docs/howto/customize-tooltip-appearance): padding, colours,
  line height and the arrow
- [Tooltip](/docs/reference/components/Tooltip): the component, `tooltipTemplate`, `markdown`, `text`
