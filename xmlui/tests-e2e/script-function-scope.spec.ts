import { expect, test } from "../src/testing/fixtures";

// =============================================================================
// SCRIPT FUNCTION SCOPE (#3940)
// =============================================================================
//
// Functions declared in Main.xmlui (inline `<script>` or `Main.xmlui.xs`) are local to Main: a
// user-defined component cannot call them, and its own same-named function wins below a
// container that declares a `var.` (repro B, verified). Repro A, a Main.xmlui.xs function that
// assigns an App var from under `Tabs` > `Items`, is still open (expected failure below). Each
// repro runs twice: with the functions in a Main.xmlui.xs code-behind (the test bed's
// `codeBehind` option) and inline in a `<script>` tag.

// --- Repro A: a function called inside Items (below VStack var > Tabs) assigns a parent var.
const BUMP2_FUNCTION = `function bump2(n) { a2 = a2 + n; }`;
const REPRO_A_BODY = `
  <Text testId="result" value="RESULT direct={a1} viaFunction={a2} viaFunctionNoTabs={a3}" />
  <VStack var.y1="{1}"><Tabs><TabItem label="A1">
    <Items data="{[1]}"><Timer once="true" initialDelay="300" interval="300" onTick="a1 = a1 + 1" /></Items>
  </TabItem></Tabs></VStack>
  <VStack var.y2="{1}"><Tabs><TabItem label="A2">
    <Items data="{[1]}"><Timer once="true" initialDelay="300" interval="300" onTick="bump2(1)" /></Items>
  </TabItem></Tabs></VStack>
  <VStack var.y3="{1}">
    <Items data="{[1]}"><Timer once="true" initialDelay="300" interval="300" onTick="a3 = a3 + 1" /></Items>
  </VStack>
`;

// --- Repro B: inside a component, a container with a var. must not resolve Main's functions.
// --- `fn ? fn() : '(undefined)'` instead of the issue's `fn() || '(undefined)'`, which would
// --- throw on a missing function; `typeof fn` is not usable because script functions are
// --- stored as parsed trees, not JS functions.
const MAIN_FUNCTIONS = `
  function whoami() { return 'Main'; }
  function onlyInMain() { return 'Main-only'; }
`;
const PROBE_COMPONENT = `
  <Component name="Probe" var.r1="(none)" var.r2="(none)" var.r3="(none)" var.r4="(none)" var.r5="(none)">
    <script>
      function whoami() { return 'Probe'; }
      function onlyInProbe() { return 'Probe-only'; }
    </script>
    <Text testId="timers" value="RESULT root: whoami={r1} onlyInMain={r4} | inVStackVar: whoami={r2} onlyInMain={r3} onlyInProbe={r5}" />
    <Timer once="true" initialDelay="300" interval="300"
      onTick="r1 = whoami(); r4 = onlyInMain ? onlyInMain() : '(undefined)';" />
    <VStack var.z="{1}">
      <Timer once="true" initialDelay="300" interval="300"
        onTick="r2 = whoami(); r3 = onlyInMain ? onlyInMain() : '(undefined)'; r5 = onlyInProbe ? onlyInProbe() : '(undefined)';" />
    </VStack>
    <VStack>
      <Text testId="plain" value="RESULT plainVStack: {whoami()}" />
    </VStack>
  </Component>
`;
const EXPECTED_B_TIMERS =
  "RESULT root: whoami=Probe onlyInMain=(undefined) | inVStackVar: whoami=Probe onlyInMain=(undefined) onlyInProbe=Probe-only";

test.describe("Script function scope", () => {
  test("assigns a parent var from a Main.xmlui.xs function below VStack var > Tabs > Items", async ({
    page,
    initTestBed,
  }) => {
    // EXPECTED FAILURE, the remaining half of #3940: Main.xmlui.xs functions are no longer app
    // globals (the component test below passes), but a handler under VStack var > Tabs > Items
    // still receives `bump2` without its closure and throws `Left value variable (a2) not found
    // in the scope`. The inline <script> twin of this test passes, so the route is specific to
    // code-behind `functions` and lies outside the global layer (narrowing / closure scope).
    test.fail();
    const consoleMessages: string[] = [];
    page.on("console", (msg) => consoleMessages.push(msg.text()));

    // noFragmentWrapper: the test bed otherwise attaches the code-behind to its Fragment wrapper,
    // one container above the App that declares a2; in an app Main.xmlui.xs and the App's vars
    // share the App container, which is the shape the issue reports.
    await initTestBed(`<App var.a1="{0}" var.a2="{0}" var.a3="{0}">${REPRO_A_BODY}</App>`, {
      codeBehind: BUMP2_FUNCTION,
      noFragmentWrapper: true,
    });

    await expect(page.getByTestId("result")).toHaveText(
      "RESULT direct=1 viaFunction=1 viaFunctionNoTabs=1",
    );
    expect(consoleMessages.filter((m) => m.includes("Left value variable"))).toEqual([]);
  });

  test("assigns a parent var from an inline <script> function below VStack var > Tabs > Items", async ({
    page,
    initTestBed,
  }) => {
    const consoleMessages: string[] = [];
    page.on("console", (msg) => consoleMessages.push(msg.text()));

    await initTestBed(`
      <App var.a1="{0}" var.a2="{0}" var.a3="{0}">
        <script>${BUMP2_FUNCTION}</script>
        ${REPRO_A_BODY}
      </App>
    `);

    await expect(page.getByTestId("result")).toHaveText(
      "RESULT direct=1 viaFunction=1 viaFunctionNoTabs=1",
    );
    expect(consoleMessages.filter((m) => m.includes("Left value variable"))).toEqual([]);
  });

  test("component functions win over Main.xmlui.xs functions, which are not visible in a component", async ({
    page,
    initTestBed,
  }) => {
    await initTestBed(`<App><Probe /></App>`, {
      codeBehind: MAIN_FUNCTIONS,
      components: [PROBE_COMPONENT],
    });

    await expect(page.getByTestId("timers")).toHaveText(EXPECTED_B_TIMERS);
    await expect(page.getByTestId("plain")).toHaveText("RESULT plainVStack: Probe");
  });

  test("component functions win over Main's inline <script> functions, which are not visible in a component", async ({
    page,
    initTestBed,
  }) => {
    await initTestBed(`<App><script>${MAIN_FUNCTIONS}</script><Probe /></App>`, {
      components: [PROBE_COMPONENT],
    });

    await expect(page.getByTestId("timers")).toHaveText(EXPECTED_B_TIMERS);
    await expect(page.getByTestId("plain")).toHaveText("RESULT plainVStack: Probe");
  });

  test("a Globals.xs function still resolves inside a compound component below a var. container", async ({
    page,
    initTestBed,
  }) => {
    await initTestBed(
      `
      <App>
        <Text testId="atRoot">{describeCount()}</Text>
        <Probe />
      </App>
    `,
      {
        components: [
          `
      <Component name="Probe">
        <VStack var.z="{1}">
          <Text testId="inComponent">{describeCount()}</Text>
        </VStack>
      </Component>
    `,
        ],
        globalsXs: `
      var count = 6 * 7;

      function describeCount() {
        return 'count is ' + count;
      }
    `,
      },
    );

    await expect(page.getByTestId("atRoot")).toHaveText("count is 42");
    await expect(page.getByTestId("inComponent")).toHaveText("count is 42");
  });

  test("a Main.xmlui.xs function named like a Globals.xs variable does not overwrite the variable", async ({
    page,
    initTestBed,
  }) => {
    // The discriminator for "which entry-point functions are globals" must be the Globals.xs
    // function names, not the combined variable + function names; with the combined set the
    // Main function `count` would be admitted and the globals merge would replace the variable.
    // Read inside a component only: within Main itself the code-behind's `count` is the nearer
    // declaration and shadows the global, which is the scoping rule, not the bug.
    await initTestBed(
      `
      <App>
        <Probe />
      </App>
    `,
      {
        codeBehind: `function count() { return 'shadow'; }`,
        components: [
          `
      <Component name="Probe">
        <VStack var.z="{1}">
          <Text testId="inComponent">{count}</Text>
        </VStack>
      </Component>
    `,
        ],
        globalsXs: `var count = 6 * 7;`,
      },
    );

    await expect(page.getByTestId("inComponent")).toHaveText("42");
  });
});
