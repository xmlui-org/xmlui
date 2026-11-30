# EChart [#echart]

`EChart` wraps Apache ECharts via echarts-for-react, providing a declarative charting component with full XMLUI theming integration. Besides the declared events below, every other ECharts event (`datazoom`, `legendselectchanged`, `brush`, ...) reaches a handler named after the lowercase ECharts event (`onDatazoom`, `onLegendselectchanged`) with ECharts' own event object.

## Behaviors

This component supports the following behaviors:

| Behavior | Properties |
| --- | --- |
| Animation | `animation`, `animationOptions` |
| Bookmark | `bookmark`, `bookmarkLevel`, `bookmarkTitle`, `bookmarkOmitFromToc` |
| Component Label | `label`, `labelPosition`, `labelWidth`, `labelBreak`, `required`, `enabled`, `shrinkToLabel`, `style`, `readOnly` |
| Tooltip | `tooltip`, `tooltipMarkdown`, `tooltipOptions` |
| Styling Variant | `variant` |

## Properties

### `height`

> [!DEF]  default: **"400px"**

Height of the chart container.

### `maps`

An object of `name → GeoJSON` map definitions. Each entry is passed to `echarts.registerMap(name, geojson)` before the option is applied, so a `map`-type series can reference the name (e.g. `series: [{ type: 'map', map: 'my-region', ... }]`). Entries whose value is empty are skipped, so binding a not-yet-loaded DataSource value is safe: the map registers (and the chart re-renders) when the data arrives. Omitting the property leaves current behavior unchanged.

### `option`

The ECharts option object. Accepts any valid ECharts configuration. XMLUI theme colors are automatically injected for palette, text, axes, and tooltip unless explicitly overridden in the option.

### `renderer`

> [!DEF]  default: **"canvas"**

Rendering engine: 'canvas' or 'svg'.

Available values: `canvas` **(default)**, `svg`

### `width`

> [!DEF]  default: **"100%"**

Width of the chart container.

## Events

### `click`

Fires when a chart element (a bar, a point, a slice, a map region) is clicked. The handler receives a plain `EChartPointEvent`: `componentType`, `componentSubType`, `componentIndex`, `seriesType`, `seriesIndex`, `seriesName`, `dataIndex`, `dataType`, `name`, `value`, `data`, `color`. ECharts' own event object is not passed through.

**Signature**: `click(event: EChartPointEvent): void`

- `event`: The clicked element, as a plain object (see the description).

### `dblclick`

Fires when a chart element is double-clicked. The handler receives the same plain `EChartPointEvent` as `click`.

**Signature**: `dblclick(event: EChartPointEvent): void`

- `event`: The double-clicked element, as a plain object (see `click`).

### `mouseout`

Fires when the pointer leaves a chart element. The handler receives the same plain `EChartPointEvent` as `click`.

**Signature**: `mouseout(event: EChartPointEvent): void`

- `event`: The element the pointer left, as a plain object (see `click`).

### `mouseover`

Fires when the pointer enters a chart element. The handler receives the same plain `EChartPointEvent` as `click`.

**Signature**: `mouseover(event: EChartPointEvent): void`

- `event`: The element under the pointer, as a plain object (see `click`).

## Exposed Methods

### `getEchartsInstance`

Returns the underlying ECharts instance for programmatic access.

**Signature**: `getEchartsInstance(): ECharts`

## Styling

This component does not have any styles.
