# Make a clickable Card with inner controls

A `Card` with an `onClick` handler can contain buttons and links. Whether a click on an inner control also fires the Card's handler depends on what the control has.

When a component has a markup `click` handler, XMLUI calls `stopPropagation()` and `preventDefault()` on the DOM event before running the handler. The click does not reach the Card. A component without a markup handler does not stop the event, so the click bubbles up to the Card.

## A Button with onClick does not fire the Card

Each click on the Button increments only `buttonClicks`. A click on the rest of the Card increments only `cardClicks`.

```xmlui-pg copy display name="Button inside a clickable Card" height="260px"
---app display
<App var.cardClicks="{0}" var.buttonClicks="{0}">
  <Card onClick="cardClicks++" width="300px">
    <Text>Click the card body</Text>
    <Button testId="inner-button" label="Inner button" onClick="buttonClicks++" />
  </Card>
  <Text testId="counts">Card clicks: {cardClicks}, button clicks: {buttonClicks}</Text>
</App>
```

## Let the click bubble with bubbleEvents

The `bubbleEvents` property is experimental. It takes a list of event names. For each name listed, XMLUI skips `stopPropagation()` and `preventDefault()`, so the handler on the control runs and the Card's handler runs too.

```xmlui-pg copy display name="Button with bubbleEvents" height="260px"
---app display
<App var.cardClicks="{0}" var.buttonClicks="{0}">
  <Card onClick="cardClicks++" width="300px">
    <Text>Click the card body</Text>
    <Button
      testId="bubbling-button"
      label="Inner button"
      bubbleEvents="{['click']}"
      onClick="buttonClicks++" />
  </Card>
  <Text testId="counts">Card clicks: {cardClicks}, button clicks: {buttonClicks}</Text>
</App>
```

## A Link with only `to` fires the Card

A `Link` with `to` renders an anchor and handles navigation itself. It has no XMLUI `click` handler, so XMLUI does not stop the event. The click navigates and also reaches the Card. Here the Card's handler runs and the app navigates to the details page.

```xmlui-pg copy display name="Link with only to" height="260px"
---app display
<App var.cardClicks="{0}">
  <Pages fallbackPath="/">
    <Page url="/">
      <Card onClick="cardClicks++" width="300px">
        <Text>Click the card body</Text>
        <Link testId="to-link" to="/details" label="Open details" />
      </Card>
      <Text testId="counts">Card clicks: {cardClicks}</Text>
    </Page>
    <Page url="/details">
      <Text testId="details">Details page. Card clicks: {cardClicks}</Text>
    </Page>
  </Pages>
</App>
```

## Give the Link an onClick that calls navigate()

Adding an `onClick` to the Link gives it an XMLUI handler, so the event stops at the Link. Call `navigate()` in the handler to go to the same place. Leave `to` off: a `Link` without `to` renders a `span`, which is not keyboard focusable and has no link role (see the note below).

```xmlui-pg copy display name="Link with onClick and navigate" height="260px"
---app display
<App var.cardClicks="{0}">
  <Pages fallbackPath="/">
    <Page url="/">
      <Card onClick="cardClicks++" width="300px">
        <Text>Click the card body</Text>
        <Link testId="nav-link" label="Open details" onClick="navigate('/details')" />
      </Card>
      <Text testId="counts">Card clicks: {cardClicks}</Text>
    </Page>
    <Page url="/details">
      <Text testId="details">Details page. Card clicks: {cardClicks}</Text>
    </Page>
  </Pages>
</App>
```

## Key points

**Markup handlers stop the click**: any component with a markup `click` handler calls `stopPropagation()` and `preventDefault()` first, so a Card's `onClick` does not run for clicks on it.

**`to` alone does not stop the click**: a `Link` with only `to` has no XMLUI handler, so the Card's `onClick` also runs.

**`bubbleEvents` is experimental**: `bubbleEvents="{['click']}"` on a control with its own handler lets the click reach the Card as well. Its name and behavior may change.

**A Link without `to` is a `span`**: it has no link role and cannot be reached with the keyboard. Where that matters, use a `Button` with `variant="ghost"` and an `onClick` instead.

---

## See also

- [Style Card appearance](/docs/howto/style-card-appearance) — hover background and other Card theme variables
- [Link](/docs/reference/components/Link) — the `to` property and the element a Link renders
