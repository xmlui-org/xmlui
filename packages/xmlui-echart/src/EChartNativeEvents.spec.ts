import { expect, test } from "xmlui/testing";

// --- #3977: handlers named after native ECharts events (`onDatazoom`,
// --- `onLegendselectchanged`, ...) reach markup whether or not tracing is on.
// --- `dispatchAction` fires the real ECharts event without clicking a canvas.

const EXT = { extensionIds: "xmlui-echart" };

const ZOOM_OPTION = `{
  animation: false,
  xAxis: { type: 'category', data: ['a', 'b', 'c', 'd', 'e'] },
  yAxis: {},
  dataZoom: [{ type: 'inside' }],
  series: [{ type: 'line', data: [1, 2, 3, 4, 5] }]
}`;

const LEGEND_OPTION = `{
  animation: false,
  legend: { data: ['a', 'b'] },
  xAxis: { type: 'category', data: ['x', 'y'] },
  yAxis: {},
  series: [
    { name: 'a', type: 'bar', data: [1, 2] },
    { name: 'b', type: 'bar', data: [2, 1] }
  ]
}`;

const zoomMarkup = (id: string, handler: string) => `
<App>
  <EChart id="${id}" testId="chart" height="300px" width="400px"
    option="{${ZOOM_OPTION}}" onDatazoom="${handler}" />
  <Button testId="zoom" label="Zoom"
    onClick="${id}.getEchartsInstance().dispatchAction({ type: 'dataZoom', start: 20, end: 80 })" />
</App>`;

// Entries are read the way the Inspector's JSON export serializes them (`nativeEvent`
// dropped). _xsLogs can outlive a test within a worker, so a test records the buffer
// length before it acts and reads only the entries pushed after that point. The chart's
// `componentLabel` is its derived aria label ("line chart"), so filter on the type.
const xsLogLength = (page: any) =>
  page.evaluate(() => ((window as any)._xsLogs ?? []).length as number);

const nativeTraces = (page: any, kind: string, from: number) =>
  page.evaluate(
    ({ kind, from }: { kind: string; from: number }) =>
      ((window as any)._xsLogs ?? [])
        .slice(from)
        .map((entry: any) =>
          JSON.parse(
            JSON.stringify(entry, (key, value) => (key === "nativeEvent" ? undefined : value)),
          ),
        )
        .filter((entry: any) => entry.kind === kind && entry.componentType === "EChart")
        .map((entry: any) => ({ kind: entry.kind, componentType: entry.componentType })),
    { kind, from },
  );

test("onDatazoom fires with tracing off (#3977)", async ({ initTestBed, page }) => {
  const { testStateDriver } = await initTestBed(
    zoomMarkup("zoomOff", "(e) => testState = e.start"),
    EXT,
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  await page.getByTestId("zoom").click();
  await expect.poll(testStateDriver.testState).toBe(20);
});

test("onLegendselectchanged fires with tracing off (#3977)", async ({ initTestBed, page }) => {
  const { testStateDriver } = await initTestBed(
    `
<App>
  <EChart id="legendOff" testId="chart" height="300px" width="400px"
    option="{${LEGEND_OPTION}}" onLegendselectchanged="(e) => testState = e.name" />
  <Button testId="toggle" label="Toggle"
    onClick="legendOff.getEchartsInstance().dispatchAction({ type: 'legendToggleSelect', name: 'a' })" />
</App>`,
    EXT,
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  await page.getByTestId("toggle").click();
  await expect.poll(testStateDriver.testState).toBe("a");
});

test("with xsVerbose the handler fires once and the chart has one native:datazoom trace", async ({
  initTestBed,
  page,
}) => {
  const { testStateDriver } = await initTestBed(
    zoomMarkup("zoomVerbose", "testState = (testState || 0) + 1"),
    { ...EXT, xmluiConfig: { xsVerbose: true } },
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  const from = await xsLogLength(page);
  await page.getByTestId("zoom").click();
  await expect.poll(testStateDriver.testState).toBe(1);
  await expect.poll(() => nativeTraces(page, "native:datazoom", from)).toEqual([
    { kind: "native:datazoom", componentType: "EChart" },
  ]);
  expect(await testStateDriver.testState()).toBe(1);
});

test("without xsVerbose the always-on callback leaves no trace", async ({ initTestBed, page }) => {
  const { testStateDriver } = await initTestBed(
    zoomMarkup("zoomNoTrace", "(e) => testState = e.start"),
    EXT,
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  // Tracing off: this page load never creates the buffer. If a prior verbose test in the
  // worker left one behind (the reinit fast path skips navigation), nothing lands in it.
  const from = await xsLogLength(page);
  await page.getByTestId("zoom").click();
  await expect.poll(testStateDriver.testState).toBe(20);
  expect(await nativeTraces(page, "native:datazoom", from)).toEqual([]);
});
