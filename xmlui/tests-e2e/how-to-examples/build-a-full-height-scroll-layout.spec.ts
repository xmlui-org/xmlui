import * as path from "path";
import { fileURLToPath } from "url";
import { expect, test } from "../../src/testing/fixtures";
import { getExampleSource, extractXmluiExample } from "../../src/testing/website-example-utils";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const markdown = getExampleSource(
  path.join(__dirname, "../../../website/content/docs/pages/howto/build-a-full-height-scroll-layout.md"),
);

test.describe(`Fixed header + footer, scrolling body`, { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(markdown, `Fixed header + footer, scrolling body`);

  test("renders the documented example", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    await expect(page.locator("body")).toBeVisible();
    const list = page.getByText("Row 0", { exact: true });
    await expect(list).toBeVisible();
    const scrolled = await list.evaluate((el) => {
      let node: HTMLElement | null = el.parentElement;
      while (node && !(node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY !== "visible")) {
        node = node.parentElement;
      }
      if (!node) return -1;
      node.scrollTop = 300;
      return node.scrollTop;
    });
    expect(scrolled).toBeGreaterThan(0);
  });
});

test.describe(`Routed: fixed heading, scrolling body`, { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(
    markdown,
    `Routed: fixed heading, scrolling body`,
  );
  // #3706 / #3975: the Page carries no sizing of its own; the layout bounds it. Before the
  // fix the Page root grew to its content (4362.75 px in a 720 px viewport) and nothing scrolled.
  test("the body scrolls inside a bounded Page", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    const row0 = page.getByText("Row 0", { exact: true });
    await expect(row0).toBeVisible();
    await expect(page.getByText("Row 99", { exact: true })).not.toBeInViewport();

    const pageRoot = page.locator(".xmlui-page-root");
    const rootBox = await pageRoot.boundingBox();
    const viewport = page.viewportSize();
    expect(rootBox!.height).toBeLessThanOrEqual(viewport!.height);

    const heading = page.getByRole("heading", { name: "Pinned heading" });
    const before = (await heading.boundingBox())!.y;

    const result = await row0.evaluate((el) => {
      let node: HTMLElement | null = el.parentElement;
      while (node && getComputedStyle(node).overflowY !== "auto") {
        node = node.parentElement;
      }
      if (!node) return null;
      const scrollable = node.scrollHeight > node.clientHeight;
      node.scrollTop = 300;
      return { scrollable, scrollTop: node.scrollTop };
    });
    expect(result).not.toBeNull();
    expect(result!.scrollable).toBe(true);
    expect(result!.scrollTop).toBeGreaterThan(0);

    await expect(heading).toBeInViewport();
    expect((await heading.boundingBox())!.y).toBe(before);
  });
});
