import * as path from "path";
import { fileURLToPath } from "url";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../../src/testing/fixtures";
import { getExampleSource, extractXmluiExample } from "../../src/testing/website-example-utils";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const markdown = getExampleSource(
  path.join(__dirname, "../../../website/content/docs/pages/howto/make-a-long-tooltip-wrap.md"),
);

type Box = { x: number; y: number; width: number; height: number };

async function hoverButton(page: Page, name: string): Promise<Locator> {
  const button = page.getByRole("button", { name, exact: true });
  await button.scrollIntoViewIfNeeded();
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  if (!box) {
    throw new Error(`Button "${name}" has no bounding box`);
  }
  await page.mouse.move(0, 0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // The visible Radix content; getByRole("tooltip") would match its 1px hidden copy.
  const popup = page.locator("[data-tooltip-container]");
  await expect(popup).toBeVisible({ timeout: 10000 });
  return popup;
}

async function measure(popup: Locator): Promise<{ box: Box; text: string; fontSize: number }> {
  const box = await popup.boundingBox();
  if (!box) {
    throw new Error("Tooltip popup has no bounding box");
  }
  const text = await popup.evaluate((el) => (el as HTMLElement).innerText);
  const fontSize = await popup.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  return { box, text, fontSize };
}

test.describe("The same sentence, unwrapped and wrapped", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "The same sentence, unwrapped and wrapped",
  );

  test("the templated tooltip is narrower and taller than tooltipMarkdown", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(app, { components, apiInterceptor });

    const first = await hoverButton(page, "tooltipMarkdown");
    await expect(first.locator("p").first()).toBeVisible();
    const unwrapped = await measure(first);

    // Start from a fresh page so the first popup is gone before the second is measured.
    await initTestBed(app, { components, apiInterceptor });
    const second = await hoverButton(page, "tooltipTemplate");
    await expect(second.locator("p").first()).toBeVisible();
    const wrapped = await measure(second);

    expect(wrapped.text.trim()).toBe(unwrapped.text.trim());
    expect(wrapped.box.width).toBeLessThan(unwrapped.box.width * 0.6);
    expect(wrapped.box.height).toBeGreaterThan(unwrapped.box.height * 1.3);
  });
});

test.describe("maxWidth on the Tooltip", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "maxWidth on the Tooltip",
  );

  test("maxWidth caps the popup and the text wraps", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    const popup = await hoverButton(page, "Tooltip with maxWidth");
    const { box, fontSize } = await measure(popup);
    // 36ch is 36 times the width of "0", which is at most about 0.7em; compare against 36em.
    expect(box.width).toBeLessThan(36 * fontSize);
    expect(box.height).toBeGreaterThanOrEqual(fontSize * 2);
  });
});

test.describe("A computed tooltip that wraps", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "A computed tooltip that wraps",
  );

  test("renders a title, paragraphs and code within the width cap", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(app, { components, apiInterceptor });
    const popup = await hoverButton(page, "Rename the worklist route");
    // Radix keeps a hidden copy of the content for screen readers inside the container,
    // so each element appears twice; compare the first copy.
    await expect(popup.locator("p").first()).toHaveText("Rename the worklist route");
    await expect(popup.locator("p").nth(1)).toContainText("Applies to");
    await expect(popup.locator("strong").first()).toHaveText("Rename the worklist route");
    await expect(popup.locator("code")).toHaveText([
      "app/Main.xmlui",
      "server/routes/worklist.ts",
      "server/routes/index.ts",
      "app/Main.xmlui",
      "server/routes/worklist.ts",
      "server/routes/index.ts",
    ]);
    const { box, fontSize } = await measure(popup);
    expect(box.width).toBeLessThan(40 * fontSize);
  });
});

test.describe("A star-width trigger inside a Tooltip", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "A star-width trigger inside a Tooltip",
  );

  test("the trigger still fills the row and the popup wraps", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    const fixed = page.getByRole("button", { name: "Fixed", exact: true });
    const fills = page.getByRole("button", { name: "Fills the rest", exact: true });
    const fixedBox = await fixed.boundingBox();
    const fillsBox = await fills.boundingBox();
    if (!fixedBox || !fillsBox) {
      throw new Error("Buttons have no bounding box");
    }
    expect(fillsBox.width).toBeGreaterThan(fixedBox.width);

    const row = fixed.locator("xpath=..");
    const rowBox = await row.boundingBox();
    if (!rowBox) {
      throw new Error("Row has no bounding box");
    }
    const rowPaddingRight = await row.evaluate((el) =>
      parseFloat(getComputedStyle(el).paddingRight),
    );
    const rowRight = rowBox.x + rowBox.width - rowPaddingRight;
    expect(Math.abs(fillsBox.x + fillsBox.width - rowRight)).toBeLessThan(2);

    const popup = await hoverButton(page, "Fills the rest");
    const { box, fontSize } = await measure(popup);
    expect(box.width).toBeLessThan(30 * fontSize);
    expect(box.height).toBeGreaterThanOrEqual(fontSize * 2);
  });
});
