// Reproduction for #3971: giving a sibling `Switch` an `id` inside a user-defined component
// reportedly makes every click into a `TextArea` in a `List` row behave as a first click,
// as if the component's own `var.`s had been reset. Three variants separate the hypotheses
// (remount, in-place reset, stale handler reads, registration vs. row-scope reference).
import type { Page } from "@playwright/test";
import { expect, test } from "../src/testing/fixtures";

function pod(opts: { withId: boolean; referenceId: boolean }) {
  const idAttr = opts.withId ? `id="s"` : "";
  const buttonClick = opts.referenceId ? "s.setValue(false)" : "tagMode = false";
  return `
    <Component name="Pod" var.jumped="{false}" var.currentPara="{-1}" var.tagMode="{false}"
               var.bornAt="{Date.now()}">
      <Text testId="jumped">{jumped}</Text>
      <Text testId="current">{currentPara}</Text>
      <Text testId="bornAt">{bornAt}</Text>
      <Button testId="arrive" label="arrive" onClick="currentPara = 1; jumped = true" />
      <Switch ${idAttr} initialValue="{false}" onDidChange="(v) => { tagMode = v; }" />
      <List data="{[{key: 0, para: 0}, {key: 1, para: 1}, {key: 2, para: 2}]}" idKey="key"
            dataRefreshMode="preserve-state">
        <VStack var.editReady="{false}" var.skipNext="{false}">
          <TextArea testId="box-{$item.para}" readOnly="{!editReady}" initialValue="row {$item.para}"
            onGotFocus="const fresh = currentPara !== $item.para; if (fresh) currentPara = $item.para; editReady = !fresh; skipNext = fresh;"
            onSelectionDidChange="if (!editReady) { if (skipNext) { skipNext = false; return; } editReady = true; }"
            onLostFocus="editReady = false" />
          <HStack when="{tagMode &amp;&amp; currentPara === $item.para}">
            <Button label="Edit text" onClick="${buttonClick}" />
          </HStack>
        </VStack>
      </List>
    </Component>
  `;
}

function textarea(page: Page, para: number) {
  return page.getByTestId(`box-${para}`).locator("xpath=descendant-or-self::textarea");
}

async function runScenario(
  page: Page,
  initTestBed: (source: string, description?: any) => Promise<any>,
  opts: { withId: boolean; referenceId: boolean },
) {
  await initTestBed(`<Pod />`, { components: [pod(opts)] });
  const jumped = page.getByTestId("jumped");
  const current = page.getByTestId("current");

  await page.getByTestId("arrive").click();
  await expect(jumped).toHaveText("true");
  await expect(current).toHaveText("1");
  const bornAt = await page.getByTestId("bornAt").textContent();

  async function clickRow(para: number) {
    await textarea(page, para).click();
    await expect(current).toHaveText(String(para));
    await expect(jumped).toHaveText("true");
    await expect(page.getByTestId("bornAt")).toHaveText(bornAt!);
  }

  await clickRow(0);
  await clickRow(2);
  await clickRow(0);
  // The first click on a row only moves `currentPara`; a second click on the same row must make
  // it editable. In the report, every click behaved as a first click.
  // (A click at a different caret position, so the selection actually changes.)
  await textarea(page, 0).click({ position: { x: 8, y: 8 } });
  await expect(page.getByTestId("jumped")).toHaveText("true");
  await expect(page.getByTestId("current")).toHaveText("0");
  await expect(textarea(page, 0)).not.toHaveAttribute("readonly");
}

test.describe("user-defined component vars with an id on a sibling (#3971)", () => {
  test("1. as reported: id on the Switch, row Button calls s.setValue(false)", async ({
    page,
    initTestBed,
  }) => {
    await runScenario(page, initTestBed, { withId: true, referenceId: true });
  });

  test("2. control: no id, row Button sets tagMode directly", async ({ page, initTestBed }) => {
    await runScenario(page, initTestBed, { withId: false, referenceId: false });
  });

  test("3. id on the Switch, no reference to it from the rows", async ({ page, initTestBed }) => {
    await runScenario(page, initTestBed, { withId: true, referenceId: false });
  });
});
