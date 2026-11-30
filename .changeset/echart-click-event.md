---
"xmlui-echart": patch
---

`EChart` fires `onClick`, `onDblclick`, `onMouseover` and `onMouseout` for chart elements with a plain `EChartPointEvent` (`seriesIndex`, `dataIndex`, `name`, `value`, `data`, ...). The events are declared in the component metadata and work with tracing off. The ECharts listener map is now built once and reads the latest handlers through a ref, so the chart no longer rebinds its listeners on every render (#3976).
