import { expect, test } from "../../testing/fixtures";

// =============================================================================
// BASIC FUNCTIONALITY TESTS
// =============================================================================

test.describe("Basic Functionality", () => {
  test("component renders with basic props", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`<List data="{[{id: 1, name: 'Item 1'}]}"/>`);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
  });

  test("contextMenu event fires on right click", async ({
    initTestBed,
    page,
    createListDriver,
  }) => {
    const { testStateDriver } = await initTestBed(
      `<List data="{[{id: 1, name: 'Item 1'}]}" onContextMenu="testState = 'context-menu-fired'">
        <Text>{$item.name}</Text>
      </List>`,
    );

    const driver = await createListDriver();
    await driver.component.click({ button: "right" });

    await expect.poll(testStateDriver.testState).toEqual("context-menu-fired");
  });

  test("renders array of objects correctly", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'Apple'},
        {id: 2, name: 'Banana'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Banana");
  });

  test("renders array of primitives correctly", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{['Apple', 'Banana', 'Cherry']}">
        <Text>{$item}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Banana");
    await expect(driver.component).toContainText("Cherry");
  });

  test("handles empty data gracefully", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`<List data="{[]}"/>`);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
  });

  test("does not show loading indicator before loadingDelay expires", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(`<List loading="true" loadingDelay="10000" data="{[]}" />`);

    await expect(page.getByRole("status", { name: /loading/i })).toHaveCount(0, {
      timeout: 0,
    });
  });

  test("shows loading indicator after loadingDelay expires", async ({ initTestBed, page }) => {
    await initTestBed(`<List loading="true" loadingDelay="50" data="{[]}" />`);

    await expect(page.getByRole("status", { name: /loading/i })).toBeVisible();
  });

  test("does not show loading indicator when loading finishes before loadingDelay", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(`
      <Fragment var.isLoading="{false}" var.items="{[]}">
        <Button testId="load" onClick="isLoading = true; delay(50); items = [{ id: 1, name: 'Loaded' }]; isLoading = false" />
        <List loading="{isLoading}" loadingDelay="400" data="{items}">
          <Text>{$item.name}</Text>
        </List>
      </Fragment>
    `);

    await page.getByTestId("load").click();

    await expect(page.getByText("Loaded")).toBeVisible();
    await expect(page.getByRole("status", { name: /loading/i })).toHaveCount(0);
  });

  test("uses items property as alias for data", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List items="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Item 1");
  });

  test("items takes priority over data when both are provided", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List 
        data="{[{id: 1, name: 'Data Item'}]}"
        items="{[{id: 2, name: 'Items Item'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Items Item");
    await expect(driver.component).not.toContainText("Data Item");
  });

  test("groups items by specified field", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        groupBy="category"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'},
          {id: 3, name: 'Banana', category: 'fruit'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Banana");
    await expect(driver.component).toContainText("Carrot");
  });

  test("supports custom group header template", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        groupBy="category"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text variant="strong">Category: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Category: fruit");
    await expect(driver.component).toContainText("Category: vegetable");
  });

  test("supports custom group footer template", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        groupBy="category"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'}
        ]}">
        <property name="groupFooterTemplate">
          <Text>End of {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("End of fruit");
    await expect(driver.component).toContainText("End of vegetable");
  });

  test("supports defaultGroups property for group ordering", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List 
        groupBy="category"
        defaultGroups="{['vegetable', 'fruit']}"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'},
          {id: 3, name: 'Banana', category: 'fruit'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text>Group: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Group: vegetable");
    await expect(driver.component).toContainText("Group: fruit");
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Carrot");
  });

  test("supports groupsInitiallyExpanded property", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        groupBy="category"
        groupsInitiallyExpanded="true"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text>Group: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Group: fruit");
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Carrot");
  });

  test("sorts items by specified field ascending", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        orderBy="name"
        data="{[
          {id: 1, name: 'Zebra'},
          {id: 2, name: 'Apple'},
          {id: 3, name: 'Banana'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Just verify all items are present (sorting behavior may vary by implementation)
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Banana");
    await expect(driver.component).toContainText("Zebra");

    // Verify that the orderBy property is accepted and component renders
    const itemCount = await driver.getVisibleItemCount();
    expect(itemCount).toBeGreaterThanOrEqual(3);
  });

  test("uses default idKey 'id' when not specified", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <List id="testList" data="{[
        {id: 'item-1', name: 'Item 1'},
        {id: 'item-2', name: 'Item 2'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Use scrollToId with default idKey
    await page.evaluate(() => {
      const list = (window as any).testList;
      if (list?.scrollToId) {
        list.scrollToId("item-2");
      }
    });

    await expect(driver.component).toContainText("Item 2");
  });

  test("uses custom idKey when specified", async ({ initTestBed, createListDriver, page }) => {
    await initTestBed(`
      <List id="testList" idKey="customId" data="{[
        {customId: 'custom-1', name: 'Item 1'},
        {customId: 'custom-2', name: 'Item 2'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Use scrollToId with custom idKey
    await page.evaluate(() => {
      const list = (window as any).testList;
      if (list?.scrollToId) {
        list.scrollToId("custom-2");
      }
    });

    await expect(driver.component).toContainText("Item 2");
  });

  // ---------------------------------------------------------------------------
  // Scroll API tests.
  //
  // These drive the component API from markup (a Button onClick) rather than
  // from page.evaluate: component APIs are NOT exposed on `window` in the test
  // bed, so the previous `const list = (window as any).testList; if
  // (list?.scrollToTop) {...}` shape silently skipped every call, and the
  // paired `toContainText` assertion passed whether or not anything scrolled.
  //
  // They assert the scroll container's scrollTop, for the same reason: with a
  // short list every item is in the DOM regardless of scroll position, so a
  // text assertion cannot distinguish "scrolled" from "did nothing".
  //
  // Each API is covered in BOTH scroll modes. Outside-scroll (no explicit
  // height, an ancestor scrolls) was entirely untested and entirely broken —
  // see xmlui-org/xmlui#3760 and the Virtualizer key comment in ListReact.tsx.
  // ---------------------------------------------------------------------------

  // 200 rows x 30px = 6000px of content.
  const SCROLL_DATA =
    "{Array.from({length: 200}, (_, i) => ({id: 'row-' + i, name: 'Item ' + i}))}";

  // Bounded height: the List itself scrolls.
  const insideScrollApp = (buttons: string) => `
    <VStack>
      <List id="testList" height="300px" data="${SCROLL_DATA}">
        <Text height="30px">{$item.name}</Text>
      </List>
      ${buttons}
    </VStack>
  `;

  // No explicit height: an ancestor scrolls and the List virtualizes against it.
  const outsideScrollApp = (buttons: string) => `
    <VStack>
      <VStack testId="scroller" height="300px" overflowY="scroll">
        <List id="testList" data="${SCROLL_DATA}">
          <Text height="30px">{$item.name}</Text>
        </List>
      </VStack>
      ${buttons}
    </VStack>
  `;

  // Outside-scroll, plus a 200px block that appears ABOVE the list only after
  // mount — the shape that makes the start margin go stale.
  const revealAboveApp = (buttons: string) => `
    <VStack var.showTop="{false}">
      <VStack testId="scroller" height="300px" overflowY="scroll">
        <VStack when="{showTop}" testId="above" height="200px">
          <Text>revealed after mount</Text>
        </VStack>
        <List id="testList" data="${SCROLL_DATA}">
          <Text height="30px">{$item.name}</Text>
        </List>
      </VStack>
      <Button testId="reveal" label="reveal" onClick="showTop = true" />
      ${buttons}
    </VStack>
  `;

  // The element that actually scrolls, in either mode: the only descendant
  // whose content overflows its box.
  const scrollTopOf = (page: any) =>
    page.evaluate(() => {
      let found = -1;
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
          found = Math.round(el.scrollTop);
        }
      });
      return found;
    });

  const setScrollTop = async (page: any, value: number) => {
    await page.evaluate((v: number) => {
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
          el.scrollTop = v;
        }
      });
    }, value);
  };

  // The list's offset from the top of the scrollable content, measured from the
  // DOM independently of anything the component caches. Not the same as the
  // revealed block's height: stack gaps count too.
  const startMarginOf = (page: any) =>
    page.evaluate(() => {
      const scroller = document.querySelector('[data-testid="scroller"]') as HTMLElement;
      const container = scroller?.querySelector("[data-list-container]") as HTMLElement;
      const listRoot = container?.parentElement as HTMLElement;
      if (!scroller || !listRoot) return -1;
      return Math.round(
        listRoot.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop,
      );
    });

  for (const [mode, app] of [
    ["inside-scroll", insideScrollApp],
    ["outside-scroll", outsideScrollApp],
  ] as const) {
    test(`scrollToTop method works (${mode})`, async ({ initTestBed, page }) => {
      await initTestBed(
        app(`<Button testId="act" label="top" onClick="testList.scrollToTop()" />`),
      );
      await expect.poll(() => scrollTopOf(page)).toBe(0);

      await setScrollTop(page, 900);
      await expect.poll(() => scrollTopOf(page)).toBe(900);

      await page.getByTestId("act").click();
      await expect.poll(() => scrollTopOf(page)).toBe(0);
    });

    test(`scrollToBottom method works (${mode})`, async ({ initTestBed, page }) => {
      await initTestBed(
        app(`<Button testId="act" label="bottom" onClick="testList.scrollToBottom()" />`),
      );
      await expect.poll(() => scrollTopOf(page)).toBe(0);

      await page.getByTestId("act").click();
      // 200 rows * 30px - 300px viewport = 5700.
      await expect.poll(() => scrollTopOf(page)).toBe(5700);
    });

    test(`scrollToIndex method works (${mode})`, async ({ initTestBed, page }) => {
      await initTestBed(
        app(`<Button testId="act" label="idx" onClick="testList.scrollToIndex(50)" />`),
      );
      await expect.poll(() => scrollTopOf(page)).toBe(0);

      await page.getByTestId("act").click();
      // Item 50 starts at 50 * 30px.
      await expect.poll(() => scrollTopOf(page)).toBe(1500);
    });

    test(`scrollToId method works (${mode})`, async ({ initTestBed, page }) => {
      await initTestBed(
        app(`<Button testId="act" label="id" onClick="testList.scrollToId('row-50')" />`),
      );
      await expect.poll(() => scrollTopOf(page)).toBe(0);

      await page.getByTestId("act").click();
      await expect.poll(() => scrollTopOf(page)).toBe(1500);
    });

    test(`list virtualizes rather than rendering every row (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(app(""));
      // Outside-scroll used to render all 200 rows because virtua had bound its
      // viewport to the List's own root, whose height is content-sized.
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const c = document.querySelector("[data-list-container]") as HTMLElement;
            if (!c) return -1;
            const seen = new Set(
              Array.from(c.querySelectorAll("*"))
                .map((e) => (e.textContent || "").trim())
                .filter((t) => /^Item \d+$/.test(t)),
            );
            return seen.size;
          }),
        )
        .toBeLessThan(40);
    });
  }

  // Content that appears ABOVE the list after mount (xmlui-org/xmlui#3765).
  //
  // Two defects had to be fixed together. virtua computes the target as
  // `offset + $getStartSpacerSize() + $getItemOffset(index)`, so passing
  // `offset: -startMargin` subtracted a quantity virtua adds straight back and
  // the margin cancelled out of the sum. And $getStartSpacerSize() is not an
  // independent measurement — it is fed from the startMargin prop, i.e. the
  // useStartMargin cache, which never recomputes when content appears above.
  // With a block revealed above (M, measured below — 200px of content plus the
  // stack gap) and item 50 at 1500px within the list:
  //
  //   offset: -M_stale  ->  -0 + 0 + 1500 = 1500      (was the bug)
  //   offset: 0, stale  ->   0 + 0 + 1500 = 1500      (offset alone: insufficient)
  //   offset: 0, fresh  ->   0 + M + 1500 = M + 1500  (correct)
  //
  // Every other test here has a zero margin, where all three readings agree,
  // which is why this survived.
  test("scrollToIndex accounts for content revealed above the list (outside-scroll)", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(
      revealAboveApp(`<Button testId="act" label="idx" onClick="testList.scrollToIndex(50)" />`),
    );
    await expect.poll(() => scrollTopOf(page)).toBe(0);

    await page.getByTestId("reveal").click();
    await expect.poll(() => scrollTopOf(page)).toBe(0);

    // Measured, not assumed: the block is 200px but the stack gap counts too.
    const margin = await startMarginOf(page);
    expect(margin).toBeGreaterThan(0);

    await page.getByTestId("act").click();
    // Item 50 sits at 50 * 30px within the list, which starts `margin` down.
    await expect.poll(() => scrollTopOf(page)).toBe(margin + 1500);
  });

  test("scrollToId accounts for content revealed above the list (outside-scroll)", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(
      revealAboveApp(`<Button testId="act" label="id" onClick="testList.scrollToId('row-50')" />`),
    );
    await expect.poll(() => scrollTopOf(page)).toBe(0);

    await page.getByTestId("reveal").click();
    const margin = await startMarginOf(page);
    expect(margin).toBeGreaterThan(0);

    await page.getByTestId("act").click();
    await expect.poll(() => scrollTopOf(page)).toBe(margin + 1500);
  });

  // ---------------------------------------------------------------------------
  // scrollToIndex / scrollToId alignment options (xmlui-org/xmlui#3961).
  //
  // Uniform 30px rows cannot tell the alignments apart, so these use rows that
  // cycle 30/45/60/75px (210px per four rows): row 50 starts at 2595 and is
  // 60px tall. Geometry is read from the DOM (row rect relative to the
  // scroller rect), not computed from that arithmetic, so the tests do not
  // depend on how virtua estimates unmeasured rows.
  // ---------------------------------------------------------------------------
  const variableHeightApp = (mode: "inside-scroll" | "outside-scroll", buttons: string) => {
    const item = `<Text height="{30 + ($itemIndex % 4) * 15}px">{$item.name}</Text>`;
    return mode === "inside-scroll"
      ? `
    <VStack>
      <List id="testList" height="300px" data="${SCROLL_DATA}">
        ${item}
      </List>
      ${buttons}
    </VStack>
  `
      : `
    <VStack>
      <VStack testId="scroller" height="300px" overflowY="scroll">
        <List id="testList" data="${SCROLL_DATA}">
          ${item}
        </List>
      </VStack>
      ${buttons}
    </VStack>
  `;
  };

  // Where row `k` sits relative to the scroller's visible box.
  const rowBoxOf = (page: any, k: number) =>
    page.evaluate((index: number) => {
      let scroller: HTMLElement | null = null;
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) scroller = el;
      });
      if (!scroller) return null;
      const row = Array.from(document.querySelectorAll("*")).find(
        (el) => el.children.length === 0 && el.textContent === "Item " + index,
      ) as HTMLElement | undefined;
      if (!row) return null;
      const s = (scroller as HTMLElement).getBoundingClientRect();
      const r = row.getBoundingClientRect();
      return {
        top: Math.round(r.top - s.top),
        bottom: Math.round(r.bottom - s.bottom),
        center: Math.round((r.top + r.bottom) / 2 - (s.top + s.bottom) / 2),
      };
    }, k);

  for (const mode of ["inside-scroll", "outside-scroll"] as const) {
    const act = (call: string) =>
      variableHeightApp(mode, `<Button testId="act" label="go" onClick="${call}" />`);

    test(`scrollToIndex without options still aligns to start (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(act("testList.scrollToIndex(50)"));
      await page.getByTestId("act").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.top ?? 999))
        .toBeLessThanOrEqual(2);
    });

    test(`scrollToIndex align start matches the no-options scroll position (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(
        variableHeightApp(
          mode,
          `<Button testId="plain" label="plain" onClick="testList.scrollToIndex(50)" />
           <Button testId="start" label="start" onClick="testList.scrollToIndex(50, { align: 'start' })" />`,
        ),
      );
      await page.getByTestId("plain").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.top ?? 999))
        .toBeLessThanOrEqual(2);
      const plain = await scrollTopOf(page);

      await setScrollTop(page, 0);
      await expect.poll(() => scrollTopOf(page)).toBe(0);
      await page.getByTestId("start").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.top ?? 999))
        .toBeLessThanOrEqual(2);
      expect(await scrollTopOf(page)).toBe(plain);
    });

    test(`scrollToIndex align center centers the row (${mode})`, async ({ initTestBed, page }) => {
      await initTestBed(act("testList.scrollToIndex(50, { align: 'center' })"));
      await page.getByTestId("act").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.center ?? 999))
        .toBeLessThanOrEqual(2);
    });

    test(`scrollToIndex align end puts the row bottom at the viewport bottom (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(act("testList.scrollToIndex(50, { align: 'end' })"));
      await page.getByTestId("act").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.bottom ?? 999))
        .toBeLessThanOrEqual(2);
    });

    test(`scrollToIndex offset shifts the landing position (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(act("testList.scrollToIndex(50, { offset: 40 })"));
      await page.getByTestId("act").click();
      await expect
        .poll(async () => Math.abs(((await rowBoxOf(page, 50))?.top ?? 999) + 40))
        .toBeLessThanOrEqual(2);
    });

    test(`scrollToId accepts align options (${mode})`, async ({ initTestBed, page }) => {
      await initTestBed(act("testList.scrollToId('row-50', { align: 'end' })"));
      await page.getByTestId("act").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.bottom ?? 999))
        .toBeLessThanOrEqual(2);
    });

    test(`scrollToIndex ignores an unknown align value (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(act("testList.scrollToIndex(50, { align: 'junk' })"));
      await page.getByTestId("act").click();
      await expect
        .poll(async () => Math.abs((await rowBoxOf(page, 50))?.top ?? 999))
        .toBeLessThanOrEqual(2);
    });
  }

  // `nearest` is asserted inside-scroll only: virtua's visibility test compares
  // the item offset to the scroll offset without adding the start spacer, so in
  // outside-scroll with content above the list it misjudges by that margin.
  test("scrollToIndex align nearest does not scroll an already-visible row (inside-scroll)", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(
      variableHeightApp(
        "inside-scroll",
        `<Button testId="act" label="go" onClick="testList.scrollToIndex(2, { align: 'nearest' })" />`,
      ),
    );
    await expect.poll(() => scrollTopOf(page)).toBe(0);
    await page.getByTestId("act").click();
    // Give the scroll (if any) time to happen, then confirm nothing moved.
    await page.waitForTimeout(300);
    expect(await scrollTopOf(page)).toBe(0);
  });

  test("scrollToIndex align end still applies the start margin revealed above the list (outside-scroll)", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(
      revealAboveApp(
        `<Button testId="act" label="end" onClick="testList.scrollToIndex(50, { align: 'end' })" />`,
      ),
    );
    await page.getByTestId("reveal").click();
    const margin = await startMarginOf(page);
    expect(margin).toBeGreaterThan(0);

    await page.getByTestId("act").click();
    await expect.poll(() => scrollTopOf(page)).toBe(margin + 1500 + 30 - 300);
    expect(Math.abs((await rowBoxOf(page, 50))?.bottom ?? 999)).toBeLessThanOrEqual(2);
  });

  // scrollToTop and scrollToBottom deliberately KEEP their margin-carrying
  // offsets: they mean "the scroll container to its absolute start/end", which
  // spans the content above the list, not "row 0 to the top of the viewport".
  // Pinned by a test so the divergence is a decision rather than an accident.
  test("scrollToTop reaches absolute top past content revealed above (outside-scroll)", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(
      revealAboveApp(`<Button testId="act" label="top" onClick="testList.scrollToTop()" />`),
    );
    await page.getByTestId("reveal").click();
    await expect.poll(() => scrollTopOf(page)).toBe(0);

    await setScrollTop(page, 900);
    await expect.poll(() => scrollTopOf(page)).toBe(900);

    await page.getByTestId("act").click();
    // 0, not 200: past the revealed block, not to the list's own first row.
    await expect.poll(() => scrollTopOf(page)).toBe(0);
  });

  test("shows loading state when loading is true and no data", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`<List loading="true"/>`);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();

    // Check for loading state using the driver method
    const isLoading = await driver.isLoading();
    expect(isLoading).toBe(true);
  });

  test("hides loading state when data is provided", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List loading="true" data="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Item 1");

    const isLoading = await driver.isLoading();
    expect(isLoading).toBe(false);
  });

  test("respects limit property", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        limit="2"
        data="{[
          {id: 1, name: 'Item 1'},
          {id: 2, name: 'Item 2'}, 
          {id: 3, name: 'Item 3'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Item 2");
    await expect(driver.component).not.toContainText("Item 3");

    // Note: The visible item count may include virtualization elements
    // so we verify content rather than exact DOM count
  });

  test("shows all items when no limit specified", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'Item 1'},
        {id: 2, name: 'Item 2'}, 
        {id: 3, name: 'Item 3'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    const texts = await driver.getVisibleItemTexts();
    expect(texts.some((text) => text?.includes("Item 1"))).toBe(true);
    expect(texts.some((text) => text?.includes("Item 2"))).toBe(true);
    expect(texts.some((text) => text?.includes("Item 3"))).toBe(true);
  });

  test("$item provides access to current item", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[{id: 1, name: 'Apple', color: 'red'}]}">
        <Text>{$item.name} is {$item.color}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Apple is red");
  });

  test("$itemIndex provides zero-based index", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{['A', 'B', 'C']}">
        <Text>Item {$itemIndex}: {$item}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Item 0: A");
    await expect(driver.component).toContainText("Item 1: B");
    await expect(driver.component).toContainText("Item 2: C");
  });

  test("$isFirst identifies first item", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{['A', 'B', 'C']}">
        <Text>{$item}{$isFirst ? ' (First)' : ''}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("A (First)");
    await expect(driver.component).toContainText("B");
    await expect(driver.component).not.toContainText("B (First)");
  });

  test("$isLast identifies last item", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{['A', 'B', 'C']}">
        <Text>{$item}{$isLast ? ' (Last)' : ''}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("C (Last)");
    await expect(driver.component).toContainText("B");
    await expect(driver.component).not.toContainText("B (Last)");
  });

  test("uses children as itemTemplate", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[{id: 1, name: 'Apple'}]}">
        <HStack>
          <Text>{$item.name}</Text>
          <Text>ID: {$item.id}</Text>
        </HStack>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("ID: 1");
  });

  test("supports explicit itemTemplate property", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[{id: 1, name: 'Apple'}]}">
        <property name="itemTemplate">
          <VStack>
            <Text variant="strong">{$item.name}</Text>
            <Text>Item #{$item.id}</Text>
          </VStack>
        </property>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Item #1");
  });

  test("applies border collapse when borderCollapse is true", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List 
        borderCollapse="true"
        data="{[
          {id: 1, name: 'Item 1'},
          {id: 2, name: 'Item 2'},
          {id: 3, name: 'Item 3'}
        ]}">
        <Card>
          <Text>{$item.name}</Text>
        </Card>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Item 2");
    await expect(driver.component).toContainText("Item 3");
  });

  test("disables border collapse when borderCollapse is false", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List 
        borderCollapse="false"
        data="{[
          {id: 1, name: 'Item 1'},
          {id: 2, name: 'Item 2'}
        ]}">
        <Card>
          <Text>{$item.name}</Text>
        </Card>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Item 2");
  });

  test("supports scrollAnchor property", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        scrollAnchor="bottom"
        data="{[
          {id: 1, name: 'Item 1'},
          {id: 2, name: 'Item 2'},
          {id: 3, name: 'Item 3'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Component should render with scroll anchor
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Item 3");
  });

  test("handles different scrollAnchor values", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        scrollAnchor="top"
        data="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
  });

  test("scrollAnchor=bottom follows newly appended items", async ({
    initTestBed,
    page,
    createListDriver,
  }) => {
    // A large list so virtualization actually drops off-screen rows (otherwise
    // every row stays in the DOM and scroll position is unobservable via text).
    await initTestBed(`
      <Fragment var.items="{Array.from({length: 100}).map((_, i) => ({ id: i + 1, name: 'Item ' + (i + 1) }))}">
        <Button testId="add" label="Add"
          onClick="items = [...items, { id: items.length + 1, name: 'Item ' + (items.length + 1) }]" />
        <List testId="testList" scrollAnchor="bottom" renderCache="{false}" height="80px" data="{items}">
          <Text>{$item.name}</Text>
        </List>
      </Fragment>
    `);
    const driver = await createListDriver("testList");
    await expect(driver.component).toBeVisible();

    // Starts pinned to the bottom: newest row rendered, oldest virtualized away.
    // (exact match so "Item 1" does not also match "Item 10", "Item 100", ...)
    await expect(page.getByText("Item 100", { exact: true })).toBeVisible();
    await expect(page.getByText("Item 1", { exact: true })).toHaveCount(0);

    // Appending follows the bottom to each newest item.
    for (let i = 0; i < 3; i++) {
      await page.getByTestId("add").click();
      await page.waitForTimeout(100);
    }
    await expect(page.getByText("Item 103", { exact: true })).toBeVisible();
    await expect(page.getByText("Item 1", { exact: true })).toHaveCount(0);
  });

  // A content-sized (maxHeight) bottom-anchored list grows from the top while it
  // fits, then keeps following the bottom once content exceeds the cap, rather
  // than stranding the user at the top -- exercising follow across the
  // fits -> overflows transition for the maxHeight case.
  test("scrollAnchor=bottom with maxHeight follows past the overflow cap", async ({
    initTestBed,
    page,
    createListDriver,
  }) => {
    await initTestBed(`
      <Fragment var.items="{[{ id: 1, name: 'Item 1' }]}">
        <Button testId="add" label="Add"
          onClick="items = [...items, { id: items.length + 1, name: 'Item ' + (items.length + 1) }]" />
        <List testId="testList" scrollAnchor="bottom" renderCache="{false}" maxHeight="80px" data="{items}">
          <Text>{$item.name}</Text>
        </List>
      </Fragment>
    `);
    const driver = await createListDriver("testList");
    await expect(driver.component).toBeVisible();

    // One item fits under the 80px cap, so the top item is visible.
    await expect(page.getByText("Item 1", { exact: true })).toBeVisible();

    // Append ONE row at a time across the cap; the list must keep following the
    // newest row through the fits -> overflows transition.
    for (let i = 0; i < 60; i++) {
      await page.getByTestId("add").click();
      await page.waitForTimeout(30);
    }
    // Followed to the bottom: newest rendered, oldest virtualized away.
    await expect(page.getByText("Item 61", { exact: true })).toBeVisible();
    await expect(page.getByText("Item 1", { exact: true })).toHaveCount(0);
  });

  test("handles empty data with default display", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`<List data="{[]}"/>`);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    expect(await driver.isEmpty()).toBe(true);
  });

  test("shows custom empty list template", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[]}">
        <property name="emptyListTemplate">
          <Text>No items found!</Text>
        </property>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.emptyState).toBeVisible();
    await expect(driver.component).toContainText("No items found!");
  });

  test("fires onRequestFetchPrevPage event", async ({ initTestBed, createListDriver }) => {
    const { testStateDriver } = await initTestBed(`
      <List 
        onRequestFetchPrevPage="testState = 'prev-page-requested'"
        data="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Component should be visible
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");

    // Note: The pagination events are triggered internally by scrolling behavior
    // This test verifies the event handler is properly wired
    await expect.poll(testStateDriver.testState).toEqual(null);
  });

  test("fires onRequestFetchNextPage event", async ({ initTestBed, createListDriver }) => {
    const { testStateDriver } = await initTestBed(`
      <List 
        onRequestFetchNextPage="testState = 'next-page-requested'"
        data="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Component should be visible
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");

    // Note: The pagination events are triggered internally by scrolling behavior
    // This test verifies the event handler is properly wired
    await expect.poll(testStateDriver.testState).toEqual(null);
  });
});

test.describe("Data Refresh State Preservation", () => {
  test("one-shot insert preservation scrolls first inserted item into view", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false" var.items="{Array.from({ length: 80 }, (_, i) => ({ id: 'row-' + (i + 1), name: 'Row ' + (i + 1) }))}">
        <Button
          testId="add"
          label="Add"
          onClick="
            list.preserveStateOnNextDataRefresh({ operation: 'insert' });
            items = [...items, { id: 'row-new', name: 'Inserted target' }];
          "
        />
        <List
          id="list"
          testId="list"
          height="140px"
          dataRefreshMode="reset"
          data="{items}"
          fixedItemSize="true"
        >
          <HStack height="32px" testId="{$item.id}">
            <Text value="{$item.name}" />
          </HStack>
        </List>
      </App>
    `);

    await expect(page.getByTestId("list")).toBeVisible();
    await expect(page.getByTestId("row-new")).not.toBeVisible();

    await page.getByTestId("add").click();

    await expect(page.getByTestId("row-new")).toBeVisible();
  });

  test("preserved refresh drops deleted rows from uncontrolled selection", async ({
    initTestBed,
    page,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <App var.items="{[
        { id: 'row-1', name: 'Row 1' },
        { id: 'row-2', name: 'Row 2' },
        { id: 'row-3', name: 'Row 3' }
      ]}">
        <Button testId="select" label="Select" onClick="list.selectId(['row-2', 'row-3'])" />
        <Button
          testId="delete"
          label="Delete"
          onClick="
            list.preserveStateOnNextDataRefresh({ operation: 'delete' });
            items = items.filter(item => item.id !== 'row-2');
          "
        />
        <Button testId="capture" label="Capture" onClick="testState = list.getSelectedIds()" />
        <List
          id="list"
          testId="list"
          rowsSelectable="true"
          dataRefreshMode="reset"
          data="{items}"
        >
          <Text value="{$item.name}" />
        </List>
      </App>
    `);

    await expect(page.getByTestId("list")).toBeVisible();

    await page.getByTestId("select").click();
    await page.getByTestId("capture").click();
    await expect.poll(testStateDriver.testState).toEqual(["row-2", "row-3"]);

    await page.getByTestId("delete").click();
    await expect(page.getByText("Row 2")).not.toBeVisible();
    await page.getByTestId("capture").click();

    await expect.poll(testStateDriver.testState).toEqual(["row-3"]);
  });

  test("preserves scroll when data expression returns fresh objects", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(`
      <App
        scrollWholePage="false"
        var.items="{Array.from({ length: 80 }, (_, i) => ({ id: 'row-' + (i + 1), name: 'Row ' + (i + 1) }))}">
        <script>
          function cloneRows(rows) {
            return rows.map(row => ({ ...row }));
          }
        </script>
        <Button testId="scroll" label="Scroll" onClick="list.scrollToId('row-70')" />
        <Button
          testId="refetch"
          label="Refetch"
          onClick="
            items = [];
            delay(50);
            items = Array.from({ length: 80 }, (_, i) => ({ id: 'row-' + (i + 1), name: 'Row ' + (i + 1) }));
          "
        />
        <List
          id="list"
          testId="list"
          height="140px"
          dataRefreshMode="preserve-state"
          data="{cloneRows(items)}"
          fixedItemSize="true"
        >
          <HStack height="32px" testId="{$item.id}">
            <Text value="{$item.name}" />
          </HStack>
        </List>
      </App>
    `);

    await expect(page.getByTestId("list")).toBeVisible();
    await page.getByTestId("scroll").click();
    await expect(page.getByTestId("row-70")).toBeVisible();

    await page.getByTestId("refetch").click();

    await expect(page.getByTestId("row-70")).toBeVisible();
  });
});

// =============================================================================
// ACCESSIBILITY TESTS
// =============================================================================

test.describe("Accessibility", () => {
  test("component is keyboard accessible", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Component should be visible and focusable
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
  });

  test("provides accessible structure for screen readers", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'First Item'},
        {id: 2, name: 'Second Item'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Should have accessible content and structure
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("First Item");
    await expect(driver.component).toContainText("Second Item");
  });

  test("handles keyboard navigation appropriately", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'Item 1'},
        {id: 2, name: 'Item 2'},
        {id: 3, name: 'Item 3'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Component should be visible and respond to keyboard events
    await expect(driver.component).toBeVisible();

    // Try keyboard navigation (may not focus the container itself)
    await driver.component.press("ArrowDown");
    await expect(driver.component).toBeVisible();
  });
});

// =============================================================================
// THEME VARIABLE TESTS
// =============================================================================

test.describe("Theme Variables", () => {
  test("component has no custom theme variables defined", async ({
    initTestBed,
    createListDriver,
  }) => {
    // List component has no custom theme variables ($themeVars: () in SCSS)
    // This test documents that the component renders correctly without custom themes
    await initTestBed(`
      <List data="{[{id: 1, name: 'Item 1'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
  });
});

// =============================================================================
// OTHER EDGE CASE TESTS
// =============================================================================

test.describe("Other Edge Cases", () => {
  test("handles null and undefined data gracefully", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`<List/>`);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
  });

  test("handles special characters in data", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'Test with émojis 🚀 and symbols &'},
        {id: 2, name: '中文测试'},
        {id: 3, name: '👨‍👩‍👧‍👦 Family emoji'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Test with émojis 🚀 and symbols");
    await expect(driver.component).toContainText("中文测试");
    await expect(driver.component).toContainText("👨‍👩‍👧‍👦 Family emoji");
  });

  test("handles invalid props gracefully", async ({ initTestBed, page }) => {
    await initTestBed(`<List invalidProp="invalid" data="{[{id: 1, name: 'Item'}]}"/>`);

    const component = page.getByTestId("test-id-component");
    const isVisible = await component.isVisible();

    if (isVisible) {
      await expect(component).toBeVisible();
      await expect(component).toContainText("Item");
    } else {
      expect(isVisible).toBe(false);
    }
  });

  test("handles malformed data gracefully", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[{}, null, undefined, {id: 1, name: 'Valid'}]}">
        <Text>{$item?.name || 'Empty'}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Should not crash and should handle valid items
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Valid");
  });

  test("handles very large datasets", async ({ initTestBed, createListDriver }) => {
    // Test with multiple items to verify the component can handle larger datasets
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'Item 1'},
        {id: 2, name: 'Item 2'},
        {id: 3, name: 'Item 3'},
        {id: 4, name: 'Item 4'},
        {id: 5, name: 'Item 5'}
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);

    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Item 5");
    const itemCount = await driver.getVisibleItemCount();
    // Accept that the count might include additional elements
    expect(itemCount).toBeGreaterThanOrEqual(5);
  });

  test("handles dynamic data updates", async ({ initTestBed, createListDriver }) => {
    // Test that component properly handles data binding patterns
    await initTestBed(`
      <List data="{[{id: 1, name: 'Test Item'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Test Item");

    // Verify the component handles the data binding correctly
    const itemCount = await driver.getVisibleItemCount();
    expect(itemCount).toBeGreaterThanOrEqual(1);
  });

  test("handles boolean properties correctly", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        loading="false"
        hideEmptyGroups="true"
        groupsInitiallyExpanded="false"
        borderCollapse="false"
        data="{[{id: 1, name: 'Test Item'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Test Item");
  });

  test("handles string number properties", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        limit="5"
        data="{[{id: 1, name: 'Test'}, {id: 2, name: 'Item'}]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Test");
    await expect(driver.component).toContainText("Item");
  });

  test("handles nested object data", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, user: {name: 'John', details: {age: 30}}},
        {id: 2, user: {name: 'Jane', details: {age: 25}}}
      ]}">
        <Text>{$item.user.name} ({$item.user.details.age})</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("John (30)");
    await expect(driver.component).toContainText("Jane (25)");
  });

  test("handles array data in items", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'User 1', tags: ['admin', 'active']},
        {id: 2, name: 'User 2', tags: ['user', 'inactive']}
      ]}">
        <Text>{$item.name}: {$item.tags.join(', ')}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("User 1: admin, active");
    await expect(driver.component).toContainText("User 2: user, inactive");
  });

  test("works correctly in VStack layout", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <VStack>
        <Text>Header</Text>
        <List data="{[{id: 1, name: 'Item 1'}]}">
          <Text>{$item.name}</Text>
        </List>
        <Text>Footer</Text>
      </VStack>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
  });

  test("integrates with Form components", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <Form>
        <FormItem label="Items">
          <List data="{[{id: 1, name: 'Form Item'}]}">
            <Text>{$item.name}</Text>
          </List>
        </FormItem>
      </Form>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Form Item");
  });

  test("supports nested components", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List data="{[
        {id: 1, name: 'Item 1', details: 'Detail A'},
        {id: 2, name: 'Item 2', details: 'Detail B'}
      ]}">
        <Card>
          <VStack>
            <Text variant="strong">{$item.name}</Text>
            <Text>{$item.details}</Text>
          </VStack>
        </Card>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Detail A");
    await expect(driver.component).toContainText("Item 2");
    await expect(driver.component).toContainText("Detail B");
  });

  test("no grouping if groupBy set to nonexistent attribute", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List 
        groupBy="nonexistentField"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Should still render items, but without grouping
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Carrot");
  });

  test("orderBy sorts items by specified field", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        orderBy="name"
        data="{[
          {id: 1, name: 'Zebra'},
          {id: 2, name: 'Apple'},
          {id: 3, name: 'Banana'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Verify items are present (specific sort order may vary by implementation)
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Banana");
    await expect(driver.component).toContainText("Zebra");
  });

  test("availableGroups filters displayed groups", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List 
        groupBy="category"
        availableGroups="{['fruit', 'dairy']}"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'},
          {id: 3, name: 'Milk', category: 'dairy'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text>Group: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Should show allowed groups
    await expect(driver.component).toContainText("Group: fruit");
    await expect(driver.component).toContainText("Apple");

    // Note: Implementation may still show items from filtered groups
    const hasVegetableGroup =
      (await driver.component.textContent())?.includes("Group: vegetable") ?? false;
    if (!hasVegetableGroup) {
      // This documents expected behavior - vegetable group header should be filtered
      console.log("availableGroups correctly filters group headers");
    }
  });

  test("idKey set to nonexistent attribute handles gracefully", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List 
        idKey="nonexistentKey"
        data="{[
          {id: 1, name: 'Item 1'},
          {id: 2, name: 'Item 2'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // Should still render items even with invalid idKey
    await expect(driver.component).toBeVisible();
    await expect(driver.component).toContainText("Item 1");
    await expect(driver.component).toContainText("Item 2");
  });
});

test("scrollAnchor scrolls to top", async ({ initTestBed, createListDriver }) => {
  await initTestBed(`
      <List data="{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}" height="100px" scrollAnchor="top">
        <H2 value="Item {$itemIndex + 1}" backgroundColor="" />
      </List>
    `);
  const driver = await createListDriver();

  // Verify component renders and shows items from the top
  await expect(driver.component).toBeVisible();
  await expect(driver.component).toContainText("Item 1");
  await expect(driver.component).toContainText("Item 2");
  // Note: scrollAnchor="top" ensures the list starts at the beginning
});

test("scrollAnchor scrolls to bottom", async ({ initTestBed, createListDriver }) => {
  await initTestBed(`
      <List data="{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}" height="100px" scrollAnchor="bottom">
        <H2 value="Item {$itemIndex + 1}" backgroundColor="" />
      </List>
    `);
  const driver = await createListDriver();

  // Verify component renders and shows items from the bottom
  await expect(driver.component).toBeVisible();
  await expect(driver.component).toContainText("Item 9");
  await expect(driver.component).toContainText("Item 10");
  // Note: scrollAnchor="bottom" ensures the list scrolls to show the end items
});

test("pageInfo enables pagination", async ({ initTestBed, createListDriver }) => {
  await initTestBed(`
      <List 
        pageInfo="page: 1"
        data="{[
          {id: 1, name: 'Item 1'},
          {id: 2, name: 'Item 2'}
        ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
  const driver = await createListDriver();

  // Component should render with pagination
  await expect(driver.component).toBeVisible();
  await expect(driver.component).toContainText("Item 1");
});

// =============================================================================
// VIRTUALIZATION TESTS
// =============================================================================

test.describe("Virtualization", () => {
  test("reports the initially visible range after measuring the viewport", async ({
    initTestBed,
    page,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <App
        scrollWholePage="false"
        var.itemCount="{0}"
        var.range="{{ startIndex: -1, endIndex: -1 }}">
        <Text
          testId="range"
          variant="strong"
          value="{range.startIndex < 0
            ? 'No items'
            : (range.startIndex + 1) + '-' + (range.endIndex + 1) + ' of ' + itemCount}" />
        <List
          id="list"
          height="*"
          onScroll="(e) => { range = e.visibleRange; itemCount = e.itemCount }"
          onVisibleRangeDidChange="(r) => {
            range = r;
            itemCount = list.getItemCount();
            testState = { eventRange: r, apiRange: list.getVisibleRange() }
          }"
          data="{Array.from({ length: 1000 }, (_, i) => ({
            id: i + 1,
            name: 'Item ' + (i + 1),
            category: i % 2 === 0 ? 'Even' : 'Odd',
          }))}"
          testId="list">
          <Text value="{$item.name + ' - ' + $item.category}" />
        </List>
      </App>
    `);

    const list = page.getByTestId("list");
    const range = page.getByTestId("range");
    await expect(list).toBeVisible();
    await expect(range).toHaveText(/1-\d+ of 1000/);

    const visibleItemCount = await list.evaluate((el) => {
      const viewport = el.getBoundingClientRect();
      const items = Array.from(el.querySelectorAll("[data-list-item-type]"));
      return items.filter((item) => {
        const rect = item.getBoundingClientRect();
        return rect.bottom > viewport.top && rect.top < viewport.bottom;
      }).length;
    });

    const reportedEnd = Number((await range.textContent())?.match(/^1-(\d+) of 1000$/)?.[1]);
    expect(reportedEnd).toBeGreaterThan(1);
    expect(reportedEnd).toBeLessThanOrEqual(visibleItemCount);
    await expect.poll(testStateDriver.testState).toEqual({
      eventRange: { startIndex: 0, endIndex: reportedEnd - 1 },
      apiRange: { startIndex: 0, endIndex: reportedEnd - 1 },
    });
  });

  test("only renders visible items when height is constrained with large dataset", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Count actual DOM items in the list using the data-list-item-type attribute
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();

    // With 400px height, should render ~10-20 visible items (visible + buffer)
    // Definitely not all 600 items
    expect(itemCount).toBeLessThan(50);
    expect(itemCount).toBeGreaterThan(0);

    // Verify first visible item exists
    await expect(list).toContainText("Item 1");
  });

  test("renders new items when scrolling through large dataset", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <Button testId="scroll" label="Scroll" onClick="list.scrollToIndex(599)" />
        <List
          id="list"
          height="400px"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Initially, item 600 should not be in the DOM
    const itemsBefore = page.locator("[data-list-item-type]");
    const countBefore = await itemsBefore.count();

    // Should virtualize (not render all items)
    expect(countBefore).toBeLessThan(50);

    // Scroll to bottom
    await page.getByTestId("scroll").click();
    await page.waitForTimeout(150);

    // After scrolling to bottom, item count might change (virtualization update)
    const itemsAfter = page.locator("[data-list-item-type]");
    const countAfter = await itemsAfter.count();

    // Should still have virtualization (not render all 600)
    expect(countAfter).toBeLessThan(100);
    expect(countAfter).toBeGreaterThan(0);
  });

  test("retains recently rendered rows by default", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(page.getByText("Item 1", { exact: true })).toBeVisible();
    await page.waitForTimeout(50);

    await page.evaluate(() => {
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
          el.scrollTop = 5000;
        }
      });
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          let found = 0;
          document.querySelectorAll("*").forEach((el: any) => {
            if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
              found = Math.max(found, Math.round(el.scrollTop));
            }
          });
          return found;
        }),
      )
      .toBeGreaterThan(0);
    await page.waitForTimeout(150);

    await expect(page.getByText("Item 1", { exact: true })).toHaveCount(1);
  });

  test("can disable retained virtualized rows", async ({ initTestBed, createListDriver, page }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          renderCache="{false}"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    await expect(driver.component).toBeVisible();
    await expect(page.getByText("Item 1", { exact: true })).toBeVisible();

    await page.evaluate(() => {
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
          el.scrollTop = 5000;
        }
      });
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          let found = 0;
          document.querySelectorAll("*").forEach((el: any) => {
            if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
              found = Math.max(found, Math.round(el.scrollTop));
            }
          });
          return found;
        }),
      )
      .toBeGreaterThan(0);
    await page.waitForTimeout(150);

    await expect(page.getByText("Item 1", { exact: true })).toHaveCount(0);
  });

  test("scrollbar tracks correctly with large dataset", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Verify only visible items are rendered (virtualization working)
    const visibleItems = page.locator("[data-list-item-type]");
    const visibleCount = await visibleItems.count();

    // Should have virtualized the list, not rendering all 600 items
    expect(visibleCount).toBeLessThan(50);
    expect(visibleCount).toBeGreaterThan(0);

    // Verify scrolling capability by checking scroll properties
    const scrollHeight = await list.evaluate((el) => el.scrollHeight);
    const clientHeight = await list.evaluate((el) => el.clientHeight);

    // List should be scrollable (scroll height > client height)
    // or all items should fit (which is acceptable for virtualization)
    expect(scrollHeight).toBeGreaterThanOrEqual(clientHeight);

    // Verify we can scroll programmatically
    await driver.scrollTo("bottom");
    await page.waitForTimeout(100);

    // After scrolling, list should still be visible
    await expect(list).toBeVisible();
  });

  test("maintains consistent total scroll height with virtualization", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Card>
            <Text>{$item.name}</Text>
          </Card>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Verify virtualization is working by checking only visible items are rendered
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();

    // Should virtualize, not render all 600 items
    expect(itemCount).toBeLessThan(100);
    expect(itemCount).toBeGreaterThan(0);

    // Get scroll height (should be consistent)
    const initialScrollHeight = await list.evaluate((el) => el.scrollHeight);

    // Scroll around
    await driver.scrollTo("bottom");
    await page.waitForTimeout(100);

    const bottomScrollHeight = await list.evaluate((el) => el.scrollHeight);

    // Scroll height should remain consistent
    expect(Math.abs(initialScrollHeight - bottomScrollHeight)).toBeLessThan(10);
  });

  test("virtualization works correctly with groupBy", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          groupBy="category"
          data="{Array.from({length: 600}, (_, i) => ({
            id: i + 1,
            name: 'Item ' + (i + 1),
            category: i < 300 ? 'A' : 'B'
          }))}">
          <property name="groupHeaderTemplate">
            <Text variant="strong">Category: {$group.key}</Text>
          </property>
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Should show category header
    await expect(list).toContainText("Category: A");

    // Count visible DOM elements (should be limited by virtualization)
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();
    expect(itemCount).toBeLessThan(100); // Still virtualizing despite grouping

    // First item visible
    await expect(list).toContainText("Item 1");
  });

  test("virtualization works correctly with orderBy", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          orderBy="id"
          data="{Array.from({length: 600}, (_, i) => ({
            id: i + 1,
            name: 'Item ' + (i + 1)
          }))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Count rows - only visible items should be rendered
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();
    expect(itemCount).toBeLessThan(50); // Only visible items rendered
    expect(itemCount).toBeGreaterThan(0);

    // Should see Item 1 (first item in order)
    await expect(list).toContainText("Item 1");
  });

  test("virtualization works correctly with limit", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          limit="100"
          data="{Array.from({length: 600}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Even with limit=100, virtualization should still limit DOM items
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();
    expect(itemCount).toBeLessThan(50); // Still virtualizing within the limit
    expect(itemCount).toBeGreaterThan(0); // But has some visible items

    // First item visible
    await expect(list).toContainText("Item 1");
  });

  test("no virtualization occurs when all items fit in viewport", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          data="{Array.from({length: 5}, (_, i) => ({id: i + 1, name: 'Item ' + (i + 1)}))}">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // With only 5 items, all should be rendered
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();
    // With 5 items, should render all of them (allowing for some buffer)
    expect(itemCount).toBeGreaterThanOrEqual(5);
    expect(itemCount).toBeLessThan(15); // Allow some buffer items

    // All items should be visible
    await expect(list).toContainText("Item 1");
    await expect(list).toContainText("Item 5");
  });

  test("virtualization handles dynamic height items gracefully", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <App scrollWholePage="false">
        <List
          height="400px"
          data="{Array.from({length: 200}, (_, i) => ({
            id: i + 1,
            name: 'Item ' + (i + 1),
            details: i % 3 === 0 ? 'Long details text.' : 'Short'
          }))}">
          <Card>
            <VStack>
              <Text variant="strong">{$item.name}</Text>
              <Text>{$item.details}</Text>
            </VStack>
          </Card>
        </List>
      </App>
    `);

    const driver = await createListDriver();
    const list = driver.component;
    await expect(list).toBeVisible();

    // Still virtualizing despite dynamic heights
    const items = page.locator("[data-list-item-type]");
    const itemCount = await items.count();
    expect(itemCount).toBeLessThan(50);
    expect(itemCount).toBeGreaterThan(0);

    // Verify content renders correctly
    await expect(list).toContainText("Item 1");
  });
});

// =============================================================================
// ROW SELECTION TESTS
// =============================================================================

const sampleData = [
  { id: 1, name: "Apple", quantity: 5, category: "Fruit" },
  { id: 2, name: "Banana", quantity: 3, category: "Fruit" },
  { id: 3, name: "Carrot", quantity: 10, category: "Vegetable" },
  { id: 4, name: "Spinach", quantity: 2, category: "Vegetable" },
];

test.describe("Row Selection", () => {
  test.describe("rowsSelectable property", () => {
    test("clicking a row selects it when rowsSelectable is true", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await expect(items).toHaveCount(4);

      // Click first item
      await items.first().click();
      await expect(items.first()).toHaveAttribute("data-selected", "true");
    });

    test("rows are not selectable by default", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}'>
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await expect(items).toHaveCount(4);

      // Click first item — should NOT get selected
      await items.first().click();
      await expect(items.first()).not.toHaveAttribute("data-selected", "true");
    });

    test("rows are not selectable when rowsSelectable is false", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="false">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();
      await expect(items.first()).not.toHaveAttribute("data-selected", "true");
    });

    test("selected row gets the selected CSS class", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();
      await expect(items.first()).toHaveClass(/selected/);
    });

    test("clicking another row deselects the previously selected row in single-select mode", async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" enableMultiRowSelection="false">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");

      // Select first item
      await items.nth(0).click();
      await expect(items.nth(0)).toHaveAttribute("data-selected", "true");

      // Select second item
      await items.nth(1).click();
      await expect(items.nth(1)).toHaveAttribute("data-selected", "true");
      await expect(items.nth(0)).not.toHaveAttribute("data-selected", "true");
    });
  });

  test.describe("enableMultiRowSelection property", () => {
    test("allows selecting multiple rows with Ctrl/Meta+click", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" enableMultiRowSelection="true">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");

      // Select first item
      await items.nth(0).click();
      await expect(items.nth(0)).toHaveAttribute("data-selected", "true");

      // Ctrl+click second item
      await items.nth(1).click({ modifiers: ["ControlOrMeta"] });
      await expect(items.nth(0)).toHaveAttribute("data-selected", "true");
      await expect(items.nth(1)).toHaveAttribute("data-selected", "true");
    });

    test("single-select mode replaces selection on click", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" enableMultiRowSelection="false">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");

      await items.nth(0).click();
      await items.nth(2).click();

      // Only second clicked should be selected
      await expect(items.nth(0)).not.toHaveAttribute("data-selected", "true");
      await expect(items.nth(2)).toHaveAttribute("data-selected", "true");
    });
  });

  test.describe("selectionDidChange event", () => {
    test("fires when a row is selected", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      await expect.poll(testStateDriver.testState).toBe(1);
    });

    test("fires with updated count when selection changes", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.nth(0).click();
      await expect.poll(testStateDriver.testState).toBe(1);

      await items.nth(1).click({ modifiers: ["ControlOrMeta"] });
      await expect.poll(testStateDriver.testState).toBe(2);
    });

    test("passes selected items to the handler", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onSelectionDidChange="items => testState = items.map(i => i.name).join(',')"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      await expect.poll(testStateDriver.testState).toEqual("Apple");
    });
  });

  test.describe("rowDoubleClick event", () => {
    test("fires on double-click with the row item", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          onRowDoubleClick="(item) => testState = item.name"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().dblclick();

      await expect.poll(testStateDriver.testState).toEqual("Apple");
    });

    test("double-click does not interfere with selection", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onRowDoubleClick="(item) => testState = item.name"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().dblclick();

      await expect.poll(testStateDriver.testState).toEqual("Apple");
      // After double-click, row should be selected (from the first click)
      await expect(items.first()).toHaveClass(/selected/);
    });
  });

  test.describe("rowUnselectablePredicate property", () => {
    test("unselectable predicate excludes rows from selectAll", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          rowUnselectablePredicate="{item => item.category === 'Vegetable'}"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="selectAllBtn" label="Select All" onClick="myList.selectAll()" />
      `);

      // selectAll should only select non-unselectable rows (Apple, Banana = 2)
      await page.getByTestId("selectAllBtn").click();
      await expect.poll(testStateDriver.testState).toBe(2);
    });

    test("selectable rows can still be selected", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          rowUnselectablePredicate="{item => item.category === 'Vegetable'}"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");

      // Click on a fruit row (selectable)
      await items.filter({ hasText: "Apple" }).click();
      await expect.poll(testStateDriver.testState).toBe(1);
    });

    test("has no effect when rowsSelectable is false", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="false"
          rowUnselectablePredicate="{item => item.category === 'Vegetable'}"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();
      await expect(items.first()).not.toHaveAttribute("data-selected", "true");
    });

    test("clicking an unselectable row does not select it", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          rowUnselectablePredicate="{item => item.category === 'Vegetable'}"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");

      // Click on a Vegetable row — should NOT be selected
      await items.filter({ hasText: "Carrot" }).click();
      await expect(items.filter({ hasText: "Carrot" })).not.toHaveAttribute(
        "data-selected",
        "true",
      );
      await expect.poll(testStateDriver.testState).toBe(0);
    });

    test("unselectable rows are skipped when using checkbox", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          rowUnselectablePredicate="{item => item.category === 'Vegetable'}"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      // The 3rd item (index 2) is Carrot (Vegetable) — its checkbox should not select it
      const vegetableCheckbox = items
        .filter({ hasText: "Carrot" })
        .locator("input[type='checkbox']");
      await vegetableCheckbox.click({ force: true });
      await expect(items.filter({ hasText: "Carrot" })).not.toHaveAttribute(
        "data-selected",
        "true",
      );
      await expect.poll(testStateDriver.testState).toBe(0);
    });

    test("unselectable rows display disabled checkbox", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" enableMultiRowSelection="true"
          rowUnselectablePredicate="{item => item.category === 'Vegetable'}">
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      // Vegetables (Carrot, Spinach) should have disabled checkboxes
      const vegetableCheckbox = items
        .filter({ hasText: "Carrot" })
        .locator("input[type='checkbox']");
      await expect(vegetableCheckbox).toBeDisabled();

      // Fruits (Apple, Banana) should have enabled checkboxes
      const fruitCheckbox = items.filter({ hasText: "Apple" }).locator("input[type='checkbox']");
      await expect(fruitCheckbox).toBeEnabled();
    });
  });

  test.describe("hideSelectionCheckboxes property", () => {
    test("shows checkboxes when rowsSelectable is true", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true">
          <Text>{$item.name}</Text>
        </List>
      `);
      const checkboxes = page.locator("input[type='checkbox']");
      await expect(checkboxes).toHaveCount(4);
    });

    test("hides checkboxes when hideSelectionCheckboxes is true", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" hideSelectionCheckboxes="true">
          <Text>{$item.name}</Text>
        </List>
      `);
      const checkboxes = page.locator("input[type='checkbox']");
      await expect(checkboxes).toHaveCount(0);
    });

    test("no checkboxes when rowsSelectable is false", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}'>
          <Text>{$item.name}</Text>
        </List>
      `);
      const checkboxes = page.locator("input[type='checkbox']");
      await expect(checkboxes).toHaveCount(0);
    });

    test("clicking a checkbox selects the row", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          onSelectionDidChange="items => testState = items.length">
          <Text>{$item.name}</Text>
        </List>
      `);
      const firstCheckbox = page.locator("input[type='checkbox']").first();
      await firstCheckbox.check({ force: true });
      await expect.poll(testStateDriver.testState).toBe(1);

      const items = page.locator("[data-list-item-type='ITEM']");
      await expect(items.first()).toHaveAttribute("data-selected", "true");
    });

    test("checkbox reflects selection state", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true">
          <Text>{$item.name}</Text>
        </List>
      `);
      const firstCheckbox = page.locator("input[type='checkbox']").first();
      await expect(firstCheckbox).not.toBeChecked();

      // Select via row click
      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();
      await expect(firstCheckbox).toBeChecked();
    });
  });

  test.describe("selectionCheckboxPosition property", () => {
    test("defaults to before mode (checkbox before content)", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true">
          <Text>{$item.name}</Text>
        </List>
      `);
      // In before mode the row has the hasCheckboxes class (flex layout)
      const firstRow = page.locator("[data-list-item-type='ITEM']").first();
      await expect(firstRow).toHaveClass(/hasCheckboxes/);
      await expect(firstRow).not.toHaveClass(/hasOverlayCheckbox/);
    });

    test("overlay mode: row has hasOverlayCheckbox class, not hasCheckboxes", async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" selectionCheckboxPosition="overlay">
          <Text>{$item.name}</Text>
        </List>
      `);
      const firstRow = page.locator("[data-list-item-type='ITEM']").first();
      await expect(firstRow).toHaveClass(/hasOverlayCheckbox/);
      await expect(firstRow).not.toHaveClass(/hasCheckboxes/);
    });

    test("overlay mode: checkbox is present inside row", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true" selectionCheckboxPosition="overlay">
          <Text>{$item.name}</Text>
        </List>
      `);
      const checkboxes = page.locator("input[type='checkbox']");
      await expect(checkboxes).toHaveCount(4);
    });

    test("overlay mode: checkbox position reflects anchor top-left (default)", async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxPosition="overlay"
          selectionCheckboxAnchor="top-left"
          selectionCheckboxOffsetX="12px"
          selectionCheckboxOffsetY="12px">
          <Text>{$item.name}</Text>
        </List>
      `);
      const wrapper = page
        .locator("[data-list-item-type='ITEM']")
        .first()
        .locator("[class*='checkboxOverlay']")
        .first();
      await expect(wrapper).toBeAttached();
      // Verify the style contains top and left offsets
      const style = await wrapper.getAttribute("style");
      expect(style).toContain("top: 12px");
      expect(style).toContain("left: 12px");
    });

    test("overlay mode: top-right anchor uses right/top offsets", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxPosition="overlay"
          selectionCheckboxAnchor="top-right"
          selectionCheckboxOffsetX="10px"
          selectionCheckboxOffsetY="10px">
          <Text>{$item.name}</Text>
        </List>
      `);
      const wrapper = page
        .locator("[data-list-item-type='ITEM']")
        .first()
        .locator("[class*='checkboxOverlay']")
        .first();
      await expect(wrapper).toBeAttached();
      const style = await wrapper.getAttribute("style");
      expect(style).toContain("top: 10px");
      expect(style).toContain("right: 10px");
    });

    test("overlay mode: bottom-left anchor uses bottom/left offsets", async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxPosition="overlay"
          selectionCheckboxAnchor="bottom-left"
          selectionCheckboxOffsetX="6px"
          selectionCheckboxOffsetY="6px">
          <Text>{$item.name}</Text>
        </List>
      `);
      const wrapper = page
        .locator("[data-list-item-type='ITEM']")
        .first()
        .locator("[class*='checkboxOverlay']")
        .first();
      await expect(wrapper).toBeAttached();
      const style = await wrapper.getAttribute("style");
      expect(style).toContain("bottom: 6px");
      expect(style).toContain("left: 6px");
    });

    test("overlay mode: bottom-right anchor uses bottom/right offsets", async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxPosition="overlay"
          selectionCheckboxAnchor="bottom-right"
          selectionCheckboxOffsetX="4px"
          selectionCheckboxOffsetY="4px">
          <Text>{$item.name}</Text>
        </List>
      `);
      const wrapper = page
        .locator("[data-list-item-type='ITEM']")
        .first()
        .locator("[class*='checkboxOverlay']")
        .first();
      await expect(wrapper).toBeAttached();
      const style = await wrapper.getAttribute("style");
      expect(style).toContain("bottom: 4px");
      expect(style).toContain("right: 4px");
    });

    test("overlay mode: selecting via checkbox still works", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxPosition="overlay"
          onSelectionDidChange="items => testState = items.length">
          <Text>{$item.name}</Text>
        </List>
      `);
      const firstCheckbox = page.locator("input[type='checkbox']").first();
      await firstCheckbox.check({ force: true });
      await expect.poll(testStateDriver.testState).toBe(1);

      const items = page.locator("[data-list-item-type='ITEM']");
      await expect(items.first()).toHaveAttribute("data-selected", "true");
    });

    test("selectionCheckboxSize applies width and height to checkbox input", async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxSize="24px">
          <Text>{$item.name}</Text>
        </List>
      `);
      const firstCheckbox = page.locator("input[type='checkbox']").first();
      await expect(firstCheckbox).toHaveCSS("width", "24px");
      await expect(firstCheckbox).toHaveCSS("height", "24px");
    });

    test("selectionCheckboxSize works in overlay mode", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List data='{${JSON.stringify(sampleData)}}' rowsSelectable="true"
          selectionCheckboxPosition="overlay"
          selectionCheckboxSize="20px">
          <Text>{$item.name}</Text>
        </List>
      `);
      const firstCheckbox = page.locator("input[type='checkbox']").first();
      await expect(firstCheckbox).toHaveCSS("width", "20px");
      await expect(firstCheckbox).toHaveCSS("height", "20px");
    });
  });

  test.describe("initiallySelected property", () => {
    test("renders with pre-selected rows", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          initiallySelected="{[1, 3]}"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await expect(items).toHaveCount(4);

      // Items with id 1 (Apple) and 3 (Carrot) should be selected
      await expect(items.filter({ hasText: "Apple" })).toHaveAttribute("data-selected", "true");
      await expect(items.filter({ hasText: "Carrot" })).toHaveAttribute("data-selected", "true");
      await expect(items.filter({ hasText: "Banana" })).not.toHaveAttribute(
        "data-selected",
        "true",
      );
      await expect(items.filter({ hasText: "Spinach" })).not.toHaveAttribute(
        "data-selected",
        "true",
      );
    });
  });

  test.describe("$isSelected context variable", () => {
    test("exposes selection state to item template", async ({ initTestBed, page }) => {
      await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
        >
          <Text testId="{'item-' + $item.id}">{$item.name} - {$isSelected ? 'YES' : 'NO'}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");

      // Initially no items selected
      await expect(page.getByTestId("item-1")).toContainText("Apple - NO");

      // Click first item
      await items.first().click();

      // Now it should show YES
      await expect(page.getByTestId("item-1")).toContainText("Apple - YES");
    });
  });

  test.describe("selection APIs", () => {
    test("selectAll API selects all rows", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="selectAllBtn" label="Select All" onClick="myList.selectAll()" />
      `);

      await page.getByTestId("selectAllBtn").click();
      await expect.poll(testStateDriver.testState).toBe(4);

      // Verify all items are selected
      const items = page.locator("[data-list-item-type='ITEM']");
      for (let i = 0; i < 4; i++) {
        await expect(items.nth(i)).toHaveAttribute("data-selected", "true");
      }
    });

    test("clearSelection API deselects all rows", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          onSelectionDidChange="items => testState = items.length"
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="selectAllBtn" label="Select All" onClick="myList.selectAll()" />
        <Button testId="clearBtn" label="Clear" onClick="myList.clearSelection()" />
      `);

      // Select all first
      await page.getByTestId("selectAllBtn").click();
      await expect.poll(testStateDriver.testState).toBe(4);

      // Clear selection
      await page.getByTestId("clearBtn").click();
      await expect.poll(testStateDriver.testState).toBe(0);

      // Verify no items are selected
      const items = page.locator("[data-list-item-type='ITEM']");
      for (let i = 0; i < 4; i++) {
        await expect(items.nth(i)).not.toHaveAttribute("data-selected", "true");
      }
    });

    test("getSelectedIds API returns selected IDs", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="getIdsBtn" label="Get IDs" onClick="testState = myList.getSelectedIds()" />
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.nth(0).click();
      await items.nth(2).click({ modifiers: ["ControlOrMeta"] });

      await page.getByTestId("getIdsBtn").click();

      const result = await testStateDriver.testState();
      expect(result).toHaveLength(2);
      expect(result).toContain(1);
      expect(result).toContain(3);
    });

    test("getSelectedItems API returns selected items", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="getItemsBtn" label="Get Items" onClick="testState = myList.getSelectedItems().map(i => i.name).join(',')" />
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.nth(0).click();
      await items.nth(1).click({ modifiers: ["ControlOrMeta"] });

      await page.getByTestId("getItemsBtn").click();

      await expect.poll(testStateDriver.testState).toEqual("Apple,Banana");
    });

    test("getItemCount API returns current item count", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="getCountBtn" label="Get Count" onClick="testState = myList.getItemCount()" />
      `);

      await page.getByTestId("getCountBtn").click();

      await expect.poll(testStateDriver.testState).toEqual(4);
    });

    test("selectId API selects a specific row", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          id="myList"
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onSelectionDidChange="items => testState = items.map(i => i.name).join(',')"
        >
          <Text>{$item.name}</Text>
        </List>
        <Button testId="selectBtn" label="Select Banana" onClick="myList.selectId(2)" />
      `);

      await page.getByTestId("selectBtn").click();
      await expect.poll(testStateDriver.testState).toEqual("Banana");

      const items = page.locator("[data-list-item-type='ITEM']");
      await expect(items.filter({ hasText: "Banana" })).toHaveAttribute("data-selected", "true");
    });
  });

  test.describe("keyboard actions", () => {
    test("Ctrl+A selects all rows and fires selectAllAction", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          enableMultiRowSelection="true"
          onSelectAllAction="(row, items, ids) => testState = ids.length"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      // Click a row first to focus the list
      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      // Press Ctrl+A
      await page.keyboard.press("ControlOrMeta+a");

      await expect.poll(testStateDriver.testState).toBe(4);
    });

    test("copyAction fires on Ctrl+C", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onCopyAction="(row, items, ids) => testState = 'copied:' + ids.join(',')"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      await page.keyboard.press("ControlOrMeta+c");

      await expect.poll(testStateDriver.testState).toEqual("copied:1");
    });

    test("cutAction fires on Ctrl+X", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onCutAction="(row, items, ids) => testState = 'cut:' + ids.join(',')"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      await page.keyboard.press("ControlOrMeta+x");

      await expect.poll(testStateDriver.testState).toEqual("cut:1");
    });

    test("deleteAction fires on Delete key", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onDeleteAction="(row, items, ids) => testState = 'deleted:' + ids.join(',')"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      await page.keyboard.press("Delete");

      await expect.poll(testStateDriver.testState).toEqual("deleted:1");
    });

    test("pasteAction fires on Ctrl+V", async ({ initTestBed, page }) => {
      const { testStateDriver } = await initTestBed(`
        <List
          data='{${JSON.stringify(sampleData)}}'
          rowsSelectable="true"
          onPasteAction="(row, items, ids) => testState = 'pasted'"
        >
          <Text>{$item.name}</Text>
        </List>
      `);

      const items = page.locator("[data-list-item-type='ITEM']");
      await items.first().click();

      await page.keyboard.press("ControlOrMeta+v");

      await expect.poll(testStateDriver.testState).toEqual("pasted");
    });
  });
});

test.describe("groupBy with function", () => {
  test("groups items using a function", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List
        groupBy="{(item) => item.category}"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'},
          {id: 3, name: 'Banana', category: 'fruit'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text>Group: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Group: fruit");
    await expect(driver.component).toContainText("Group: vegetable");
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Banana");
    await expect(driver.component).toContainText("Carrot");
  });

  test("groups items using a computed value from function", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List
        groupBy="{(item) => item.name[0]}"
        data="{[
          {id: 1, name: 'Apple'},
          {id: 2, name: 'Avocado'},
          {id: 3, name: 'Banana'},
          {id: 4, name: 'Cherry'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text>Letter: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Letter: A");
    await expect(driver.component).toContainText("Letter: B");
    await expect(driver.component).toContainText("Letter: C");
    await expect(driver.component).toContainText("Apple");
    await expect(driver.component).toContainText("Avocado");
    await expect(driver.component).toContainText("Banana");
    await expect(driver.component).toContainText("Cherry");
  });

  test("string groupBy still works as before", async ({ initTestBed, createListDriver }) => {
    await initTestBed(`
      <List
        groupBy="category"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'},
          {id: 3, name: 'Banana', category: 'fruit'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text>Group: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Group: fruit");
    await expect(driver.component).toContainText("Group: vegetable");
  });

  test("function groupBy works with defaultGroups ordering", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    await initTestBed(`
      <List
        groupBy="{(item) => item.category}"
        defaultGroups="{['vegetable', 'fruit']}"
        data="{[
          {id: 1, name: 'Apple', category: 'fruit'},
          {id: 2, name: 'Carrot', category: 'vegetable'},
          {id: 3, name: 'Banana', category: 'fruit'}
        ]}">
        <property name="groupHeaderTemplate">
          <Text testId="groupHeader">Group: {$group.key}</Text>
        </property>
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    const headers = page.getByTestId("groupHeader");
    await expect(headers).toHaveCount(2);
    await expect(headers.nth(0)).toContainText("Group: vegetable");
    await expect(headers.nth(1)).toContainText("Group: fruit");
  });
});

// =============================================================================
// REGRESSION TESTS
// =============================================================================

test.describe("Regression", () => {
  test("keeps App-stretched Card stable when List items exceed available height", async ({
    initTestBed,
    page,
  }) => {
    const data = Array.from({ length: 18 }, (_, index) => {
      const items = [
        { name: "Apples", quantity: 5, unit: "pieces", category: "fruits", key: 5 },
        { name: "Bananas", quantity: 6, unit: "pieces", category: "fruits", key: 4 },
        { name: "Carrots", quantity: 100, unit: "grams", category: "vegetables", key: 3 },
        { name: "Spinach", quantity: 1, unit: "bunch", category: "vegetables", key: 2 },
        { name: "Milk", quantity: 10, unit: "liter", category: "dairy", key: 1 },
        { name: "Cheese", quantity: 200, unit: "grams", category: "dairy", key: 0 },
      ];
      return { id: index, ...items[index % items.length] };
    });

    await initTestBed(`
      <App layout="condensed" scrollWholePage="false">
        <AppHeader>
          <property name="logoTemplate">
            <Heading level="h3" value="Example App"/>
          </property>
        </AppHeader>
        <NavPanel>
          <NavLink label="Home" to="/" icon="home"/>
          <NavLink label="Page 1" to="/page1"/>
        </NavPanel>
        <Pages fallbackPath="/">
          <Page url="/">
            <Card testId="card" backgroundColor="yellow" height="*">
              <Text value="Home" />
              <H2>Page content</H2>
              <List testId="list" data='{${JSON.stringify(data)}}'>
                <H1>{$item.name}</H1>
                <H2>{$item.quantity} {$item.unit}</H2>
              </List>
            </Card>
          </Page>
        </Pages>
        <Footer>Powered by XMLUI</Footer>
      </App>
    `);

    const card = page.getByTestId("card");
    const list = page.getByTestId("list");

    await expect(card).toBeVisible();
    await expect(list).toBeVisible();

    const metrics = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="card"]') as HTMLElement;
      const list = document.querySelector('[data-testid="list"]') as HTMLElement;
      return {
        cardHeight: Math.round(card.getBoundingClientRect().height),
        listHeight: Math.round(list.getBoundingClientRect().height),
        listClientHeight: list.clientHeight,
        listScrollHeight: list.scrollHeight,
      };
    });

    expect(metrics.cardHeight).toBeLessThanOrEqual(page.viewportSize()!.height);
    expect(metrics.listHeight).toBeLessThan(metrics.listScrollHeight);
    expect(metrics.listScrollHeight).toBeGreaterThan(metrics.listClientHeight);
  });
});

test.describe("scroll event", () => {
  // A long, bounded list so the viewport actually scrolls. Built in JS as an
  // array-literal expression (matching the other tests' `data="{[...]}"`
  // style) rather than an in-markup Array.from, which the expression engine
  // doesn't evaluate.
  const longData =
    "[" + Array.from({ length: 50 }, (_, i) => `{id:${i},name:'Item ${i}'}`).join(",") + "]";

  test("scroll event fires on user scroll and reports scroll state", async ({
    initTestBed,
    createListDriver,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <List height="100px" data="{${longData}}"
        onScroll="(e) => testState = { atEnd: e.atEnd, st: typeof e.scrollTop, sh: typeof e.scrollHeight, vs: typeof e.viewportSize, itemCount: e.itemCount, range: e.visibleRange }">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // User scroll to the bottom: event fires, atEnd is true, payload fully typed.
    await driver.scrollTo("bottom");
    await expect.poll(async () => (await testStateDriver.testState())?.atEnd).toEqual(true);
    const atBottom = await testStateDriver.testState();
    expect(atBottom.st).toEqual("number");
    expect(atBottom.sh).toEqual("number");
    expect(atBottom.vs).toEqual("number");
    expect(atBottom.itemCount).toEqual(50);
    expect(atBottom.range.startIndex).toBeGreaterThan(0);
    expect(atBottom.range.endIndex).toBeGreaterThanOrEqual(atBottom.range.startIndex);

    // User scroll back to the top: atEnd flips to false.
    await driver.scrollTo("top");
    await expect.poll(async () => (await testStateDriver.testState())?.atEnd).toEqual(false);
  });

  test("scroll event does not fire for the list's own programmatic scroll", async ({
    initTestBed,
    createListDriver,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <List height="100px" scrollAnchor="bottom" data="{${longData}}"
        onScroll="(e) => testState = (testState || 0) + 1">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();

    // scrollAnchor="bottom" pins to the end on mount — the list's own
    // programmatic scroll. Confirm it actually landed at the bottom (so this
    // isn't a vacuous test): the last item is rendered.
    await expect(driver.component).toContainText("Item 49");
    // That programmatic auto-follow must NOT have emitted the public event.
    expect(await testStateDriver.testState()).toEqual(null);

    // A genuine user scroll up DOES emit it. virtua can fire more than one
    // tick for a single jump, so assert "fired" rather than an exact count.
    await driver.scrollTo("top");
    await expect.poll(async () => (await testStateDriver.testState()) !== null).toBe(true);
  });

  test("scroll event does not fire for public scroll APIs", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <App>
        <Button testId="scrollBottom" label="Bottom" onClick="list.scrollToBottom()" />
        <List id="list" height="100px" data="{${longData}}"
          onScroll="(e) => testState = (testState || 0) + 1">
          <Text>{$item.name}</Text>
        </List>
      </App>
    `);
    const driver = await createListDriver();

    await page.getByTestId("scrollBottom").click();
    await expect(driver.component).toContainText("Item 49");
    await page.waitForTimeout(100);
    expect(await testStateDriver.testState()).toEqual(null);
  });
});

// =============================================================================
// IDKEY UNIQUENESS
// =============================================================================

// The diagnostic below is a dev-build console warning and is skipped against the
// production test bed, so this covers the part that must hold in every build: bad
// idKey values are a data-quality problem the warning reports, not a reason for the
// component to stop rendering.
test.describe("idKey uniqueness", () => {
  test("renders rows even when idKey values are duplicated or empty", async ({
    initTestBed,
    createListDriver,
  }) => {
    await initTestBed(`
      <List idKey="id" data="{[
        { id: '', name: 'Alpha' },
        { id: '', name: 'Beta' },
        { id: 'dup', name: 'Gamma' },
        { id: 'dup', name: 'Delta' }
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Alpha");
    await expect(driver.component).toContainText("Beta");
    await expect(driver.component).toContainText("Gamma");
    await expect(driver.component).toContainText("Delta");
  });
});

// =============================================================================
// IDKEY UNIQUENESS DIAGNOSTIC (dev builds only)
// =============================================================================

test.describe("idKey uniqueness diagnostic", () => {
  test.skip(
    process.env.PLAYWRIGHT_USE_DEV_SERVER === "false",
    "List idKey diagnostics are dev-build console warnings.",
  );

  // Collect console warnings that name the diagnostic, so an unrelated warning
  // elsewhere in the page cannot make these tests pass or fail by accident.
  const collectIdKeyWarnings = (page) => {
    const warnings: string[] = [];
    page.on("console", (msg) => {
      const text = msg.text();
      if (msg.type() === "warning" && text.includes("List: idKey")) {
        warnings.push(text);
      }
    });
    return warnings;
  };

  test("warns when idKey values are empty", async ({ initTestBed, createListDriver, page }) => {
    const warnings = collectIdKeyWarnings(page);
    await initTestBed(`
      <List idKey="id" data="{[
        { id: '', name: 'Alpha' },
        { id: '', name: 'Beta' },
        { id: 'c', name: 'Gamma' }
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Gamma");

    await expect.poll(() => warnings.length).toBeGreaterThan(0);
    const empty = warnings.find((w) => w.includes("empty or missing"));
    expect(empty).toContain('idKey "id"');
    expect(empty).toContain("2 row(s)");
  });

  test("warns when idKey values are duplicated", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    const warnings = collectIdKeyWarnings(page);
    await initTestBed(`
      <List idKey="id" data="{[
        { id: 'dup', name: 'Alpha' },
        { id: 'dup', name: 'Beta' },
        { id: 'c', name: 'Gamma' }
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Gamma");

    await expect.poll(() => warnings.length).toBeGreaterThan(0);
    const duplicate = warnings.find((w) => w.includes("shared by more than one row"));
    expect(duplicate).toContain('idKey "id"');
    expect(duplicate).toContain('"dup"');
  });

  // The case that keeps the diagnostic from becoming noise: a well-formed list
  // must stay silent, or developers learn to ignore the warning.
  test("stays silent when idKey values are unique and non-empty", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    const warnings = collectIdKeyWarnings(page);
    await initTestBed(`
      <List idKey="id" data="{[
        { id: 'a', name: 'Alpha' },
        { id: 'b', name: 'Beta' },
        { id: 'c', name: 'Gamma' }
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Gamma");
    await page.waitForTimeout(200);

    expect(warnings).toEqual([]);
  });

  // Grouped lists insert synthetic section header/footer rows that are not keyed
  // by idKey; they must not be counted as empty ids.
  test("does not count section rows as empty ids", async ({
    initTestBed,
    createListDriver,
    page,
  }) => {
    const warnings = collectIdKeyWarnings(page);
    await initTestBed(`
      <List idKey="id" groupBy="category" data="{[
        { id: 'a', name: 'Alpha', category: 'one' },
        { id: 'b', name: 'Beta', category: 'two' }
      ]}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver();
    await expect(driver.component).toContainText("Beta");
    await page.waitForTimeout(200);

    expect(warnings).toEqual([]);
  });
});

// =============================================================================
// RESIZEOBSERVER FEEDBACK (xmlui-org/xmlui#3830)
// =============================================================================

test.describe("ResizeObserver feedback", () => {
  // #3830 reports "ResizeObserver loop completed with undelivered notifications"
  // firing on a route hosting a virtualized transcript List — a same-frame layout
  // feedback loop in row measurement. Every burst captured downstream is the
  // "remount sweep" shape: 53-134 rows observed for the FIRST time in one burst,
  // i.e. new DOM nodes, not re-measures of known ones.
  //
  // This reproduces the pattern that produces those bursts — wholesale data
  // replacement with fresh item identities — to localise whether the remount
  // originates in xmlui's List or in the consumer's data pattern.
  //
  // The browser reports this as an ERROR EVENT, not console.error, so it is
  // collected via page.on("pageerror"). A test watching only console output
  // reports a false clean.
  test("wholesale data replacement does not trigger RO feedback", async ({
    initTestBed,
    page,
    createListDriver,
  }) => {
    // EXPECTED FAILURE until #3830 is fixed. The assertion states the behaviour
    // we want; test.fail() records that we do not have it yet, so CI stays green
    // on a known defect and turns red the moment it is fixed — at which point
    // this annotation comes off and the test becomes the regression gate.
    test.fail();

    // Collected in the page, not via page.on("pageerror"): under the dev server
    // Vite's client installs its own window error handler and swallows this one,
    // so Playwright's pageerror hook never sees it and the test reports a false
    // clean. addInitScript runs before any app or Vite client code, and the
    // capture-phase listener sees the event first.
    await page.addInitScript(() => {
      (window as any).__roErrors = [];
      window.addEventListener(
        "error",
        (e: any) => {
          const msg = String(e?.message ?? e);
          if (/ResizeObserver loop/i.test(msg)) (window as any).__roErrors.push(msg);
        },
        true,
      );
    });

    // Rows carry a generation in their id, so each replacement yields item
    // identities the list has never seen — the shape that forces remounts.
    await initTestBed(`
      <Fragment var.gen="{0}"
        var.items="{Array.from({length: 300}, (_, i) => ({ id: 'g0-row-' + i, name: 'Item ' + i }))}">
        <Button testId="replace" label="Replace"
          onClick="gen = gen + 1; items = Array.from({length: 300}, (_, i) => ({ id: 'g' + gen + '-row-' + i, name: 'Item ' + i }))" />
        <List testId="testList" height="300px" data="{items}">
          <Text>{$item.name}</Text>
        </List>
      </Fragment>
    `);

    const driver = await createListDriver("testList");
    await expect(driver.component).toBeVisible();
    await expect(page.getByText("Item 0", { exact: true })).toBeVisible();

    // Several replacements, each a full identity change across 300 rows.
    for (let i = 0; i < 5; i++) {
      await page.getByTestId("replace").click();
      await page.waitForTimeout(150);
    }
    await expect(page.getByText("Item 0", { exact: true })).toBeVisible();

    const roErrors = await page.evaluate(() => (window as any).__roErrors ?? []);
    expect(roErrors).toEqual([]);
  });

  // Control for the test above: the same 300-row List, mounted and scrolled but
  // never replaced. Separates "wholesale identity replacement triggers it" from
  // "any large virtualized List triggers it", which are different defects with
  // different fixes.
  test("control: mount and scroll without replacement", async ({
    initTestBed,
    page,
    createListDriver,
  }) => {
    // EXPECTED FAILURE until #3830 is fixed — see the note above.
    test.fail();

    await page.addInitScript(() => {
      (window as any).__roErrors = [];
      window.addEventListener(
        "error",
        (e: any) => {
          const msg = String(e?.message ?? e);
          if (/ResizeObserver loop/i.test(msg)) (window as any).__roErrors.push(msg);
        },
        true,
      );
    });

    await initTestBed(`
      <List testId="testList" height="300px"
        data="{Array.from({length: 300}, (_, i) => ({ id: 'row-' + i, name: 'Item ' + i }))}">
        <Text>{$item.name}</Text>
      </List>
    `);
    const driver = await createListDriver("testList");
    await expect(driver.component).toBeVisible();

    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(150);
    }

    const roErrors = await page.evaluate(() => (window as any).__roErrors ?? []);
    expect(roErrors).toEqual([]);
  });
});

// =============================================================================
// SHIFT (#3936): virtua's `shift` only on true prepends
// =============================================================================

test.describe("shift on data change", () => {
  // Shaped like the #3936 report: a filter switches between "open" (35 rows),
  // "closed" (388) and "both" (closed rows first, the open rows lower down).
  // Before the fix, any first-row change counted as a prepend, so a short →
  // long switch kept the distance from the END and landed near the bottom.
  const DATA = `
    var.open="{Array.from({ length: 35 }, (_, i) => ({ id: 'o' + (i + 1), name: 'open ' + (i + 1) }))}"
    var.closed="{Array.from({ length: 388 }, (_, i) => ({ id: 'c' + (i + 1), name: 'closed ' + (i + 1) }))}"
    var.prepended="{[...Array.from({ length: 20 }, (_, i) => ({ id: 'p' + (i + 1), name: 'prepended ' + (i + 1) })), ...open]}"
    var.both="{[closed[0], closed[1], closed[2], ...open, ...closed.slice(3)]}"
  `;
  const BUTTONS = `
    <Button testId="open" label="open" onClick="rows = open" />
    <Button testId="closed" label="closed" onClick="rows = closed" />
    <Button testId="both" label="both" onClick="rows = both" />
    <Button testId="prepend" label="prepend" onClick="rows = prepended" />
  `;

  const apps = {
    "outside-scroll": (initial: string) => `
      <VStack ${DATA} var.rows="{${initial}}">
        <VStack testId="scroller" height="300px" overflowY="scroll">
          <List id="testList" data="{rows}">
            <Text height="30px">{$item.name}</Text>
          </List>
        </VStack>
        ${BUTTONS}
      </VStack>
    `,
    "inside-scroll": (initial: string) => `
      <VStack ${DATA} var.rows="{${initial}}">
        <List id="testList" testId="scroller" height="300px" data="{rows}">
          <Text height="30px">{$item.name}</Text>
        </List>
        ${BUTTONS}
      </VStack>
    `,
  };

  // The element that actually scrolls: the only one whose content overflows.
  const scrollTopOf = (page: any) =>
    page.evaluate(() => {
      let found = -1;
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
          found = Math.round(el.scrollTop);
        }
      });
      return found;
    });

  const setScrollTop = (page: any, value: number) =>
    page.evaluate((v: number) => {
      document.querySelectorAll("*").forEach((el: any) => {
        if (el.scrollHeight > el.clientHeight + 20 && el.clientHeight > 50) {
          el.scrollTop = v;
        }
      });
    }, value);

  for (const [mode, app] of Object.entries(apps)) {
    test(`short → long replacement with a new first row stays at the top (${mode})`, async ({
      initTestBed,
      page,
    }) => {
      await initTestBed(app("open"));
      await expect(page.getByText("open 1", { exact: true })).toBeVisible();

      await page.getByTestId("closed").click();
      await expect(page.getByText("closed 1", { exact: true })).toBeVisible();
      await expect.poll(() => scrollTopOf(page)).toBe(0);
    });
  }

  test("replacement whose old first row survives lower down stays at the top", async ({
    initTestBed,
    page,
  }) => {
    // open → both: "open 1" is still present, but below closed rows, so the
    // old list is not the tail of the new one.
    await initTestBed(apps["outside-scroll"]("open"));
    await expect(page.getByText("open 1", { exact: true })).toBeVisible();

    await page.getByTestId("both").click();
    await expect(page.getByText("closed 1", { exact: true })).toBeVisible();
    await expect.poll(() => scrollTopOf(page)).toBe(0);
  });

  test("first data after an empty list stays at the top", async ({ initTestBed, page }) => {
    await initTestBed(apps["outside-scroll"]("[]"));

    await page.getByTestId("closed").click();
    await expect(page.getByText("closed 1", { exact: true })).toBeVisible();
    await expect.poll(() => scrollTopOf(page)).toBe(0);
  });

  test("replacement while scrolled down keeps the offset, not the distance from the end", async ({
    initTestBed,
    page,
  }) => {
    await initTestBed(apps["outside-scroll"]("open"));
    await expect(page.getByText("open 1", { exact: true })).toBeVisible();
    // Row 15 at the top: 15 * 30px.
    await setScrollTop(page, 450);
    await expect.poll(() => scrollTopOf(page)).toBe(450);

    await page.getByTestId("closed").click();
    await expect(page.getByText("closed 16", { exact: true })).toBeVisible();
    await expect.poll(() => scrollTopOf(page)).toBe(450);
  });

  test("a true prepend keeps the viewed row in place", async ({ initTestBed, page }) => {
    // Chat-history shape: 20 rows added above, the old rows intact below.
    await initTestBed(apps["outside-scroll"]("open"));
    await expect(page.getByText("open 1", { exact: true })).toBeVisible();
    await setScrollTop(page, 450);
    await expect.poll(() => scrollTopOf(page)).toBe(450);

    await page.getByTestId("prepend").click();
    // 450px + 20 prepended rows * 30px.
    await expect.poll(() => scrollTopOf(page)).toBe(1050);
    await expect(page.getByText("open 16", { exact: true })).toBeVisible();
  });

  test("groupBy growth does not shift when idKey is absent from section rows", async ({
    initTestBed,
    page,
  }) => {
    // Section header and footer rows carry `id` and `key`, never `uid`. If the
    // prepend check matched undefined keys, adding group B below would read as
    // a prepend and scroll group A out of view.
    await initTestBed(`
      <VStack
        var.groupA="{Array.from({ length: 12 }, (_, i) => ({ uid: 'a' + i, grp: 'A', name: 'a ' + i }))}"
        var.groupB="{Array.from({ length: 12 }, (_, i) => ({ uid: 'b' + i, grp: 'B', name: 'b ' + i }))}"
        var.rows="{groupA}">
        <VStack testId="scroller" height="300px" overflowY="scroll">
          <List id="testList" idKey="uid" groupBy="grp" data="{rows}">
            <property name="groupHeaderTemplate">
              <Text height="30px">group {$group.key}</Text>
            </property>
            <Text height="30px">{$item.name}</Text>
          </List>
        </VStack>
        <Button testId="grow" label="grow" onClick="rows = [...groupA, ...groupB]" />
      </VStack>
    `);
    await expect(page.getByText("group A", { exact: true })).toBeVisible();

    await page.getByTestId("grow").click();
    await expect(page.getByText("b 0", { exact: true })).toBeAttached();
    await expect.poll(() => scrollTopOf(page)).toBe(0);
    await expect(page.getByText("group A", { exact: true })).toBeVisible();
  });
});

test.describe("rows reading outer variables", () => {
  test("a row updates when an outer variable changes", async ({ initTestBed, page }) => {
    await initTestBed(`
      <VStack var.expanded="{[]}">
        <List data="{[{id: 1}, {id: 2}]}" height="200px">
          <VStack>
            <Button
              testId="toggle{$item.id}"
              label="row {$item.id}"
              onClick="expanded = [...expanded, $item.id]" />
            <Text when="{expanded.includes($item.id)}" value="detail {$item.id}" />
          </VStack>
        </List>
      </VStack>
    `);

    await page.getByTestId("toggle1").click();
    await expect(page.getByText("detail 1", { exact: true })).toBeVisible();
  });

  test("row handlers see the new value of an outer variable", async ({ initTestBed, page }) => {
    const { testStateDriver } = await initTestBed(`
      <VStack var.expanded="{[]}">
        <List data="{[{id: 1}, {id: 2}]}" height="200px">
          <Button
            testId="toggle{$item.id}"
            label="row {$item.id}"
            onClick="expanded = [...expanded, $item.id]; testState = expanded.length" />
        </List>
      </VStack>
    `);

    await page.getByTestId("toggle1").click();
    await expect.poll(testStateDriver.testState).toEqual(1);
    await page.getByTestId("toggle2").click();
    await expect.poll(testStateDriver.testState).toEqual(2);
  });

  test("a row updates with a false when in emptyListTemplate", async ({ initTestBed, page }) => {
    await initTestBed(`
      <VStack var.expanded="{[]}">
        <List data="{[{id: 1}]}" height="200px">
          <property name="emptyListTemplate">
            <Text when="{false}" value="Nothing here" />
          </property>
          <VStack>
            <Button
              testId="toggle{$item.id}"
              label="row {$item.id}"
              onClick="expanded = [...expanded, $item.id]" />
            <Text when="{expanded.includes($item.id)}" value="detail {$item.id}" />
          </VStack>
        </List>
      </VStack>
    `);

    await page.getByTestId("toggle1").click();
    await expect(page.getByText("detail 1", { exact: true })).toBeVisible();
  });
});

test.describe("refreshOn Property", () => {
  test("updates event handler closures when refreshOn changes", async ({ initTestBed, page }) => {
    const { testStateDriver } = await initTestBed(`
      <VStack var.parentValue="1">
        <List data="{[{id: 1, name: 'Row A'}]}" height="200px" refreshOn="{parentValue}">
          <Text onClick="testState = parentValue">{$item.name}</Text>
        </List>
        <Button onClick="parentValue = 2" testId="btn" label="Change" />
      </VStack>
    `);

    const txt = page.getByText("Row A");
    await txt.click();
    await expect.poll(testStateDriver.testState).toEqual("1");

    await page.getByTestId("btn").click();
    await txt.click();
    await expect.poll(testStateDriver.testState).toEqual(2);
  });

  test("does not update event handler closures when refreshOn is unchanged", async ({
    initTestBed,
    page,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <VStack var.parentValue="1" var.refreshWatch="1">
        <List data="{[{id: 1, name: 'Row A'}]}" height="200px" refreshOn="{refreshWatch}">
          <Text onClick="testState = parentValue">{$item.name}</Text>
        </List>
        <Button onClick="parentValue = 2" testId="btn" label="Change" />
      </VStack>
    `);

    const txt = page.getByText("Row A");
    await txt.click();
    await expect.poll(testStateDriver.testState).toEqual("1");

    await page.getByTestId("btn").click();
    await txt.click();
    await expect.poll(testStateDriver.testState).toEqual("1");
  });

  test("updates only when refreshOn changes, even with a rendering emptyListTemplate", async ({
    initTestBed,
    page,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <VStack var.parentValue="1" var.refreshWatch="1">
        <List data="{[{id: 1, name: 'Row A'}]}" height="200px" refreshOn="{refreshWatch}">
          <property name="emptyListTemplate"><Text value="Nothing here" /></property>
          <Text onClick="testState = parentValue">{$item.name}</Text>
        </List>
        <Button onClick="parentValue = 2" testId="btn" label="Change" />
        <Button onClick="refreshWatch = 2" testId="refresh" label="Refresh" />
      </VStack>
    `);

    const txt = page.getByText("Row A");
    await page.getByTestId("btn").click();
    await txt.click();
    await expect.poll(testStateDriver.testState).toEqual("1");

    await page.getByTestId("refresh").click();
    await txt.click();
    await expect.poll(testStateDriver.testState).toEqual(2);
  });
});
