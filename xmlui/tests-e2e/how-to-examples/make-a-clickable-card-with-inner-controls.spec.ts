import * as path from "path";
import { fileURLToPath } from "url";
import { expect, test } from "../../src/testing/fixtures";
import { getExampleSource, extractXmluiExample } from "../../src/testing/website-example-utils";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const markdown = getExampleSource(
  path.join(
    __dirname,
    "../../../website/content/docs/pages/howto/make-a-clickable-card-with-inner-controls.md",
  ),
);

test.describe("Button inside a clickable Card", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "Button inside a clickable Card",
  );

  test("a click on the Button fires only the Button handler", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    await page.getByTestId("inner-button").click();
    await expect(page.getByTestId("counts")).toHaveText("Card clicks: 0, button clicks: 1");
  });

  test("a click on the Card body fires only the Card handler", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    await page.getByText("Click the card body").click();
    await expect(page.getByTestId("counts")).toHaveText("Card clicks: 1, button clicks: 0");
  });
});

test.describe("Button with bubbleEvents", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "Button with bubbleEvents",
  );

  test("a click on the Button fires both handlers", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    await page.getByTestId("bubbling-button").click();
    await expect(page.getByTestId("counts")).toHaveText("Card clicks: 1, button clicks: 1");
  });
});

test.describe("Link with only to", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(markdown, "Link with only to");

  test("a click on the Link fires the Card handler and navigates", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(app, { components, apiInterceptor });
    await page.getByTestId("to-link").click();
    await expect(page.getByTestId("details")).toHaveText("Details page. Card clicks: 1");
  });
});

test.describe("Link with onClick and navigate", { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    "Link with onClick and navigate",
  );

  test("a click on the Link navigates without firing the Card handler", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(app, { components, apiInterceptor });
    await page.getByTestId("nav-link").click();
    await expect(page.getByTestId("details")).toHaveText("Details page. Card clicks: 0");
  });
});
