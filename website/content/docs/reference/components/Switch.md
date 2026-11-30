# Switch [#switch]

`Switch` enables users to toggle between two states: on and off.

## Switch Values [#switch-values]

The `initialValue` and `value` properties of the switch are transformed to a Boolean value to display the on (`true`) or off (`false`) state with this logic:
- `null` and `undefined` go to `false`.
- If the property is Boolean, the property value is used as is.
- If it is a number, `NaN` and `0` result in `false`; other values represent `true`.
- If the property is a string, the empty string and the literal "false" string result in `false`; others result in `true`.
- The empty array value goes to `false`; other array values result in `true`.
- Object values with no properties result in `false`; other values represent `true`.

## Width Beside Other Content [#width-beside-other-content]

With the label at the `start` or `end`, a `Switch` takes only the width it draws. In an `HStack` a `width="*"` sibling gets the rest of the row, and in a centered or end-aligned `VStack` the switch moves with its label instead of sitting at the left edge of a full-width box.

```xmlui-pg copy display name="Example: a labeled switch beside star-width text"
<App>
  <VStack width="420px">
    <HStack width="100%" verticalAlignment="center" gap="$space-1">
      <Switch label="Samples" labelPosition="end" initialValue="{false}" />
      <Button icon="info" size="xs" variant="ghost" />
      <Text width="*" value="First click one of the transcript's paragraphs, on the right." />
    </HStack>
    <VStack horizontalAlignment="center" backgroundColor="$color-surface-100" padding="$space-2">
      <Switch label="Centered with its label" labelPosition="end" initialValue="true" />
    </VStack>
  </VStack>
</App>
```

## Behaviors [#behaviors]

This component supports the following behaviors:

| Behavior | Properties |
| --- | --- |
| Animation | `animation`, `animationOptions` |
| Bookmark | `bookmark`, `bookmarkLevel`, `bookmarkTitle`, `bookmarkOmitFromToc` |
| Form Binding | `bindTo`, `initialValue`, `noSubmit` |
| Component Label | `label`, `labelPosition`, `labelWidth`, `labelBreak`, `required`, `enabled`, `shrinkToLabel`, `style`, `readOnly` |
| Tooltip | `tooltip`, `tooltipMarkdown`, `tooltipOptions` |
| Validation | `bindTo`, `required`, `requiredInvalidMessage`, `minLength`, `maxLength`, `lengthInvalidMessage`, `lengthInvalidSeverity`, `minValue`, `maxValue`, `rangeInvalidMessage`, `rangeInvalidSeverity`, `pattern`, `patternInvalidMessage`, `patternInvalidSeverity`, `regex`, `regexInvalidMessage`, `regexInvalidSeverity`, `matchValue`, `matchInvalidMessage`, `validationMode`, `customValidationsDebounce`, `validationDisplayDelay`, `verboseValidationFeedback`, `validate` |
| Styling Variant | `variant` |

## Properties [#properties]

### `autoFocus` [#autofocus]

> [!DEF]  default: **false**

If this property is set to `true`, the component gets the focus automatically when displayed.

### `enabled` [#enabled]

> [!DEF]  default: **true**

This boolean property value indicates whether the component responds to user events (`true`) or not (`false`).

This boolean property indicates whether the checkbox responds to user events (i.e. clicks);
it is `true` by default.

```xmlui-pg copy {4-5, 9-10} display name="Example: enabled"
<App>
  Enabled switches:
  <HStack>
    <Switch initialValue="true" enabled="true" />
    <Switch initialValue="false" enabled="true" />
  </HStack>
  Disabled switches:
  <HStack>
    <Switch initialValue="true" enabled="false" />
    <Switch initilaValue="false" enabled="false" />
  </HStack>
</App>
```

### `initialValue` [#initialvalue]

> [!DEF]  default: **false**

This property sets the component's initial value.

### `readOnly` [#readonly]

> [!DEF]  default: **false**

Set this property to `true` to disallow changing the component value.

If true, the value of the component cannot be modified.

```xmlui-pg copy display name="Example: readOnly"
<App>
  <Switch readOnly="true" label="Checked" initialValue="true" />
  <Switch readOnly="true" label="Unchecked" intialValue="false" />
</App>
```

### `required` [#required]

> [!DEF]  default: **false**

Set this property to `true` to indicate it must have a value before submitting the containing form.

### `validationStatus` [#validationstatus]

> [!DEF]  default: **"none"**

This property allows you to set the validation status of the input component.

Available values:

| Value | Description |
| --- | --- |
| `none` | No validation indicator (default state) **(default)** |
| `valid` | Visual indicator for an input that is accepted |
| `warning` | Visual indicator for an input that produced a warning |
| `error` | Visual indicator for an input that produced an error |

## Events [#events]

### `click` [#click]

This event is triggered when the Switch is clicked.

**Signature**: `click(event: MouseEvent): void`

- `event`: The mouse event object.

### `didChange` [#didchange]

This event is triggered when value of Switch has changed.

**Signature**: `didChange(newValue: any): void`

- `newValue`: The new value of the component.

This event is triggered when the `Switch` is toggled due to user interaction.
A read-only switch never fires this event, and it won't fire if the switch's value is set programmatically.

```xmlui-pg copy display name="Example: didChange"
<App verticalAlignment="center" var.changes="">
  <Switch label="Changeable" onDidChange="changes += '+'" />
  <Switch label="Readonly" readOnly="true" onDidChange="changes += '-'" />
  <Text value="Changes: {changes}" />
</App>
```

### `gotFocus` [#gotfocus]

This event is triggered when the Switch has received the focus.

**Signature**: `gotFocus(): void`

This event is triggered when the `Switch` receives focus.

Click the `Switch` in the example demo to change the label text. Note how clicking elsewhere resets the text to the original.

```xmlui-pg copy {4,5} display name="Example: gotFocus"
<App var.focused="{false}" verticalAlignment="center">
  <Switch
    value="true"
    onGotFocus="focused = true"
    onLostFocus="focused = false"
  />
  <Text value="{focused === true ? 'I am focused!' : 'I have lost the focus!'}" />
</App>
```

### `lostFocus` [#lostfocus]

This event is triggered when the Switch has lost the focus.

**Signature**: `lostFocus(): void`

## Exposed Methods [#exposed-methods]

### `setValue` [#setvalue]

This API sets the value of the `Switch`. You can use it to programmatically change the value.

**Signature**: `setValue(value: boolean): void`

- `value`: The new value to set. Can be either true (on) or false (off).

```xmlui-pg copy {10,13,15} display name="Example: value and setValue"
<App var.changes="">
  <Switch
    id="mySwitch"
    readOnly="true"
    label="This switch can be set only programmatically"
    onDidChange="changes += '+'" />
  <HStack>
    <Button
      label="Check"
      onClick="mySwitch.setValue(true)" />
    <Button
      label="Uncheck"
      onClick="mySwitch.setValue(false)" />
  </HStack>
  <Text>The switch is {checkbox.value ? "checked" : "unchecked"}</Text>
  <Text value="Changes: {changes}" />
</App>
```

### `value` [#value]

This property holds the current value of the Switch, which can be either "true" (on) or "false" (off).

**Signature**: `get value():boolean`

## Parts [#parts]

The component has some parts that can be styled through layout properties and theme variables separately:

- **`input`**: The switch input area.
- **`label`**: The label displayed for the switch.

## Styling [#styling]

### Theme Variables [#theme-variables]

| Variable | Default Value (Light) | Default Value (Dark) |
| --- | --- | --- |
| [backgroundColor-checked-Switch](/docs/styles-and-themes/common-units/#color) | $color-primary-500 | $color-primary-500 |
| [backgroundColor-checked-Switch--error](/docs/styles-and-themes/common-units/#color) | $borderColor-Switch--error | $borderColor-Switch--error |
| [backgroundColor-checked-Switch--success](/docs/styles-and-themes/common-units/#color) | $borderColor-Switch--success | $borderColor-Switch--success |
| [backgroundColor-checked-Switch--warning](/docs/styles-and-themes/common-units/#color) | $borderColor-Switch--warning | $borderColor-Switch--warning |
| [backgroundColor-indicator-checked-Switch](/docs/styles-and-themes/common-units/#color) | $backgroundColor-primary | $backgroundColor-primary |
| [backgroundColor-indicator-Switch](/docs/styles-and-themes/common-units/#color) | $color-surface-400 | $color-surface-500 |
| [backgroundColor-Switch](/docs/styles-and-themes/common-units/#color) | $color-surface-0 | $color-surface-0 |
| [backgroundColor-Switch--disabled](/docs/styles-and-themes/common-units/#color) | $color-surface-200 | $color-surface-200 |
| [backgroundColor-Switch-indicator--disabled](/docs/styles-and-themes/common-units/#color) | $backgroundColor-primary | $backgroundColor-primary |
| [borderColor-checked-Switch](/docs/styles-and-themes/common-units/#color) | $color-primary-500 | $color-primary-500 |
| [borderColor-checked-Switch--error](/docs/styles-and-themes/common-units/#color) | $borderColor-Switch--error | $borderColor-Switch--error |
| [borderColor-checked-Switch--success](/docs/styles-and-themes/common-units/#color) | $borderColor-Switch--success | $borderColor-Switch--success |
| [borderColor-checked-Switch--warning](/docs/styles-and-themes/common-units/#color) | $borderColor-Switch--warning | $borderColor-Switch--warning |
| [borderColor-Switch](/docs/styles-and-themes/common-units/#color) | $borderColor-Input-default | $borderColor-Input-default |
| [borderColor-Switch--disabled](/docs/styles-and-themes/common-units/#color) | *none* | *none* |
| [borderColor-Switch--error](/docs/styles-and-themes/common-units/#color) | *none* | *none* |
| [borderColor-Switch--hover](/docs/styles-and-themes/common-units/#color) | *none* | *none* |
| [borderColor-Switch--success](/docs/styles-and-themes/common-units/#color) | *none* | *none* |
| [borderColor-Switch--warning](/docs/styles-and-themes/common-units/#color) | *none* | *none* |
| [borderWidth-Switch](/docs/styles-and-themes/common-units/#size-values) | 1px | 1px |
| [outlineColor-Switch](/docs/styles-and-themes/common-units/#color) | $outlineColor--focus | $outlineColor--focus |
| [outlineColor-Switch--focus](/docs/styles-and-themes/common-units/#color) | *none* | *none* |
| [outlineOffset-Switch](/docs/styles-and-themes/common-units/#size-values) | $outlineOffset--focus | $outlineOffset--focus |
| [outlineOffset-Switch--focus](/docs/styles-and-themes/common-units/#size-values) | *none* | *none* |
| [outlineStyle-Switch](/docs/styles-and-themes/common-units/#border) | $outlineStyle--focus | $outlineStyle--focus |
| [outlineStyle-Switch--focus](/docs/styles-and-themes/common-units/#border) | *none* | *none* |
| [outlineWidth-Switch](/docs/styles-and-themes/common-units/#size-values) | $outlineWidth--focus | $outlineWidth--focus |
| [outlineWidth-Switch--focus](/docs/styles-and-themes/common-units/#size-values) | *none* | *none* |
