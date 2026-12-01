import { expect, test } from "xmlui/testing";

const EXT = { extensionIds: "xmlui-echart" };

const BASIC_OPTION = `var option = { series: [{ type: 'bar', data: [1, 2, 3] }] };`;
const EMPTY_OPTION = `var option = {};`;

test("EChart renders and attaches to the DOM", async ({ initTestBed, page }) => {
  await initTestBed(`<EChart testId="chart" option="{option}" />`, {
    ...EXT,
    mainXs: BASIC_OPTION,
  });
  await expect(page.getByTestId("chart")).toBeAttached();
  // Wait for ECharts to initialise and render the canvas element
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
});

test("EChart renders a canvas element by default", async ({ initTestBed, page }) => {
  await initTestBed(`<EChart testId="chart" option="{option}" />`, {
    ...EXT,
    mainXs: BASIC_OPTION,
  });
  const chart = page.getByTestId("chart");
  await expect(chart).toBeAttached();
  // ECharts renders into a nested div managed by echarts-for-react
  await expect(chart.locator("div").first()).toBeAttached();
});

test("EChart renders with svg renderer prop accepted", async ({ initTestBed, page }) => {
  await initTestBed(`<EChart testId="chart" renderer="svg" option="{option}" />`, {
    ...EXT,
    mainXs: BASIC_OPTION,
  });
  await expect(page.getByTestId("chart")).toBeAttached();
});

test("EChart applies custom width", async ({ initTestBed, page }) => {
  await initTestBed(`<EChart testId="chart" width="300px" option="{option}" />`, {
    ...EXT,
    mainXs: EMPTY_OPTION,
  });
  await expect(page.getByTestId("chart")).toHaveCSS("width", "300px");
});

test("EChart applies custom height", async ({ initTestBed, page }) => {
  await initTestBed(`<EChart testId="chart" height="200px" option="{option}" />`, {
    ...EXT,
    mainXs: EMPTY_OPTION,
  });
  await expect(page.getByTestId("chart")).toHaveCSS("height", "200px");
});

// --- #3674: a callback with a statement body inside `option` (e.g. a tooltip formatter)
// --- must reach ECharts as a function, not be re-parsed as a `{...}` template.
const formatterMarkup = (formatter: string) => `
<App var.out="">
  <EChart id="chart" testId="chart" height="300px" option="{{
    series: [{ type: 'treemap', data: [{ name: 'a', value: 1000 }, { name: 'b', value: 2000 }] }],
    tooltip: { formatter: ${formatter} }
  }}" />
  <Button testId="call" label="Call formatter"
    onClick="out = chart.getEchartsInstance().getOption().tooltip[0].formatter({ name: 'a', value: 1500 })" />
  <Text testId="out" value="{out}" />
</App>`;

for (const [name, formatter] of [
  ["a function with a statement body", "function(p) { return p.name + ': ' + (p.value / 1000).toFixed(1) + ' MB'; }"],
  ["an arrow with a block body", "(p) => { return p.name + ': ' + (p.value / 1000).toFixed(1) + ' MB'; }"],
  ["an arrow with an expression body", "(p) => p.name + ': ' + (p.value / 1000).toFixed(1) + ' MB'"],
]) {
  test(`EChart option formatter works as ${name} (#3674)`, async ({ initTestBed, page }) => {
    await initTestBed(formatterMarkup(formatter), EXT);
    await expect(page.getByText("component problems")).toHaveCount(0);
    await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
    await page.getByTestId("call").click();
    await expect(page.getByTestId("out")).toHaveText("a: 1.5 MB");
  });
}

// --- #3976: declared element events (`onClick`, `onDblclick`, `onMouseover`, `onMouseout`)
// --- reach markup with a trimmed plain payload, with tracing off. `trigger` is zrender's
// --- `Eventful.trigger` on the chart instance, so the bound listener runs with the given
// --- object and the test is deterministic.
const BAR_OPTION = `{
  animation: false,
  xAxis: { type: 'category', data: ['a', 'b', 'c'] },
  yAxis: {},
  series: [{ name: 's', type: 'bar', data: [1, 2, 3] }]
}`;

const RAW_CLICK = `{ componentType: 'series', componentSubType: 'bar', componentIndex: 0,
  seriesType: 'bar', seriesIndex: 0, seriesName: 's', name: 'b', dataIndex: 1, value: 2, data: 2,
  color: '#000', $vars: ['x'], event: { target: {} } }`;

const elementEventMarkup = (eventAttr: string, triggerName: string, payload: string) => `
<App>
  <EChart id="chart" testId="chart" height="300px" width="400px"
    option="{${BAR_OPTION}}" ${eventAttr} />
  <Button testId="fire" label="Fire"
    onClick="chart.getEchartsInstance().trigger('${triggerName}', ${payload})" />
</App>`;

test("onClick receives the trimmed payload (#3976)", async ({ initTestBed, page }) => {
  const { testStateDriver } = await initTestBed(
    elementEventMarkup(`onClick="(e) => testState = e"`, "click", RAW_CLICK),
    EXT,
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  await page.getByTestId("fire").click();
  await expect.poll(testStateDriver.testState).toEqual({
    componentType: "series",
    componentSubType: "bar",
    componentIndex: 0,
    seriesType: "bar",
    seriesIndex: 0,
    seriesName: "s",
    name: "b",
    dataIndex: 1,
    value: 2,
    data: 2,
    color: "#000",
  });
  const received = await testStateDriver.testState();
  expect(received).not.toHaveProperty("event");
  expect(received).not.toHaveProperty("$vars");
});

test("a real click on a bar reaches onClick (#3976)", async ({ initTestBed, page }) => {
  const { testStateDriver } = await initTestBed(
    `
<App var.px="{null}">
  <EChart id="chart" testId="chart" height="300px" width="400px"
    option="{${BAR_OPTION}}" onClick="(e) => testState = e.name + ':' + e.dataIndex" />
  <Button testId="locate" label="Locate"
    onClick="px = chart.getEchartsInstance().convertToPixel({ seriesIndex: 0 }, [1, 1])" />
  <Text testId="px" value="{px ? px.join(',') : ''}" />
</App>`,
    EXT,
  );
  const canvas = page.getByTestId("chart").locator("canvas").first();
  await expect(canvas).toBeAttached();
  await page.getByTestId("locate").click();
  await expect(page.getByTestId("px")).not.toHaveText("");
  const [px, py] = (await page.getByTestId("px").textContent())!.split(",").map(Number);
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + px, box.y + py);
  await expect.poll(testStateDriver.testState).toBe("b:1");
});

test("onMouseover fires with the point (#3976)", async ({ initTestBed, page }) => {
  const { testStateDriver } = await initTestBed(
    elementEventMarkup(
      `onMouseover="(e) => testState = e.dataIndex"`,
      "mouseover",
      `{ componentType: 'series', seriesIndex: 0, seriesName: 's', name: 'c', dataIndex: 2, value: 3 }`,
    ),
    EXT,
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  await page.getByTestId("fire").click();
  await expect.poll(testStateDriver.testState).toBe(2);
});

test("with xsVerbose the onClick handler runs once and the trace has one native:click (#3976)", async ({
  initTestBed,
  page,
}) => {
  const { testStateDriver } = await initTestBed(
    elementEventMarkup(`onClick="testState = (testState || 0) + 1"`, "click", RAW_CLICK),
    { ...EXT, xmluiConfig: { xsVerbose: true } },
  );
  await expect(page.getByTestId("chart").locator("canvas, div").first()).toBeAttached();
  // _xsLogs can outlive a test within a worker: read only entries pushed after this point.
  const from = await page.evaluate(() => ((window as any)._xsLogs ?? []).length as number);
  await page.getByTestId("fire").click();
  await expect.poll(testStateDriver.testState).toBe(1);
  const nativeClicks = () =>
    page.evaluate(
      (start: number) =>
        ((window as any)._xsLogs ?? [])
          .slice(start)
          .filter((entry: any) => entry.kind === "native:click" && entry.componentType === "EChart")
          .map((entry: any) => entry.kind),
      from,
    );
  await expect.poll(nativeClicks).toEqual(["native:click"]);
  expect(await testStateDriver.testState()).toBe(1);
});
