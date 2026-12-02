import * as path from "path";
import { fileURLToPath } from "url";
import { expect, test } from "../../src/testing/fixtures";
import { getExampleSource, extractXmluiExample } from "../../src/testing/website-example-utils";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const markdown = getExampleSource(
  path.join(__dirname, "../../../website/content/docs/pages/howto/keep-a-star-sized-element-from-collapsing.md"),
);

const width = async (page: any, id: string): Promise<number> => {
  const box = await page.getByTestId(id).first().evaluate((el: HTMLElement) => el.getBoundingClientRect().width);
  return box;
};

test.describe(`Flexible input beside a fixed button column`, { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(markdown, `Flexible input beside a fixed button column`);

  test("renders the documented example", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    await expect(page.locator("body")).toBeVisible();
  });
});

test.describe(`Which widthless sibling squeezes the star`, { tag: "@website" }, () => {
  const { app, components, apiInterceptor } = extractXmluiExample(markdown, `Which widthless sibling squeezes the star`);

  test("a widthless VStack expands and squeezes the star", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    const star = await width(page, "star-vstack");
    const column = await width(page, "sib-vstack");
    expect(column).toBeGreaterThan(star * 5);
    expect(star).toBeLessThan(60);
  });

  test("a widthless HStack hugs its content and the star keeps the row", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    const star = await width(page, "star-hstack");
    const row = await width(page, "sib-hstack");
    expect(row).toBeLessThan(40);
    expect(star).toBeGreaterThan(300);
  });

  test("a VStack with fit-content hugs and the star keeps the row", async ({ initTestBed, page }) => {
    await initTestBed(app, { components, apiInterceptor });
    const star = await width(page, "star-fit");
    const column = await width(page, "sib-fit");
    expect(column).toBeLessThan(40);
    expect(star).toBeGreaterThan(300);
  });
});

test.describe(`Measurements behind the linked how-to pages`, { tag: "@website" }, () => {
  test("a widthless VStack beside a star-sized TextBox expands; 8rem and fit-content do not", async ({ initTestBed, page }) => {
    await initTestBed(`
<App>
  <VStack width="800px">
    <HStack width="100%"><TextBox testId="q1" width="*" /><VStack testId="c1" itemWidth="fit-content"><Button label="Send" /><Button label="Skip" /></VStack></HStack>
    <HStack width="100%"><TextBox testId="q2" width="*" /><VStack testId="c2" width="8rem" itemWidth="fit-content"><Button label="Send" /><Button label="Skip" /></VStack></HStack>
    <HStack width="100%"><TextBox testId="q3" width="*" /><VStack testId="c3" width="fit-content" itemWidth="fit-content"><Button label="Send" /><Button label="Skip" /></VStack></HStack>
  </VStack>
</App>`);
    expect(await width(page, "q1")).toBeLessThan(60);
    expect(await width(page, "c1")).toBeGreaterThan(700);
    expect(await width(page, "c2")).toBeCloseTo(128, 0);
    expect(await width(page, "q2")).toBeGreaterThan(600);
    expect(await width(page, "c3")).toBeLessThan(100);
    expect(await width(page, "q3")).toBeGreaterThan(600);
  });

  test("in an HStack a widthless TextBox fills the row; Text, Button and a nested HStack hug", async ({ initTestBed, page }) => {
    await initTestBed(`
<App>
  <VStack width="800px">
    <HStack width="100%"><TextBox testId="a" /><TextBox testId="b" /></HStack>
    <HStack width="100%"><Text testId="t" value="Hi" /><Button testId="btn" label="Send" /><HStack testId="h"><Text value="Hi" /></HStack></HStack>
  </VStack>
</App>`);
    expect(await width(page, "a")).toBeGreaterThan(780);
    const b = await page.getByTestId("b").first().evaluate((el: HTMLElement) => el.getBoundingClientRect().left);
    expect(b).toBeGreaterThan(800);
    expect(await width(page, "t")).toBeLessThan(40);
    expect(await width(page, "btn")).toBeLessThan(100);
    expect(await width(page, "h")).toBeLessThan(40);
  });

  test("in a wrapping HStack widthless Text, Badge, Button, HStack and VStack hug", async ({ initTestBed, page }) => {
    await initTestBed(`
<App>
  <HStack width="400px" wrapContent>
    <Text testId="w-text" value="Hi" />
    <HStack testId="w-hstack"><Text value="Hi" /></HStack>
    <VStack testId="w-vstack"><Text value="Hi" /></VStack>
    <Badge testId="w-badge" value="b" />
    <Button testId="w-btn" label="Send" />
  </HStack>
</App>`);
    for (const id of ["w-text", "w-hstack", "w-vstack", "w-badge"]) {
      expect(await width(page, id)).toBeLessThan(40);
    }
    expect(await width(page, "w-btn")).toBeLessThan(100);
  });
});
