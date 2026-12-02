import { expect, test } from "../../testing/fixtures";

// =============================================================================
// OPEN/CLOSE TESTS
// =============================================================================

test.describe("Open/Close", () => {
  test("defers child DataSource requests until opened (#2673)", async ({ page, initTestBed }) => {
    let modalRequests = 0;
    await page.route("**/api/modal-2673-data", async (route) => {
      modalRequests++;
      await route.fulfill({ json: { message: "Dialog data loaded" } });
    });
    await page.route("**/api/modal-2673-ready", async (route) => {
      await route.fulfill({ json: { message: "Page data loaded" } });
    });

    await initTestBed(`
      <Fragment>
        <ModalDialog id="modal" title="Deferred data">
          <DataSource id="dialogData" url="/api/modal-2673-data" />
          <Text testId="dialog-data">{dialogData.value.message}</Text>
        </ModalDialog>
        <DataSource id="pageData" url="/api/modal-2673-ready" />
        <Text testId="page-data">{pageData.value.message}</Text>
        <Button onClick="modal.open()">Open dialog</Button>
      </Fragment>
    `);

    // Let an independent DataSource finish while the dialog is still closed,
    // rather than sampling the counter immediately after mounting the app.
    await expect(page.getByTestId("page-data")).toHaveText("Page data loaded");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const openButton = page.getByRole("button", { name: "Open dialog", exact: true });
    await expect(openButton).toBeVisible();
    const requestsWhileClosed = modalRequests;

    await openButton.click();
    await expect(page.getByRole("dialog", { name: "Deferred data" })).toBeVisible();
    await expect(page.getByTestId("dialog-data")).toHaveText("Dialog data loaded");
    expect(modalRequests).toBeGreaterThan(0);

    // #2673: children can be absent from the DOM while their DataSource still
    // fetches. Count requests, not just DOM nodes, to catch that side effect.
    expect(requestsWhileClosed).toBe(0);
  });

  test("re-opening refetches a child DataSource (#2673)", async ({ page, initTestBed }) => {
    let modalRequests = 0;
    await page.route("**/api/modal-2673-reopen", async (route) => {
      modalRequests++;
      await route.fulfill({ json: { message: `Load ${modalRequests}` } });
    });

    await initTestBed(`
      <Fragment>
        <ModalDialog id="modal" title="Deferred data">
          <DataSource id="dialogData" url="/api/modal-2673-reopen" />
          <Text testId="dialog-data">{dialogData.value.message}</Text>
          <Button onClick="modal.close()">Close dialog</Button>
        </ModalDialog>
        <Button onClick="modal.open()">Open dialog</Button>
      </Fragment>
    `);

    const openButton = page.getByRole("button", { name: "Open dialog", exact: true });
    await openButton.click();
    await expect(page.getByTestId("dialog-data")).toHaveText("Load 1");
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(modalRequests).toBe(1);

    // The DataSource mounts with the open dialog's content and is disposed when
    // the dialog closes, so each opening fetches again.
    await openButton.click();
    await expect(page.getByTestId("dialog-data")).toHaveText("Load 2");
    expect(modalRequests).toBe(2);
  });

  test("Imperative open - without params", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open modal (imperative)</Button>
        <ModalDialog id="modal">
          <Text testId="textInModal">Hello</Text>
        </ModalDialog>
      </Fragment>
    `);

    await expect(page.getByTestId("textInModal")).not.toBeVisible();
    await page.getByTestId("button").click();
    await expect(page.getByTestId("textInModal")).toBeVisible();
  });

  test("Imperative open - with param inside", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open('PARAM_VALUE')">open modal (imperative)</Button>
        <ModalDialog id="modal">
          <Text testId="textInModal">{$param}</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("button").click();
    await expect(page.getByTestId("textInModal")).toHaveText("PARAM_VALUE");
  });

  test("Imperative open - with multiple param inside", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open('PARAM_VALUE1', 'PARAM_VALUE2')">open modal (imperative)</Button>
        <ModalDialog id="modal">
          <Text testId="textInModal1">{$params[0]}</Text>
          <Text testId="textInModal2">{$params[1]}</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("button").click();
    await expect(page.getByTestId("textInModal1")).toHaveText("PARAM_VALUE1");
    await expect(page.getByTestId("textInModal2")).toHaveText("PARAM_VALUE2");
  });

  test("Imperative open - with param in title", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open('PARAM_VALUE')">open modal (imperative)</Button>
        <ModalDialog id="modal" title="{$param}"/>
      </Fragment>
    `);

    await page.getByTestId("button").click();
    await expect(page.getByTestId("modal").getByRole("heading")).toHaveText("PARAM_VALUE");
  });

  test("Preserves $item context variable from Table Column", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Table data='{[
        {id: 1, company: "Acme Corp", order: 1},
      ]}'>
        <Column>
          <ModalDialog id="dialog" testId="dialog" title="{$item.company}">
            <Text testId="modal-text">{JSON.stringify($item)}</Text>
          </ModalDialog>
          <Button testId="btn-{$itemIndex}" onClick="dialog.open()">{$item.company}</Button>
        </Column>
      </Table>
    `);

    // Test first row
    await page.getByTestId("btn-0").click();
    const modal = page.getByTestId("dialog");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText("Acme Corp");
  });

  test("Declarative open/close", async ({ page, initTestBed }) => {
    await initTestBed(`
    <Fragment var.isOpen="{false}">
      <Button testId="button" onClick="isOpen = true">open modal</Button>
      <ModalDialog when="{isOpen}" onClose="isOpen = false" testId="modal">
        <Text testId="textInModal">Hello</Text>
      </ModalDialog>
      <Text testId="isOpen">{isOpen + ''}</Text>
    </Fragment>
  `);

    await expect(page.getByTestId("textInModal")).not.toBeVisible();
    await expect(page.getByTestId("isOpen")).toHaveText("false");
    await page.getByTestId("button").click();
    await expect(page.getByTestId("textInModal")).toBeVisible();
    await expect(page.getByTestId("isOpen")).toHaveText("true");
    //click modal close button
    await page.getByTestId("modal").getByRole("button").click();
    await expect(page.getByTestId("textInModal")).not.toBeVisible();
    await expect(page.getByTestId("isOpen")).toHaveText("false");
  });

  test("closeOnClickAway=true closes dialog when clicking outside", async ({
    page,
    initTestBed,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" closeOnClickAway="true">
          <Text testId="content">content</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("content")).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(page.getByTestId("content")).not.toBeVisible();
  });

  test("closeOnClickAway=false keeps dialog open when clicking outside", async ({
    page,
    initTestBed,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" closeOnClickAway="false">
          <Text testId="content">content</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("content")).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(page.getByTestId("content")).toBeVisible();
  });

  test("onClose fires when clicking outside with closeOnClickAway=true", async ({
    page,
    initTestBed,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" closeOnClickAway="true" onClose="testState = 'closed'">
          <Text testId="content">content</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("content")).toBeVisible();
    await page.mouse.click(20, 20);
    await expect.poll(testStateDriver.testState).toEqual("closed");
  });

  test("maxWidth works", async ({ page, initTestBed, createModalDialogDriver }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open modal (imperative)</Button>
        <ModalDialog id="modal" maxWidth="250px">
          <Text testId="textInModal">Hello</Text>
        </ModalDialog>
      </Fragment>
    `);

    const modal = await createModalDialogDriver("modal");

    await expect(modal.component).not.toBeVisible();
    await expect(page.getByTestId("textInModal")).not.toBeVisible();
    await page.getByTestId("button").click();
    await expect(modal.component).toBeVisible();
    await expect(modal.component).toHaveCSS("max-width", "250px");
    await expect(page.getByTestId("textInModal")).toBeVisible();
  });

  test("backgroundColor works", async ({ page, initTestBed, createModalDialogDriver }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open modal (imperative)</Button>
        <ModalDialog id="modal" backgroundColor="rgb(255, 255, 0)">
          <Text testId="textInModal">Hello</Text>
        </ModalDialog>
      </Fragment>
    `);

    const modal = await createModalDialogDriver("modal");

    await page.getByTestId("button").click();
    await expect(modal.component).toBeVisible();
    await expect(modal.component).toHaveCSS("background-color", "rgb(255, 255, 0)");
    await expect(page.getByTestId("textInModal")).toBeVisible();
  });


  test("modal is scrollable in fullScreen mode and hides background content", async ({ page, initTestBed, createModalDialogDriver }) => {
    await initTestBed(`
      <Fragment>
        <!-- Background page content that should be completely hidden by the modal -->
        <VStack testId="pageContent" height="300vh" backgroundColor="lightblue">
          <Button testId="button" onClick="modal.open()">
            open modal
          </Button>
          <Stack height="*" verticalAlignment="end">
              <Text testId="pageBottomText">
                  Should be hidden
              </Text>
          </Stack>
        </VStack>
        <ModalDialog id="modal" fullScreen="{true}">
          <VStack>
            <Text testId="textInModal">
              Content that should be scrollable
            </Text>
            <Stack
              testId="longContent"
              height="300vh"
              verticalAlignment="end">
              <Text testId="bottomText">
                Long content
              </Text>
            </Stack>
          </VStack>
        </ModalDialog>
      </Fragment>
    `);

    const modal = await createModalDialogDriver("modal");

    // Verify page content is initially visible before opening modal
    await expect(page.getByTestId("pageContent")).toBeVisible();
  
    await expect(page.getByTestId("pageEndText")).not.toBeInViewport();
    
    // Open the modal
    await page.getByTestId("button").click();
    await expect(modal.component).toBeVisible();

    
    
    // Verify modal completely covers page content - all page content should be hidden
    await expect(page.getByTestId("textInModal")).toBeVisible();
    await expect(page.getByTestId("bottomText")).not.toBeInViewport();

    await page.getByTestId("bottomText").scrollIntoViewIfNeeded();

    await expect(page.getByTestId("pageBottomText")).not.toBeInViewport();
  });

  // Regression: $param was undefined when used in a <variable> declared as a direct
  // child of ModalDialog. It only worked when nested inside a <Fragment>.
  test("$param is available in variable declared as direct child of ModalDialog", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open('PARAM_VALUE')">open</Button>
        <ModalDialog id="modal">
          <variable name="captured" value="{$param}" />
          <Text testId="result">{captured}</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("button").click();
    await expect(page.getByTestId("result")).toHaveText("PARAM_VALUE");
  });

  test("$param is available in variable declared as direct child of ModalDialog (object param)", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open({host: 'example.com', port: 25})">open</Button>
        <ModalDialog id="modal">
          <variable name="captured" value="{$param}" />
          <Text testId="host">{captured.host}</Text>
          <Text testId="port">{captured.port}</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("button").click();
    await expect(page.getByTestId("host")).toHaveText("example.com");
    await expect(page.getByTestId("port")).toHaveText("25");
  });

  test("variable declared as direct child of ModalDialog updates when modal is reopened with new param", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="btn1" onClick="modal.open('FIRST')">open first</Button>
        <Button testId="btn2" onClick="modal.open('SECOND')">open second</Button>
        <ModalDialog id="modal">
          <variable name="captured" value="{$param}" />
          <Text testId="result">{captured}</Text>
          <Button testId="close" onClick="modal.close()">close</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("btn1").click();
    await expect(page.getByTestId("result")).toHaveText("FIRST");
    await page.getByTestId("close").click();

    await page.getByTestId("btn2").click();
    await expect(page.getByTestId("result")).toHaveText("SECOND");
  });
});

// =============================================================================
// EVENTS AND VAR TESTS
// =============================================================================

test.describe("Events and Vars", () => {
  test("onClose fires and var.counter increments (documented example)", async ({ page, initTestBed }) => {
    await initTestBed(`
      <App>
        <Button testId="open" label="Open Dialog" onClick="myDialog.open()" />
        <ModalDialog
          id="myDialog"
          title="Example Dialog"
          var.counter="{0}"
          onClose="counter++">
          <Text testId="counter">Dialog closed {counter} number of times.</Text>
        </ModalDialog>
      </App>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("counter")).toHaveText("Dialog closed 0 number of times.");
    await page.getByRole("button", { name: "Close" }).click();

    await page.getByTestId("open").click();
    await expect(page.getByTestId("counter")).toHaveText("Dialog closed 1 number of times.");
    await page.getByRole("button", { name: "Close" }).click();

    await page.getByTestId("open").click();
    await expect(page.getByTestId("counter")).toHaveText("Dialog closed 2 number of times.");
  });

  test("onClose fires in inner context, can modify var declared on ModalDialog", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" var.msg="{'initial'}" onClose="msg = 'closed'">
          <Text testId="msg">{msg}</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("msg")).toHaveText("initial");
    await page.getByRole("button", { name: "Close" }).click();

    await page.getByTestId("open").click();
    await expect(page.getByTestId("msg")).toHaveText("closed");
  });

  test("onOpen fires when dialog opens", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" var.opened="{0}" onOpen="opened++">
          <Text testId="opened">{opened}</Text>
          <Button testId="close" onClick="modal.close()">close</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("opened")).toHaveText("1");
    await page.getByTestId("close").click();

    await page.getByTestId("open").click();
    await expect(page.getByTestId("opened")).toHaveText("2");
  });

  test("onClose returning false prevents close", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" onClose="return false">
          <Text testId="content">content</Text>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("content")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByTestId("content")).toBeVisible();
  });

  test("setDirty and getDirty expose the dialog dirty state", async ({
    page,
    initTestBed,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal">
          <Button testId="markDirty" onClick="modal.setDirty(true)">mark dirty</Button>
          <Button testId="markClean" onClick="modal.setDirty(false)">mark clean</Button>
          <Button testId="readDirty" onClick="testState = modal.getDirty()">read dirty</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await page.getByTestId("readDirty").click();
    await expect.poll(testStateDriver.testState).toEqual(false);

    await page.getByTestId("markDirty").click();
    await page.getByTestId("readDirty").click();
    await expect.poll(testStateDriver.testState).toEqual(true);

    await page.getByTestId("markClean").click();
    await page.getByTestId("readDirty").click();
    await expect.poll(testStateDriver.testState).toEqual(false);
  });

  test("dirtyChanged event fires when dialog dirty state changes", async ({
    page,
    initTestBed,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <Fragment var.events="{[]}">
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          onDirtyChanged="(dirty) => { events.push(dirty); testState = events; }">
          <Button testId="markDirty" onClick="modal.setDirty(true)">mark dirty</Button>
          <Button testId="markClean" onClick="modal.setDirty(false)">mark clean</Button>
        </ModalDialog>
        <Button testId="read" onClick="testState = events">read</Button>
      </Fragment>
    `);

    await page.getByTestId("read").click();
    await expect.poll(testStateDriver.testState).toEqual([]);

    await page.getByTestId("open").click();
    await page.getByTestId("markDirty").click();
    await expect.poll(testStateDriver.testState).toEqual([true]);

    await page.getByTestId("markDirty").click();
    await expect.poll(testStateDriver.testState).toEqual([true]);

    await page.getByTestId("markClean").click();
    await expect.poll(testStateDriver.testState).toEqual([true, false]);

    await page.getByTestId("markClean").click();
    await expect.poll(testStateDriver.testState).toEqual([true, false]);
  });

  test("dirty dialog asks for confirmation before closing", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          confirmCloseTitle="Unsaved Draft"
          canCloseMessage="Discard your draft?"
          confirmCloseLabel="Discard"
          cancelCloseLabel="Keep Editing">
          <Text testId="content">content</Text>
          <Button testId="markDirty" onClick="modal.setDirty(true)">mark dirty</Button>
          <Button testId="apiClose" onClick="modal.close()">close via api</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await page.getByTestId("markDirty").click();
    await page.getByTestId("modal").getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Unsaved Draft")).toBeVisible();
    await expect(page.getByText("Discard your draft?")).toBeVisible();

    await page.getByRole("button", { name: "Keep Editing" }).click();
    await expect(page.getByTestId("content")).toBeVisible();

    await page.getByTestId("apiClose").click();
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByTestId("content")).not.toBeVisible();
  });

  test("skipDirtyConfirmation lets dirty dialog close without confirmation", async ({
    page,
    initTestBed,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          skipDirtyConfirmation="true"
          canCloseMessage="Discard your draft?"
          confirmCloseLabel="Discard"
          cancelCloseLabel="Keep Editing">
          <Text testId="content">content</Text>
          <Button testId="markDirty" onClick="modal.setDirty(true)">mark dirty</Button>
          <Button testId="readDirty" onClick="testState = modal.getDirty()">read dirty</Button>
          <Button testId="apiClose" onClick="modal.close()">close via api</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await page.getByTestId("markDirty").click();
    await page.getByTestId("readDirty").click();
    await expect.poll(testStateDriver.testState).toEqual(true);

    await page.getByTestId("apiClose").click();
    await expect(page.getByText("Discard your draft?")).not.toBeVisible();
    await expect(page.getByTestId("content")).not.toBeVisible();
  });

  test("clean dialog closes without confirmation", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          canCloseMessage="Discard your draft?"
          confirmCloseLabel="Discard"
          cancelCloseLabel="Keep Editing">
          <Text testId="content">content</Text>
          <Button testId="apiClose" onClick="modal.close()">close via api</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await page.getByTestId("apiClose").click();
    await expect(page.getByText("Discard your draft?")).not.toBeVisible();
    await expect(page.getByTestId("content")).not.toBeVisible();
  });

  test("willClose returning false prevents close and skips dirty confirmation", async ({
    page,
    initTestBed,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          canCloseMessage="Discard your draft?"
          onWillClose="testState = 'willClose'; return false">
          <Text testId="content">content</Text>
          <Button testId="markDirty" onClick="modal.setDirty(true)">mark dirty</Button>
          <Button testId="apiClose" onClick="modal.close()">close via api</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await page.getByTestId("markDirty").click();
    await page.getByTestId("apiClose").click();

    await expect.poll(testStateDriver.testState).toEqual("willClose");
    await expect(page.getByText("Discard your draft?")).not.toBeVisible();
    await expect(page.getByTestId("content")).toBeVisible();
  });

  test("willClose returning true allows dirty dialog to close without confirmation", async ({
    page,
    initTestBed,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          canCloseMessage="Discard your draft?"
          onWillClose="return true">
          <Text testId="content">content</Text>
          <Button testId="markDirty" onClick="modal.setDirty(true)">mark dirty</Button>
          <Button testId="apiClose" onClick="modal.close()">close via api</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await page.getByTestId("markDirty").click();
    await page.getByTestId("apiClose").click();

    await expect(page.getByText("Discard your draft?")).not.toBeVisible();
    await expect(page.getByTestId("content")).not.toBeVisible();
  });

  test("nested Form dirty state prompts before ModalDialog closes", async ({
    page,
    initTestBed,
    createFormItemDriver,
    createTextBoxDriver,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          testId="modal"
          canCloseMessage="Discard form changes?"
          confirmCloseLabel="Discard"
          cancelCloseLabel="Keep Editing">
          <Form id="profileForm">
            <FormItem label="Name" bindTo="name" testId="nameField" />
          </Form>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    const nameItem = await createFormItemDriver("nameField");
    const nameInput = await createTextBoxDriver(nameItem.input);
    await nameInput.field.fill("Jane");

    await page.getByTestId("modal").getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Discard form changes?")).toBeVisible();

    await page.getByRole("button", { name: "Keep Editing" }).click();
    await expect(page.getByTestId("modal")).toBeVisible();

    await page.getByTestId("modal").getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByTestId("modal")).not.toBeVisible();
  });

  test("skipDirtyConfirmation lets nested Form dirty state close without confirmation", async ({
    page,
    initTestBed,
    createFormItemDriver,
    createTextBoxDriver,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          testId="modal"
          skipDirtyConfirmation="true"
          canCloseMessage="Discard form changes?"
          confirmCloseLabel="Discard"
          cancelCloseLabel="Keep Editing">
          <Form id="profileForm">
            <FormItem label="Name" bindTo="name" testId="nameField" />
          </Form>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    const nameItem = await createFormItemDriver("nameField");
    const nameInput = await createTextBoxDriver(nameItem.input);
    await nameInput.field.fill("Jane");

    await page.getByTestId("modal").getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Discard form changes?")).not.toBeVisible();
    await expect(page.getByTestId("modal")).not.toBeVisible();
  });

  test("nested Form dirty state fires ModalDialog dirtyChanged", async ({
    page,
    initTestBed,
    createFormItemDriver,
    createTextBoxDriver,
  }) => {
    const { testStateDriver } = await initTestBed(`
      <Fragment var.events="{[]}">
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          onDirtyChanged="(dirty) => { events.push(dirty); testState = events; }">
          <Form id="profileForm">
            <FormItem label="Name" bindTo="name" testId="nameField" />
            <Button testId="markClean" label="Mark Clean" onClick="profileForm.setDirty(false)" />
          </Form>
        </ModalDialog>
        <Button testId="read" onClick="testState = events">read</Button>
      </Fragment>
    `);

    await page.getByTestId("read").click();
    await expect.poll(testStateDriver.testState).toEqual([]);

    await page.getByTestId("open").click();
    const nameItem = await createFormItemDriver("nameField");
    const nameInput = await createTextBoxDriver(nameItem.input);
    await nameInput.field.fill("Jane");
    await expect.poll(testStateDriver.testState).toEqual([true]);

    await page.getByTestId("markClean").click();
    await expect.poll(testStateDriver.testState).toEqual([true, false]);
  });

  test("nested Form setDirty false clears ModalDialog dirty guard", async ({
    page,
    initTestBed,
    createFormItemDriver,
    createTextBoxDriver,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog
          id="modal"
          testId="modal"
          canCloseMessage="Discard form changes?"
          confirmCloseLabel="Discard"
          cancelCloseLabel="Keep Editing">
          <Form id="profileForm">
            <FormItem label="Name" bindTo="name" testId="nameField" />
            <Button testId="markClean" label="Mark Clean" onClick="profileForm.setDirty(false)" />
          </Form>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    const nameItem = await createFormItemDriver("nameField");
    const nameInput = await createTextBoxDriver(nameItem.input);
    await nameInput.field.fill("Jane");
    await page.getByTestId("markClean").click();

    await page.getByTestId("modal").getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Discard form changes?")).not.toBeVisible();
    await expect(page.getByTestId("modal")).not.toBeVisible();
  });

  test("var on ModalDialog persists across open/close cycles", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="open" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" var.count="{0}">
          <Button testId="increment" onClick="count++">increment</Button>
          <Text testId="count">{count}</Text>
          <Button testId="close" onClick="modal.close()">close</Button>
        </ModalDialog>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("count")).toHaveText("0");
    await page.getByTestId("increment").click();
    await page.getByTestId("increment").click();
    await expect(page.getByTestId("count")).toHaveText("2");
    await page.getByTestId("close").click();

    // Reopen: count should persist
    await page.getByTestId("open").click();
    await expect(page.getByTestId("count")).toHaveText("2");
  });

  test("declarative onClose can modify ancestor var", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment var.isOpen="{false}">
        <Button testId="open" onClick="isOpen = true">open</Button>
        <ModalDialog when="{isOpen}" onClose="isOpen = false">
          <Text testId="content">content</Text>
        </ModalDialog>
        <Text testId="state">{isOpen + ''}</Text>
      </Fragment>
    `);

    await page.getByTestId("open").click();
    await expect(page.getByTestId("content")).toBeVisible();
    await expect(page.getByTestId("state")).toHaveText("true");
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByTestId("content")).not.toBeVisible();
    await expect(page.getByTestId("state")).toHaveText("false");
  });
});

// =============================================================================
// BEHAVIORS AND PARTS TESTS
// =============================================================================

test.describe("Behaviors and Parts", () => {
  test("handles tooltip", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" tooltip="Tooltip text" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `);
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByTestId("modal")).toBeVisible();
    
    const component = page.locator("[data-part-id='content']");
    await component.hover();
    const tooltip = page.getByRole("tooltip");
    
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText("Tooltip text");
  });

  test("tooltip with markdown content", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" tooltipMarkdown="**Bold text**" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `);
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByTestId("modal")).toBeVisible();
    
    const component = page.locator("[data-part-id='content']");
    await component.hover();
    const tooltip = page.getByRole("tooltip");
    
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator("strong")).toHaveText("Bold text");
  });

  test.fixme("handles variant", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" variant="CustomVariant" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `, {
      testThemeVars: {
        "backgroundColor-ModalDialog-CustomVariant": "rgb(255, 0, 0)",
      },
    });
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();

    const component = page.getByTestId("modal");
    await expect(component).toHaveCSS("background-color", "rgb(255, 0, 0)");
  });

  test.fixme("variant applies custom theme variables", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" variant="CustomVariant" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `, {
      testThemeVars: {
        "backgroundColor-ModalDialog-CustomVariant": "rgb(0, 255, 0)",
      },
    });
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();

    const component = page.getByTestId("modal");
    await expect(component).toHaveCSS("background-color", "rgb(0, 255, 0)");
  });

  test("animation behavior", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" animation="fadeIn" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `);
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    
    const component = page.getByTestId("modal");
    await expect(component).toBeVisible();
  });

  test("can select part: 'title'", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `);
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();

    const titlePart = page.locator("[data-part-id='title']");
    await expect(titlePart).toBeVisible();
    await expect(titlePart).toHaveText("Modal Title");
  });

  test("can select part: 'content'", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" title="Modal Title">
          <Text>Modal content</Text>
        </ModalDialog>
      </Fragment>
    `);
    // Open the modal
    await page.getByTestId("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    
    const contentPart = page.locator("[data-part-id='content']");
    await expect(contentPart).toBeVisible();
    await expect(contentPart.getByText("Modal content")).toBeVisible();
  });

  test.fixme("parts are present when variant is added", async ({ page, initTestBed }) => {
    await initTestBed(`
      <ModalDialog testId="test" variant="CustomVariant" title="Modal Title">
        <Text>Modal content</Text>
      </ModalDialog>
    `, {
      testThemeVars: {
        "borderColor-ModalDialog-CustomVariant": "rgb(255, 0, 0)",
      },
    });
    
    const contentPart = page.locator("[data-part-id='content']");
    const titlePart = page.locator("[data-part-id='title']");
    
    await expect(contentPart).toHaveCSS("border-color", "rgb(255, 0, 0)");
    await expect(titlePart).toBeVisible();
    await expect(contentPart).toBeVisible();
  });

  test.fixme("all behaviors combined with parts", async ({ page, initTestBed }) => {
    await initTestBed(`
      <ModalDialog 
        testId="test" 
        variant="CustomVariant"
        animation="fadeIn"
        title="Modal Title"
      >
        <Text>Modal content</Text>
      </ModalDialog>
    `, {
      testThemeVars: {
        "backgroundColor-ModalDialog-CustomVariant": "rgb(255, 0, 0)",
      },
    });
    
    const contentPart = page.locator("[data-part-id='content']");
    const titlePart = page.locator("[data-part-id='title']");
    
    // Verify variant applied
    await expect(contentPart).toHaveCSS("background-color", "rgb(255, 0, 0)");
    
    // Verify parts are visible
    await expect(titlePart).toBeVisible();
    await expect(contentPart).toBeVisible();
  });
});

// =============================================================================
// THEME VARIABLE TESTS
// =============================================================================

test.describe("Theme Variables", () => {
  test("applies title theme variables", async ({ page, initTestBed }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" title="Styled Title">
          <Text>Content</Text>
        </ModalDialog>
      </Fragment>
    `, {
      testThemeVars: {
        "textColor-title-ModalDialog": "rgb(255, 0, 0)",
        "fontSize-title-ModalDialog": "32px",
        "fontWeight-title-ModalDialog": "700",
      },
    });

    await page.getByTestId("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();

    // The style is applied to the header element inside the title part
    const titleHeader = page.locator("[data-part-id='title'] header");
    await expect(titleHeader).toBeVisible();
    
    await expect(titleHeader).toHaveCSS("color", "rgb(255, 0, 0)");
    await expect(titleHeader).toHaveCSS("font-size", "32px");
    await expect(titleHeader).toHaveCSS("font-weight", "700");
  });

  test("applies border theme variable (shorthand cascades to all sides)", async ({
    page,
    initTestBed,
    createModalDialogDriver,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" title="Bordered">
          <Text>Content</Text>
        </ModalDialog>
      </Fragment>
    `, {
      testThemeVars: {
        "border-ModalDialog": "3px solid rgb(0, 128, 255)",
      },
    });

    await page.getByTestId("button").click();
    const modal = await createModalDialogDriver("modal");
    await expect(modal.component).toBeVisible();

    for (const side of ["top", "right", "bottom", "left"]) {
      await expect(modal.component).toHaveCSS(`border-${side}-width`, "3px");
      await expect(modal.component).toHaveCSS(`border-${side}-style`, "solid");
      await expect(modal.component).toHaveCSS(`border-${side}-color`, "rgb(0, 128, 255)");
    }
  });

  test("applies individual border width/style/color theme variables", async ({
    page,
    initTestBed,
    createModalDialogDriver,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" title="Bordered">
          <Text>Content</Text>
        </ModalDialog>
      </Fragment>
    `, {
      testThemeVars: {
        "borderWidth-ModalDialog": "2px",
        "borderStyle-ModalDialog": "dashed",
        "borderColor-ModalDialog": "rgb(255, 0, 0)",
      },
    });

    await page.getByTestId("button").click();
    const modal = await createModalDialogDriver("modal");
    await expect(modal.component).toBeVisible();

    await expect(modal.component).toHaveCSS("border-top-width", "2px");
    await expect(modal.component).toHaveCSS("border-top-style", "dashed");
    await expect(modal.component).toHaveCSS("border-top-color", "rgb(255, 0, 0)");
  });

  test("applies borderRadius theme variable", async ({
    page,
    initTestBed,
    createModalDialogDriver,
  }) => {
    await initTestBed(`
      <Fragment>
        <Button testId="button" onClick="modal.open()">open</Button>
        <ModalDialog id="modal" title="Rounded">
          <Text>Content</Text>
        </ModalDialog>
      </Fragment>
    `, {
      testThemeVars: {
        "borderRadius-ModalDialog": "20px",
      },
    });

    await page.getByTestId("button").click();
    const modal = await createModalDialogDriver("modal");
    await expect(modal.component).toBeVisible();
    await expect(modal.component).toHaveCSS("border-top-left-radius", "20px");
  });
});
