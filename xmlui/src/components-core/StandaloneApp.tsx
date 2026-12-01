import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Root } from "react-dom/client";
import ReactDOM from "react-dom/client";

import toast from "react-hot-toast";
import yaml from "js-yaml";

import type { StandaloneAppDescription, StandaloneJsonConfig } from "./abstractions/standalone";
import type { ComponentDef, CompoundComponentDef } from "../abstractions/ComponentDefs";

import "../index.scss";
import { AppRoot } from "./rendering/AppRoot";
import { normalizePath } from "./utils/misc";
import { ApiInterceptorProvider } from "./interception/ApiInterceptorProvider";
import { EMPTY_OBJECT } from "./constants";
import {
  errReportComponent,
  errReportMessage,
  errReportModuleErrors,
  errReportScriptError,
  xmlUiMarkupToComponent,
} from "./xmlui-parser";
import { useIsomorphicLayoutEffect } from "./utils/hooks";
import {
  codeBehindFileExtension,
  componentFileExtension,
} from "../parsers/xmlui-parser/fileExtensions";
import { Parser } from "../parsers/scripting/Parser";
import {
  collectCodeBehindFromSourceWithImports,
  removeCodeBehindTokensFromTree,
  type CodeBehindCollectionOptions,
} from "../parsers/scripting/code-behind-collect";
import { ModuleResolver } from "../parsers/scripting/ModuleResolver";
import type { ModuleFetcher } from "../parsers/scripting/types";
import { ScriptExtractor } from "../parsers/scripting/ScriptExtractor";
import type { XmluiParserOptions } from "../parsers/xmlui-parser/parser";
import { ComponentRegistry } from "../components/ComponentProvider";
import { checkXmlUiMarkup, type MetadataHandler, visitComponent } from "./markup-check";
import StandaloneExtensionManager from "./StandaloneExtensionManager";
import { builtInThemes } from "./theming/ThemeProvider";
import type { Extension } from "../abstractions/ExtensionDefs";
import {
  getStandaloneValidationSeverity,
  printComponentValidationIssues,
  StandaloneValidationSeverity,
  validateStandaloneAppTypeContracts,
  validationErrorsComponent,
} from "./type-contracts/standalone-validation";
import { collectedComponentMetadata } from "../components/collectedComponentMetadata";
import type { ThemeDefinition, ThemeTone } from "../abstractions/ThemingDefs";
import type {
  ComponentCompilation,
  ProjectCompilation,
} from "../abstractions/scripting/Compilation";
import { evalBinding } from "./script-runner/eval-tree-sync";
import type {
  BindingTreeEvaluationContext,
  EvalTreeOptions,
} from "./script-runner/BindingTreeEvaluationContext";
import {
  applyStrictCompilationSetting,
  createBindingEvalOptions,
} from "./script-runner/eval-options";
import { MetadataProvider } from "../language-server/services/common/metadata-utils";
import type { CollectedDeclarations } from "./script-runner/ScriptingSourceTree";
import { SsgEnvProvider } from "./rendering/SsgEnvContext";
import { clearLocalStorage, getAllLocalStorage } from "./appContext/local-storage-functions";
import { GLOBAL_FUNCTION_NAMES } from "./state/global-variables";
import { computeUsesForTree } from "./optimization/computedUses";
import { collectEventFlagReads, EVENT_FLAG_READS } from "./optimization/eventFlagReads";
import { getOptimizerMetadata } from "./optimization/metadataLookup";
import { createDebugSourceUrl } from "./script-compiler/source";
import { applyBuildScriptCompilationSettings } from "./script-compiler/build-settings";

const MAIN_FILE = "Main." + componentFileExtension;
const MAIN_CODE_BEHIND_FILE = "Main." + codeBehindFileExtension;
const GLOBALS_FILE = "Globals.xs";
const GLOBALS_XS_BUILT_RESOURCE = "/src/Globals.xs";
const CONFIG_FILE = "config.json";

const metadataProvider = new MetadataProvider(collectedComponentMetadata);

/**
 * Resolves component metadata for the computedUses optimizer at runtime.
 * Delegates to the unified lookup that covers both public and internal
 * (engine-only) components — no explicit per-type exceptions required.
 */
function resolveOptimizerMetadata(type: string) {
  return getOptimizerMetadata(type);
}

function mergeRecordsOrUndefined<T extends Record<string, any>>(
  ...records: Array<T | undefined | null>
): T | undefined {
  const merged = Object.assign({}, ...records.filter(Boolean));
  return Object.keys(merged).length > 0 ? (merged as T) : undefined;
}

function firstNonEmptyRecord<T extends Record<string, any>>(
  ...records: Array<T | undefined | null>
): T | undefined {
  return records.find((record) => !!record && Object.keys(record).length > 0);
}

function optionalRecordField<K extends string, T extends Record<string, any>>(
  key: K,
  record: T | undefined,
): Partial<Record<K, T>> {
  return record ? ({ [key]: record } as Record<K, T>) : {};
}

type StandaloneScriptParserOptions = XmluiParserOptions & {
  sourceMaps?: CodeBehindCollectionOptions["sourceMaps"];
};

/** True when the app is served by `xmlui start` (see `createXmluiAppDefines`). */
function isDevServedApp(): boolean {
  const env = import.meta.env as Record<string, any> | undefined;
  return env?.VITE_XMLUI_DEV_SERVER === "true" || env?.DEV === true;
}

/**
 * The shadow-collision probe (`warnShadowedLocalComponentFiles`) costs one request per
 * built-in tag the app uses, and each one 404s on a normal deployment. It is an authoring
 * aid, so it runs only for a dev-served app or when `xsVerbose` is on (#3822).
 */
export function shouldProbeShadowedComponentFiles(devServed: boolean, xsVerbose: unknown): boolean {
  return devServed || xsVerbose === true;
}

function mergeStandaloneXmluiConfig(
  appGlobals: Record<string, any> | undefined,
  xmluiConfig: Record<string, any> | undefined,
): Record<string, any> {
  const merged: Record<string, any> = { ...(appGlobals ?? {}) };
  if (xmluiConfig) {
    for (const key of Object.keys(xmluiConfig)) {
      if (xmluiConfig[key] !== undefined) {
        merged[key] = xmluiConfig[key];
      }
    }
  }
  // --- Settings stated in `xmlui.config.json` arrive as app defines; they win over the
  // --- app description. See `script-compiler/build-settings`.
  const withBuildSettings = applyBuildScriptCompilationSettings(merged);
  applyStrictCompilationSetting(withBuildSettings);
  return withBuildSettings;
}

/**
 * The evaluation options for binding expressions the standalone runtime evaluates
 * *outside* a container: `Globals.xs` variable initializers and global function
 * definitions.
 *
 * These sites used to hand-build their evaluation context and pass no options at all,
 * so every global ran interpreted no matter what `compileScripts` said — the same
 * class of gap as #3892, one layer down. `mergeStandaloneXmluiConfig` already folds in
 * whatever `xmlui.config.json` stated, so this reads one answer for the whole app.
 */
export function createStandaloneBindingEvalOptions(
  config?: Pick<StandaloneJsonConfig, "appGlobals" | "xmluiConfig">,
): EvalTreeOptions {
  return createBindingEvalOptions({
    xmluiConfig: mergeStandaloneXmluiConfig(config?.appGlobals, config?.xmluiConfig),
  } as any);
}

function createStandaloneScriptParserOptions(
  config?: Pick<StandaloneJsonConfig, "appGlobals" | "xmluiConfig">,
): StandaloneScriptParserOptions {
  const xmluiConfig = mergeStandaloneXmluiConfig(config?.appGlobals, config?.xmluiConfig);
  const compileScripts = xmluiConfig.compileScripts === true;
  return {
    compileScripts,
    reportCompileFallbacks: xmluiConfig.reportCompileFallbacks === true,
    // --- Source maps are a dev-server affordance, not an app setting: `xmlui start`
    // --- marks the app as dev-served and nothing else turns them on.
    ...(compileScripts && isDevServedApp() ? { sourceMaps: "external" as const } : {}),
  };
}

function createStandaloneCodeBehindCollectionOptions(
  moduleName: string,
  sourceText: string,
  parserOptions: StandaloneScriptParserOptions = {},
  sourceOrigin?: CodeBehindCollectionOptions["sourceOrigin"],
): CodeBehindCollectionOptions | undefined {
  if (!parserOptions.compileScripts) {
    return undefined;
  }
  return {
    compileScripts: true,
    reportCompileFallbacks: parserOptions.reportCompileFallbacks,
    sourceMaps: parserOptions.sourceMaps,
    sourceIdPrefix: moduleName,
    sourceUrl: createDebugSourceUrl(moduleName),
    displayName: moduleName,
    sourceText,
    sources: [
      {
        id: moduleName,
        url: createDebugSourceUrl(moduleName),
        displayName: moduleName,
        sourceText: sourceOrigin?.sourceText ?? sourceText,
      },
    ],
    sourceOrigin,
  };
}

/**
 * Creates a MetadataHandler that delegates component lookups to either a
 * MetadataProvider or a ComponentRegistry. Memoizes lookups to avoid
 * redundant work when multiple properties are queried for the same
 * component during a single traversal.
 */
function createMetadataHandler(
  resolver: MetadataProvider | ComponentRegistry,
): MetadataHandler {
  const cache = new Map<string, any>();
  const isRegistry = resolver instanceof ComponentRegistry;
  const getComp = (name: string) => {
    if (!cache.has(name)) {
      const comp = isRegistry
        ? (resolver as ComponentRegistry).lookupComponentRenderer(name)
        : (resolver as MetadataProvider).getComponent(name);
      cache.set(name, comp);
    }
    return cache.get(name);
  };
  return {
    componentRegistered: (comp) => {
      if (isRegistry) {
        return (resolver as ComponentRegistry).hasComponent(comp);
      }
      return getComp(comp) != null;
    },
    getComponentProps: (comp) => {
      const c = getComp(comp);
      return (c?.getMetadata?.() || c?.descriptor || c)?.props || {};
    },
    getComponentEvents: (comp) => {
      if (isRegistry) {
        return null as any;
      }
      const c = getComp(comp);
      return (c?.getMetadata?.() || c?.descriptor || c)?.events || {};
    },
    acceptArbitraryProps: () => true,
    getComponentValidator: () => null,
  };
}

/**
 * Re-runs the computed-uses optimizer over the entire application tree.
 * Used when app-global names are updated or when cross-.xs imports
 * are newly resolved.
 *
 * Two-pass analysis:
 *  Pass 1 — analyze every compound component body independently to collect
 *            its computedGlobalUses (globals read inside its template).
 *  Pass 2 — analyze the main entry-point tree (and re-analyze compound bodies)
 *            with an enhanced metadataLookup that surfaces each compound's
 *            globalDepsUsed to ancestor nodes. This ensures that when a compound
 *            like InProgressPanel reads a global (e.g. isFileOperationInProgress)
 *            via `when`, its ancestors include that global in their own
 *            computedGlobalUses — so ComponentWrapper propagates globalVars
 *            updates through the full chain.
 *
 * Without pass 1, ancestors analyzing a call-site node (e.g. `<InProgressPanel />`)
 * cannot see globals read inside InProgressPanel's own component body. After §11
 * clears hasUnresolvableImports and enables narrowing, ancestors omit those globals,
 * blocking re-renders for them (progress panel never becomes visible).
 */
function recomputeUsesForApp(
  appDef: StandaloneAppDescription,
  appGlobalNames: ReadonlySet<string> | undefined,
) {
  const entryPoint = appDef.entryPoint as ComponentDef;
  if (!entryPoint) {
    return;
  }
  const effectiveAppGlobalNames = getEffectiveAppGlobalNames(entryPoint, appGlobalNames);

  // Pass 1: analyze all compound component bodies to collect their globalDepsUsed.
  const compoundGlobalDeps = new Map<string, ReadonlySet<string>>();
  appDef.components?.forEach((compound) => {
    if (compound.component) {
      computeUsesForTree(compound.component, resolveOptimizerMetadata, effectiveAppGlobalNames);
      if (compound.name && compound.component.computedGlobalUses?.length) {
        compoundGlobalDeps.set(compound.name, new Set(compound.component.computedGlobalUses));
      }
    }
  });

  // Pass 2: build an enhanced metadataLookup that folds compound globalDepsUsed
  // into the OptimizerMetadataView, then re-analyze the full tree.
  const enhancedMetadata = compoundGlobalDeps.size > 0
    ? (type: string) => {
        const base = resolveOptimizerMetadata(type);
        const globalDeps = compoundGlobalDeps.get(type);
        if (!globalDeps) return base;
        return base ? { ...base, globalDepsUsed: globalDeps } : { globalDepsUsed: globalDeps };
      }
    : resolveOptimizerMetadata;

  computeUsesForTree(entryPoint, enhancedMetadata, effectiveAppGlobalNames);
  appDef.components?.forEach((compound) => {
    if (compound.component) {
      computeUsesForTree(compound.component, enhancedMetadata, effectiveAppGlobalNames);
    }
  });
}

/**
 * Records on the entry point which of its `functions` are app globals.
 *
 * `entryPoint.functions` ends up holding Main's own code-behind functions AND the Globals.xs
 * functions (`transformMainXsToGlobalTags` merges the latter in, so call this after it). The
 * entry point's container adds its functions to the global layer (`useGlobalVariables`), and
 * without this list it would export Main.xmlui.xs functions app-wide too (#3940). The list rides
 * on the `functions` record under the GLOBAL_FUNCTION_NAMES symbol; see its doc for why.
 */
function withGlobalFunctionNames(
  entryPoint: ComponentDef,
  appGlobalNames: ReadonlySet<string> | undefined,
): ComponentDef {
  if (!entryPoint.functions) {
    return entryPoint;
  }
  const globalFunctionNames = Object.keys(entryPoint.functions).filter(
    (name) => appGlobalNames?.has(name) ?? false,
  );
  return {
    ...entryPoint,
    functions: { ...entryPoint.functions, [GLOBAL_FUNCTION_NAMES]: globalFunctionNames },
  };
}

function getEffectiveAppGlobalNames(
  entryPoint: ComponentDef,
  appGlobalNames: ReadonlySet<string> | undefined,
): ReadonlySet<string> {
  const markupGlobalNames = Object.keys(entryPoint.globalVars ?? {}).filter(
    (name) => !name.startsWith("__"),
  );
  if (markupGlobalNames.length === 0) {
    return appGlobalNames ?? new Set<string>();
  }
  return new Set([...(appGlobalNames ?? []), ...markupGlobalNames]);
}

// ---------------------------------------------------------------------------
// Storage escape hatch — runs at module-init time, BEFORE React or the router
// are instantiated. By the time BrowserRouter reads globalThis.location the
// param has already been stripped; HashRouter and MemoryRouter are unaffected.
// Uses globalThis instead of window so this module is safe to import in
// Node.js / SSR environments where window is undefined.
// ---------------------------------------------------------------------------

/**
 * Registers `globalThis.XMLUI_RESET_STORAGE` and `globalThis.XMLUI_GET_STORAGE`
 * console helpers.
 *
 * Called once at module-init time when a browser environment is detected.
 * Extracted into a function so the SSR guard is a single top-level check.
 */
function initStorageGlobals(): void {
  // globalThis.XMLUI_RESET_STORAGE(key?) — callable from the browser console.
  // Clears the matching localStorage entries and reloads the page.
  (globalThis as any).XMLUI_RESET_STORAGE = (key?: string) => {
    clearLocalStorage(key);
    globalThis.location.reload();
  };

  // Diagnostic: globalThis.XMLUI_GET_STORAGE() — returns all current localStorage entries
  // as a plain object (values JSON-parsed where possible).
  (globalThis as any).XMLUI_GET_STORAGE = () => getAllLocalStorage();
}

if (typeof globalThis.window !== "undefined") {
  initStorageGlobals();
}

type RuntimeProps = {
  default?: any;
  component?: ComponentDef | CompoundComponentDef;
  file?: string;
  src?: string;
};

/** Properties of the standalone app. */
type StandaloneAppProps = {
  /** The standalone app description (the engine renders this definition). */
  appDef?: StandaloneAppDescription;

  /** Global variables passed to the app. */
  appGlobals?: Record<string, any>;

  /** In E2E tests, components can be decorated with test IDs. */
  decorateComponentsWithTestId?: boolean;

  /** Whether debugging is enabled. */
  debugEnabled?: boolean;

  /** The runtime environment of the standalone app (for pre-compiled apps). */
  runtime?: RuntimeProps;

  /** The object responsible for managing the standalone components. */
  extensionManager?: StandaloneExtensionManager;

  /** If true, the app waits for the API interceptor to be ready. */
  waitForApiInterceptor?: boolean;

  /** Helmet context for managing document head. */
  helmetContext?: Record<string, unknown>;

  /** Child elements to render inside the app. */
  children?: ReactNode;

  /**
   * Base path for island mode: the folder containing Main.xmlui and other
   * resources, resolved relative to the host page URL (e.g. "./bio").
   * When set, all file fetches are rooted at this folder instead of the
   * document root, and the app uses an isolated memory router.
   */
  basePath?: string;
};

/**
 * This React component represents a standalone app that implements a web
 * application with xmlui components. A StandaloneApp instance uses a
 * AppRoot wrapped into an ApiInterceptor.
 *
 * AppRoot is responsible for rendering the app (using an internal
 * representation); ApiInterceptor can emulate some backend functionality
 * running in the browser.
 */
function StandaloneApp({
  appDef,
  appGlobals: globals,
  decorateComponentsWithTestId,
  debugEnabled = false,
  runtime,
  extensionManager,
  waitForApiInterceptor = false,
  helmetContext,
  children,
  basePath = "",
}: StandaloneAppProps) {
  // --- Fetch all files constituting the standalone app, including components,
  // --- themes, and other artifacts. Display the app version numbers in the
  // --- console.
  const { standaloneApp, projectCompilation, globalVars } = useStandalone(
    appDef,
    runtime,
    extensionManager,
    basePath,
  );
  usePrintVersionNumber(standaloneApp);

  // --- Display build errors from the vite-xmlui-plugin if any exist
  useEffect(() => {
    const buildErrors: Array<{ importingFile: string; importedModule: string; errors: any[] }> = [];

    // --- Collect module errors from all runtime items (moduleErrors is a direct property on the module)
    Object.entries(runtime || {}).forEach(([key, module]: [string, any]) => {
      if (module?.moduleErrors && Object.keys(module.moduleErrors).length > 0) {
        Object.entries(module.moduleErrors).forEach(([modulePath, errors]: [string, any]) => {
          buildErrors.push({
            importingFile: key,
            importedModule: modulePath,
            errors: errors,
          });
        });
      }
    });

    // --- Display collected errors in console
    if (buildErrors.length > 0) {
      console.group("🔴 Build Errors Found");
      buildErrors.forEach(({ importingFile, importedModule, errors }) => {
        console.group(`${importingFile} imports ${importedModule}`);
        errors.forEach((err: any) => {
          console.error(`  [${err.code}] Line ${err.line}:${err.column} - ${err.text}`);
        });
        console.groupEnd();
      });
      console.groupEnd();
    }
  }, [runtime]);

  // Helper to filter out internal metadata (__tree_* keys) from globalVars.
  const filterGlobalVars = (vars: Record<string, any>): Record<string, any> => {
    const filtered: Record<string, any> = {};
    for (const [key, value] of Object.entries(vars)) {
      if (!key.startsWith("__")) {
        filtered[key] = value;
      }
    }
    return filtered;
  };

  const {
    apiInterceptor,
    name,
    appGlobals,
    xmluiConfig,
    defaultTheme,
    defaultTone,
    resources,
    resourceMap,
    entryPoint,
    components,
    themes,
    sources,
    icons,
  } = standaloneApp || {};

  // Allow per-browser-session opt-in to xsVerbose via localStorage, so an
  // in-app diagnostic toggle can flip tracing without editing config.json.
  // Key namespace `xmlui:*` keeps the surface bounded and discoverable.
  // Re-read when the app's config changes (a new app mounts).
  const lsOverrides = useMemo(() => {
    const overrides: Record<string, any> = {};
    if (typeof localStorage !== "undefined") {
      try {
        if (localStorage.getItem("xmlui:xsVerbose") === "true") {
          overrides.xsVerbose = true;
        }
        const lsLogMax = localStorage.getItem("xmlui:xsVerboseLogMax");
        if (lsLogMax !== null && !Number.isNaN(Number(lsLogMax))) {
          overrides.xsVerboseLogMax = Number(lsLogMax);
        }
      } catch {
        // localStorage may throw in sandboxed/private contexts; ignore.
      }
    }
    return overrides;
  }, [appGlobals, xmluiConfig]);

  // --- Tracing reads `xmluiConfig` (AppContent's `_xsLogs` setup, test-id decoration
  // --- below), so the overrides must land there, and win over the config's own value,
  // --- including an explicit `xsVerbose: false` (#3969). They stay in globalProps too.
  const effectiveXmluiConfig = useMemo(
    () =>
      Object.keys(lsOverrides).length > 0 ? { ...(xmluiConfig ?? {}), ...lsOverrides } : xmluiConfig,
    [xmluiConfig, lsOverrides],
  );

  const globalProps = useMemo(() => {
    return {
      name: name,
      ...(appGlobals || {}),
      ...(globals || {}),
      ...lsOverrides,
      // --- Which `<event>InProgress` flags the app can read, computed from the very definitions
      // --- rendered here. Event handlers skip writing the others, each of which would redraw
      // --- the handler's owner twice per run (#3941). A symbol keeps it out of markup.
      [EVENT_FLAG_READS]: entryPoint
        ? collectEventFlagReads([entryPoint, ...(components ?? [])])
        : undefined,
    };
  }, [appGlobals, globals, name, entryPoint, components, lsOverrides]);

  const themesWithExtensions = useMemo(
    () => [
      ...(themes || []),
      ...(extensionManager?.registeredExtensions?.flatMap((ext) => ext.themes ?? []) ?? []),
    ],
    [themes, extensionManager],
  );

  let contributes = useMemo(() => {
    return {
      compoundComponents: components,
      themes: themesWithExtensions,
    };
  }, [components, themesWithExtensions]);

  if (!standaloneApp) {
    // --- Problems found, the standalone app cannot run
    return null;
  }

  // --- The app may use a mocked API already defined in `globalThis.XMLUI_MOCK_API`
  // --- or within the standalone app's definition, in `apiInterceptor`.
  const mockedApi =
    // @ts-ignore
    typeof globalThis.window !== "undefined" && (globalThis as any).XMLUI_MOCK_API
      ? (globalThis as any).XMLUI_MOCK_API
      : apiInterceptor;

  // --- Components can be decorated with test IDs used in end-to-end tests.
  // --- This flag checks the environment if the app runs in E2E test mode.
  // --- Also enable when xsVerbose is true (for inspector support).
  const xsVerbose = effectiveXmluiConfig?.xsVerbose ?? appGlobals?.xsVerbose;
  const shouldDecorateWithTestId =
    decorateComponentsWithTestId ||
    xsVerbose === true ||
    // @ts-ignore
    (typeof globalThis.window !== "undefined" ? (globalThis as any).XMLUI_MOCK_TEST_ID : false);

  // --- An app can turn off the default hash routing.
  const useHashBasedRouting =
    xmluiConfig?.useHashBasedRouting ?? appGlobals?.useHashBasedRouting ?? true;

  return (
    <ApiInterceptorProvider
      interceptor={mockedApi}
      useHashBasedRouting={useHashBasedRouting}
      waitForApiInterceptor={waitForApiInterceptor}
    >
      <SsgEnvProvider>
        <AppRoot
          projectCompilation={projectCompilation}
          decorateComponentsWithTestId={shouldDecorateWithTestId}
          node={entryPoint!}
          standalone={true}
          debugEnabled={debugEnabled}
          previewMode={!!basePath}
          // @ts-ignore
          routerBaseName={
            basePath
              ? ""
              : typeof globalThis.window !== "undefined"
                ? (globalThis as any).__PUBLIC_PATH || ""
                : ""
          }
          globalProps={globalProps}
          xmluiConfig={effectiveXmluiConfig}
          globalVars={filterGlobalVars(globalVars)}
          defaultTheme={defaultTheme}
          defaultTone={defaultTone as ThemeTone}
          resources={resources}
          resourceMap={resourceMap}
          sources={sources}
          extensionManager={extensionManager}
          contributes={contributes}
          icons={icons}
          helmetContext={helmetContext}
        >
          {children}
        </AppRoot>
      </SsgEnvProvider>
    </ApiInterceptorProvider>
  );
}

// --- This type represents the parsed structure of a component markup of
// --- code-behind file (for further processing)
type ParsedResponse = {
  // --- The component definition (it may be a compound component)
  component?: ComponentDef | CompoundComponentDef;

  // --- The optional code-behind source code of the component
  codeBehind?: CollectedDeclarations;

  // --- Inline component definitions collected from an entrypoint file
  inlineComponents?: CompoundComponentDef[];

  // --- The optional source code of the component (for debugging or learning purposes)
  src?: string;

  // --- The optional file name of the component (for debugging or learning purposes)
  file?: string;

  // --- The flag indicating if the component has errors
  hasError?: boolean;
};

/**
 * Validates that a response is not HTML (which would indicate the server
 * returned index.html instead of the requested file, a common SPA behavior).
 * Returns the response object if valid, or throws an error if it's HTML.
 *
 * Checks:
 * 1. Content-Type header for "text/html"
 * 2. If no Content-Type, checks if text starts with "<!DOCTYPE html>" or "<html"
 *
 * @param response The response to validate
 * @returns The response object if valid
 * @throws If the response is HTML or fetch failed
 */
async function validateResponseIsNotHtml(response: Response): Promise<Response> {
  if (!response.ok) {
    throw new Error(`Failed to fetch ${response.url}`);
  }

  const contentType = response.headers.get("content-type")?.toLowerCase();
  if (contentType?.includes("text/html")) {
    throw new Error(
      `Failed to fetch ${response.url} - server returned HTML instead of expected content`,
    );
  }

  if (!contentType) {
    const clonedResponse = response.clone();
    const reader = clonedResponse.body?.getReader();

    if (reader) {
      const decoder = new TextDecoder();
      const maxProbeChars = 256;
      let probeText = "";

      try {
        while (probeText.length < maxProbeChars) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }

          probeText += decoder.decode(value, { stream: true }).toLowerCase();
        }
      } finally {
        reader.releaseLock();
      }

      probeText = probeText.trimStart();
      if (probeText.startsWith("<!doctype html") || probeText.startsWith("<html")) {
        throw new Error(
          `Failed to fetch ${response.url} - server returned HTML instead of expected content`,
        );
      }
    }
  }

  return response;
}

/**
 * This function parses the response of a fetch retrieving the contents of a
 * component markup file.
 * @param response The response coming from the fetch
 * @returns If parsing is successful, it returns the parsed response containing
 * the component definition. Otherwise, it returns a component definition that
 * displays the errors.
 */
async function resolveInlineComponentCodeBehindFromFetch(
  inlineComponents: CompoundComponentDef[],
  entrypointUrl: string,
  parserOptions: StandaloneScriptParserOptions = {},
): Promise<void> {
  for (const inlineComponent of inlineComponents) {
    if (!inlineComponent.codeBehind) {
      continue;
    }
    try {
      const codeBehindUrl = new URL(inlineComponent.codeBehind, entrypointUrl).toString();
      const response = await fetchWithoutCache(codeBehindUrl);
      const validatedResponse = await validateResponseIsNotHtml(response);
      const code = await validatedResponse.text();
      const moduleFetcher: ModuleFetcher = async (modulePath: string) => {
        const moduleUrl = new URL(modulePath, codeBehindUrl).toString();
        const moduleResponse = await fetchWithoutCache(moduleUrl);
        const validatedModuleResponse = await validateResponseIsNotHtml(moduleResponse);
        return await validatedModuleResponse.text();
      };
      const codeBehind = await collectCodeBehindFromSourceWithImports(
        codeBehindUrl,
        code,
        moduleFetcher,
        createStandaloneCodeBehindCollectionOptions(codeBehindUrl, code, parserOptions),
      );
      removeCodeBehindTokensFromTree(codeBehind);
      inlineComponent.component = {
        ...inlineComponent.component,
        ...optionalRecordField(
          "vars",
          mergeRecordsOrUndefined(inlineComponent.component.vars, codeBehind.vars),
        ),
        ...optionalRecordField(
          "functions",
          firstNonEmptyRecord(codeBehind.functions, inlineComponent.component.functions),
        ),
        scriptError: codeBehind.moduleErrors,
      };
      (inlineComponent as any).codeBehindSource = code;
      (inlineComponent as any).resolvedCodeBehind = codeBehindUrl;
    } catch (e) {
      console.warn(
        `[xmlui] Failed to load inline component code-behind "${inlineComponent.codeBehind}" from ${entrypointUrl}.`,
        e,
      );
    }
  }
}

async function parseComponentMarkupResponse(
  response: Response,
  parserOptions: StandaloneScriptParserOptions = {},
): Promise<ParsedResponse> {
  const validatedResponse = await validateResponseIsNotHtml(response);
  const code = await validatedResponse.text();
  const fileId = response.url;

  let codeBehind: CollectedDeclarations | undefined;

  // --- Extract inline script from markup using ScriptExtractor
  const scriptResult = ScriptExtractor.extractInlineScript(code);
  if (scriptResult) {
    const scriptContent = scriptResult.script;

    try {
      // --- Create a module fetcher for import support
      // --- Note: modulePath is already resolved by ModuleResolver.resolvePath()
      const moduleFetcher: ModuleFetcher = async (modulePath: string) => {
        // --- Normalize the path for consistency across platforms (especially Windows)
        const normalizedPath = normalizePath(modulePath);
        const moduleResponse = await fetchWithoutCache(normalizedPath);
        const validatedResponse = await validateResponseIsNotHtml(moduleResponse);
        return await validatedResponse.text();
      };

      // --- Collect code-behind with import support from inline scripts
      const scriptContentOffset = code.indexOf(scriptContent);
      codeBehind = await collectCodeBehindFromSourceWithImports(
        fileId,
        scriptContent,
        moduleFetcher,
        createStandaloneCodeBehindCollectionOptions(
          fileId,
          scriptContent,
          parserOptions,
          scriptContentOffset >= 0 ? { offset: scriptContentOffset, sourceText: code } : undefined,
        ),
      );
      removeCodeBehindTokensFromTree(codeBehind);
    } catch (e) {
      console.error(`Error collecting imports from inline script in ${fileId}:`, e);
    }
  }

  let { component, inlineComponents, errors, warnings, erroneousCompoundComponentName } =
    xmlUiMarkupToComponent(code, fileId, codeBehind, undefined, parserOptions);
  if (parserOptions.role === "entrypoint" && inlineComponents.length > 0) {
    await resolveInlineComponentCodeBehindFromFetch(inlineComponents, fileId, parserOptions);
  }
  if (warnings.length > 0) {
    console.group(`[xmlui] Warnings in '${fileId}':`);
    warnings.forEach((msg) => console.warn(msg));
    console.groupEnd();
  }
  if (errors.length > 0) {
    const compName =
      erroneousCompoundComponentName ??
      response.url.substring(
        response.url.lastIndexOf("/") + 1,
        response.url.length - ".xmlui".length,
      );
    component = errReportComponent(errors, fileId, compName);
    inlineComponents = [];
  }

  return {
    component,
    inlineComponents,
    src: code,
    file: fileId,
    codeBehind: codeBehind,
    hasError: errors.length > 0,
  };
}

/**
 * This function parses the response of a fetch retrieving the contents of a
 * code-behind file.
 * @param response The response coming from the fetch
 * @returns If parsing is successful, it returns the parsed response containing
 * the code-behind declarations. Otherwise, it returns a component definition that
 * displays the errors.
 */
async function parseCodeBehindResponse(
  response: Response,
  parserOptions: StandaloneScriptParserOptions = {},
): Promise<ParsedResponse> {
  const validatedResponse = await validateResponseIsNotHtml(response);
  const code = await validatedResponse.text();

  const parser = new Parser(code);
  try {
    parser.parseStatements();
  } catch (e) {
    console.error("Error parsing code behind", e);
    // throw new Error(`Failed to fetch ${response.url}`);
    if (parser.errors.length > 0) {
      return {
        component: errReportScriptError(parser.errors[0] as any, response.url),
        file: response.url,
        hasError: true,
      };
    }
  }

  try {
    // --- Create a module fetcher for resolving imports
    const moduleFetcher: ModuleFetcher = async (modulePath: string) => {
      // --- For URLs (buildless apps), use URL resolution; for file paths, use ModuleResolver
      let resolvedPath: string;
      if (response.url.startsWith("http://") || response.url.startsWith("https://")) {
        // --- URL-based resolution for buildless apps
        const baseUrl = new URL(response.url);
        const moduleName = modulePath.startsWith(".") ? modulePath : `./${modulePath}`;
        try {
          const resolvedUrl = new URL(moduleName, baseUrl);
          resolvedPath = resolvedUrl.toString();
        } catch (e) {
          console.error(
            `[moduleFetcher] Failed to resolve URL: ${modulePath} from ${response.url}`,
            e,
          );
          throw new Error(`Failed to resolve module URL: ${modulePath}`);
        }
      } else {
        // --- File path resolution for other cases
        resolvedPath = ModuleResolver.resolvePath(modulePath, response.url);
      }

      // --- ModuleLoader already resolves the path, so we just need to normalize and fetch it
      // --- Normalize the path for consistency across platforms (especially Windows)
      const normalizedPath = normalizePath(modulePath);

      const moduleResponse = await fetchWithoutCache(normalizedPath);
      const validatedResponse = await validateResponseIsNotHtml(moduleResponse);
      return await validatedResponse.text();
    };

    // --- Collect code-behind with import support
    const codeBehind = await collectCodeBehindFromSourceWithImports(
      response.url,
      code,
      moduleFetcher,
      createStandaloneCodeBehindCollectionOptions(response.url, code, parserOptions),
    );
    if (Object.keys(codeBehind.moduleErrors ?? {}).length > 0) {
      return {
        component: errReportModuleErrors(codeBehind.moduleErrors, response.url),
        file: response.url,
        hasError: true,
      };
    }

    // --- Remove the code-behind tokens from the tree shrinking the tree
    removeCodeBehindTokensFromTree(codeBehind);
    const result = {
      src: code,
      codeBehind: codeBehind,
      file: response.url,
    };
    return result;
  } catch (e) {
    console.error("Error collecting code behind", e);
  }
}

// --- Tests is the given path matches the speified file name
function matchesFileName(path: string, fileName: string) {
  return (
    path.endsWith(`/${fileName}.ts`) ||
    path.endsWith(`/${fileName}.js`) ||
    path.endsWith(`/${fileName}.${componentFileExtension}`) ||
    path.endsWith(`/${fileName}.${codeBehindFileExtension}`)
  );
}

// --- Tests if the given path contains the specified folder
function matchesFolder(path: string, folderName: string) {
  return path.includes(`/${folderName}/`);
}

/**
 * This function turns a collection of runtime file declarations into a standalone
 * app description.
 * @param runtime A hash object containing the runtime files. The keys are the file
 * paths and the values are the file contents.
 * @returns The standalone app description.
 *
 * When the standalone app is pre-compiled, each property in `runtime` holds such a
 * pre-compiled item. Otherwise, `runtime` is an empty object.
 *
 * While processing the files here, we can assume they are free from compilation
 * errors, as such errors would be observed in the compile phase.
 */
function resolveRuntime(runtime: Record<string, any>): {
  standaloneApp: StandaloneAppDescription;
  projectCompilation?: ProjectCompilation;
  globalVars?: Record<string, any>;
  appGlobalNames?: ReadonlySet<string>;
  appGlobalFunctionNames?: ReadonlySet<string>;
} {
  // --- Collect the components and their sources. We pass the sources to the standalone app
  // --- so that it can be used for error display and debugging purposes.
  const projectCompilation: ProjectCompilation = {
    entrypoint: {
      filename: "",
      definition: null,
      dependencies: new Set(),
    },
    components: [],
    themes: {},
  };
  const sources: Record<string, string> = {};
  const componentsByFileName: Record<string, CompoundComponentDef> = {};
  const codeBehindsByFileName: Record<string, CollectedDeclarations> = {};
  const inlineComponentEntries: Array<{
    filename: string;
    definition: CompoundComponentDef;
    markupSource?: string;
    codeBehindSource?: string;
  }> = [];
  const themes: Array<ThemeDefinition> = [];

  // --- Some working variables
  let config: StandaloneAppDescription | undefined;
  let entryPoint: ComponentDef | undefined;
  let entryPointCodeBehind: CollectedDeclarations | undefined;
  let globalsXs: CollectedDeclarations | undefined;
  let apiInterceptor: any;

  // --- Process the runtime files
  for (const [key, value] of Object.entries(runtime)) {
    if (matchesFileName(key, "config")) {
      // --- We assume that the config file has a default export and this
      // --- export is the standalone app's configuration.
      config = value.default;
    }

    // --- Globals.xs holds app-wide global variable and function declarations.
    if (key.endsWith("/Globals.xs") && !matchesFolder(key, "components")) {
      // Normalize: Vite builds export the module under `.default`; test fixtures expose the
      // declarations at top level (as `useStandalone` already assumes when it reads this
      // resource). Without this, `appGlobalNames` is empty in the test bed.
      globalsXs = value.default ?? value;
    }

    // --- We assume that the entry point is either named "Main" or "App".
    if (matchesFileName(key, "Main") || matchesFileName(key, "App")) {
      if (key.endsWith(codeBehindFileExtension)) {
        // --- "default" contains the functions and variables declared in the
        // --- code behind file.
        entryPointCodeBehind = value.default;
        if (value.default?.src) {
          projectCompilation.entrypoint.codeBehindSource = value.default.src;
        }
      } else {
        projectCompilation.entrypoint.filename = key;
        // --- "default" contains the component definition, the file index,
        // --- and the source code.
        if (value.default?.component) {
          entryPoint = value.default.component;
          projectCompilation.entrypoint.definition = entryPoint;
        }
        if (value.default?.src) {
          projectCompilation.entrypoint.markupSource = value.default.src;
          // Use key (the actual file path from Vite glob) for consistent source lookups
          sources[key] = value.default.src;
        }
        if (value.default?.inlineComponents) {
          for (const inlineComponent of value.default.inlineComponents as CompoundComponentDef[]) {
            const filename = `${key}#components/${inlineComponent.name}.${componentFileExtension}`;
            inlineComponentEntries.push({
              filename,
              definition: inlineComponent,
              markupSource: value.default?.src,
              codeBehindSource: (inlineComponent as any).codeBehindSource,
            });
            if (value.default?.src) {
              sources[filename] = value.default.src;
            }
          }
        }
      }
    }

    // --- Use API emulation if available
    if (matchesFileName(key, "api")) {
      apiInterceptor = value.default;
    }

    // --- Collect the components and their code behinds
    if (matchesFolder(key, "components")) {
      if (key.endsWith(`.${codeBehindFileExtension}`)) {
        // --- "default" contains the functions and variables declared in the
        // --- component's code behind file.
        codeBehindsByFileName[key] = value.default;
        const componentCompilationForCodeBehind = projectCompilation.components.findLast(
          ({ filename }) => {
            // Compare just the base filenames without extensions
            // This handles cases where filename is an absolute path and key is a module specifier
            const getBaseName = (p: string) => {
              const lastSlash = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
              return lastSlash >= 0 ? p.substring(lastSlash + 1) : p;
            };
            const filenameBase = getBaseName(filename);
            const keyBase = getBaseName(key);
            const idxOfCodeBehindFileExtension = keyBase.lastIndexOf(codeBehindFileExtension);
            const idxOfComponentFileExtension = filenameBase.lastIndexOf(componentFileExtension);
            const extensionlessFilenamesMatch =
              filenameBase.substring(0, idxOfComponentFileExtension) ===
              keyBase.substring(0, idxOfCodeBehindFileExtension);

            return extensionlessFilenamesMatch;
          },
        );

        if (componentCompilationForCodeBehind && value.default?.src) {
          componentCompilationForCodeBehind.codeBehindSource = value.default.src;
        }
      } else {
        // --- "default" contains the component definition, the file index,
        // --- and the source code.
        if (value.default?.component) {
          componentsByFileName[key] = value.default.component;
        }
        if (value.default?.src) {
          sources[key] = value.default.src;
        }

        const componentCompilation: ComponentCompilation = {
          definition: value.default?.component,
          // Use key (the actual file path from Vite glob) for consistent source lookups
          filename: key,
          markupSource: value.default?.src,
          dependencies: new Set(),
        };
        projectCompilation.components.push(componentCompilation);
      }
    }

    // --- Collect the themes declared with the app
    if (matchesFolder(key, "themes")) {
      themes.push(value.default);
    }
  }

  // --- We have an entry point defined in the configuration file or in the main app file.
  const safeEntryPoint = config?.entryPoint || entryPoint;

  // --- We may have a code-behind file for the entry point (Main.xmlui.xs).
  // --- Its declarations are LOCAL to the Main component.
  let entryPointWithCodeBehind = {
    ...safeEntryPoint,
    ...optionalRecordField(
      "vars",
      mergeRecordsOrUndefined(entryPointCodeBehind?.vars, safeEntryPoint?.vars),
    ),
    ...optionalRecordField("functions", firstNonEmptyRecord(entryPointCodeBehind?.functions)),
    scriptError: entryPointCodeBehind?.moduleErrors,
  } as ComponentDef;

  // --- Treat Globals.xs variables as globals (same as global.* prefix) so they are
  // --- accessible to child (compound) components.
  if (globalsXs?.vars || globalsXs?.functions) {
    entryPointWithCodeBehind = transformMainXsToGlobalTags(
      entryPointWithCodeBehind,
      globalsXs as any,
      createStandaloneBindingEvalOptions(config),
    );
  }

  // --- Globals.xs vars + functions resolve through the global-vars / global
  // --- functions layer at runtime (NOT parent state), so the optimizer must
  // --- exclude them from computedUses and from implicit-container promotion.
  // --- This is the authoritative pass for both Standalone and Vite modes.
  const appGlobalNames = new Set<string>([
    ...Object.keys(globalsXs?.vars ?? {}),
    ...Object.keys(globalsXs?.functions ?? {}),
  ]);
  // --- The functions alone decide which of `entryPoint.functions` are globals (#3940). The
  // --- combined set would also admit a Main.xmlui.xs function that shares its name with a
  // --- Globals.xs variable, and the globals merge would then overwrite the variable with it.
  const appGlobalFunctionNames = new Set<string>(Object.keys(globalsXs?.functions ?? {}));

  // --- Collect the component definition we pass to the rendering engine
  let components: Array<CompoundComponentDef> = [];
  if (config?.components) {
    // --- We have a list of components defined in the configuration file
    components = config.components;
  } else {
    // --- Use the components collected from the runtime files; merge the components
    // --- with their code behinds
    Object.entries(componentsByFileName).forEach(([key, compound]) => {
      const componentCodeBehind = codeBehindsByFileName[`${key}.xs`];
      const componentWithCodeBehind = {
        ...compound,
        component: {
          ...compound.component,
          ...optionalRecordField(
            "vars",
            mergeRecordsOrUndefined(compound.component?.vars, componentCodeBehind?.vars),
          ),
          ...optionalRecordField("functions", firstNonEmptyRecord(componentCodeBehind?.functions)),
          scriptError: componentCodeBehind?.moduleErrors,
        },
      };
      components.push(componentWithCodeBehind);
    });
  }
  for (const inlineEntry of inlineComponentEntries) {
    if (components.some((component) => component.name === inlineEntry.definition.name)) {
      console.warn(
        `[xmlui] Inline component "${inlineEntry.definition.name}" in ${projectCompilation.entrypoint.filename} ignored because a component file with the same name exists.`,
      );
      continue;
    }
    components.push(inlineEntry.definition);
    projectCompilation.components.push({
      definition: inlineEntry.definition,
      filename: inlineEntry.filename,
      markupSource: inlineEntry.markupSource,
      codeBehindSource: inlineEntry.codeBehindSource,
      dependencies: new Set(),
    });
  }

  recomputeUsesForApp({ entryPoint: entryPointWithCodeBehind, components } as any, appGlobalNames);

  // --- Collect globalVars from root element only (components can no longer define globals)
  const mergedGlobals = entryPointWithCodeBehind.globalVars || {};

  // --- Done.
  return {
    standaloneApp: {
      ...config,
      entryPoint: entryPointWithCodeBehind,
      components,
      themes: config?.themes || themes,
      apiInterceptor: config?.apiInterceptor || apiInterceptor,
      sources,
    },
    projectCompilation,
    globalVars: mergedGlobals,
    appGlobalNames,
    appGlobalFunctionNames,
  };
}

/**
 * Merges app definitions
 * @param resolvedRuntime Standalone app definition coming from the resolved runtime
 * @param standaloneAppDef Standalode app definition coming from the source
 * @returns Merged standalone app definition
 */
function mergeAppDefWithRuntime(
  resolvedRuntime: StandaloneAppDescription,
  standaloneAppDef: StandaloneAppDescription | undefined,
): StandaloneAppDescription {
  if (!standaloneAppDef) {
    return resolvedRuntime;
  }
  return {
    ...standaloneAppDef,
    entryPoint: standaloneAppDef.entryPoint || resolvedRuntime.entryPoint,
    components: standaloneAppDef.components || resolvedRuntime.components,
    themes: standaloneAppDef.themes || resolvedRuntime.themes,
    apiInterceptor: standaloneAppDef.apiInterceptor || resolvedRuntime.apiInterceptor,
  };
}

function resolvePath(basePath: string, relativePath: string) {
  // Create a base URL. The 'http://dummy.com' is just a placeholder.
  const baseUrl = new URL(basePath, "http://dummy.com");

  // Create a new URL by resolving the relative path against the base URL.
  const resolvedUrl = new URL(relativePath, baseUrl);

  // Return the pathname, removing the leading slash.
  return resolvedUrl.pathname.substring(1);
}

/**
 * Helper function to load theme files with support for both JSON and YAML formats.
 * First tries to load as JSON, if that fails, attempts to load as YAML.
 * @param url The URL to fetch the theme from
 * @returns A Promise resolving to the parsed theme definition
 */
async function loadThemeFile(url: string): Promise<ThemeDefinition> {
  // First try to load as JSON
  try {
    const response = await fetchWithoutCache(url);
    const validatedResponse = await validateResponseIsNotHtml(response);
    const text = await validatedResponse.text();

    // Try to parse as JSON
    try {
      return JSON.parse(text);
    } catch (jsonParseError) {
      // If JSON parsing fails, it might be a YAML file with a .json extension
      // or we need to try the .yml version
      console.warn(`Failed to parse ${url} as JSON, attempting YAML parsing.`);
      try {
        return yaml.load(text) as ThemeDefinition;
      } catch (yamlParseError) {
        // If both JSON and YAML parsing fail for this file, try the .yml version
        throw jsonParseError;
      }
    }
  } catch (jsonError) {
    // If JSON file loading fails, try YAML
    const yamlUrl = url.replace(/\.json$/, ".yml");
    try {
      const response = await fetchWithoutCache(yamlUrl);
      const validatedResponse = await validateResponseIsNotHtml(response);
      const text = await validatedResponse.text();
      return yaml.load(text) as ThemeDefinition;
    } catch (yamlError) {
      console.error(
        `Failed to load theme file: ${url} (JSON error:`,
        jsonError,
        "YAML error:",
        yamlError,
        ")",
      );
      throw new Error(`Failed to load theme file ${url} in either JSON or YAML format`);
    }
  }
}

/**
 * Fetch the up-to-date state of the source file
 * @param url The URL to fetch the source file from
 * @returns The source file contents response
 */
function fetchWithoutCache(url: string): Promise<Response> {
  return fetch(normalizePath(url), {
    headers: {
      "Cache-Control": "no-cache, no-store",
    },
  });
}

/**
 * Using its definition, this React hook prepares the runtime environment of a
 * standalone app. It runs every time an app source file changes.
 * @param standaloneAppDef The standalone app description
 * @param runtime The pre-compiled runtime environment
 * @returns The prepared StandaloneAppDescription if the collection is
 * successful; otherwise, null.
 */
function useStandalone(
  standaloneAppDef: StandaloneAppDescription | undefined,
  runtime: Record<string, any> = EMPTY_OBJECT,
  extensionManager?: StandaloneExtensionManager,
  basePath: string = "",
): {
  standaloneApp: StandaloneAppDescription | null;
  projectCompilation?: ProjectCompilation;
  globalVars?: Record<string, any>;
  appGlobalNames?: ReadonlySet<string>;
} {
  // Prepend basePath to a relative path. Absolute URLs (http/https) are passed through unchanged.
  const prefixPath = (path: string): string => {
    if (!basePath || /^https?:\/\//.test(path)) return path;
    return `${basePath}/${path}`;
  };

  // Extract the memoized runtime resolution so it's calculated exactly once per runtime change
  const resolvedRuntime = useMemo(() => resolveRuntime(runtime), [runtime]);

  const [standaloneApp, setStandaloneApp] = useState<StandaloneAppDescription | null>(() => {
    // --- Initialize the standalone app
    const appDef = mergeAppDefWithRuntime(resolvedRuntime.standaloneApp, standaloneAppDef);

    // --- In dev mode or when the app is inlined (provided we do not use the standalone mode),
    // --- we must have the app definition available.
    if (
      (import.meta.env.VITE_XMLUI_DEV_MODE ||
        import.meta.env.VITE_XMLUI_BUILD_MODE === "INLINE_ALL" ||
        import.meta.env.VITE_XMLUI_BUILD_MODE == null) &&
      import.meta.env.MODE !== "standalone"
    ) {
      if (!appDef) {
        throw new Error("couldn't find the application metadata");
      }
      // --- This definition reaches the first render; mark which of the entry point's
      // --- functions are globals (#3940). The import-resolution effect below does the same.
      appDef.entryPoint = withGlobalFunctionNames(
        appDef.entryPoint as ComponentDef,
        resolvedRuntime.appGlobalFunctionNames,
      );
      return appDef;
    }

    // --- No standalone app yet, we need to get that from the fetched source code
    return null;
  });

  const [projectCompilation, setProjectCompilation] = useState<ProjectCompilation>(null);
  const [pendingLintToasts, setPendingLintToasts] = useState<string[]>([]);

  // --- Show Strict-severity lint warnings after the Toaster (inside NotificationToast)
  // --- has committed. Effects in children fire before parent effects, so by the time
  // --- this fires, NotificationToast has already queued its setShouldRender(true).
  // --- React then processes that state update, mounts the Toaster, and its useState
  // --- initialises from react-hot-toast's module-level memoryState — which already
  // --- contains the toasts fired here.
  useEffect(() => {
    if (pendingLintToasts.length === 0) return;
    const timer = setTimeout(() => {
      pendingLintToasts.forEach((msg) => toast.error(msg, { duration: 8000 }));
    }, 100);
    return () => clearTimeout(timer);
  }, [pendingLintToasts]);


  // Helper function to re-evaluate globals when dependencies change
  // This enables reactive updates when a global variable is modified
  // NOTE: Currently, this function is prepared but not automatically called on global state changes.
  // Full reactivity for dependent globals would require integration with the state management system
  // to automatically re-evaluate when a global is modified (e.g., via count++).
  // For now, dependent globals maintain their initially evaluated values.
  const reEvaluateGlobals = (
    globals: Record<string, any>,
    evalOptions: EvalTreeOptions = {},
  ): Record<string, any> => {
    const result = { ...globals };

    // Find all keys with stored expression trees
    const treesMap = new Map<string, any>();
    for (const [key, value] of Object.entries(globals)) {
      if (key.startsWith("__tree_")) {
        const varName = key.substring("__tree_".length);
        if (varName && !varName.startsWith("__")) {
          // Avoid re-evaluating metadata
          treesMap.set(varName, value);
        }
      }
    }

    // If there are no trees to re-evaluate, return globals as-is
    if (treesMap.size === 0) {
      return result;
    }

    // Re-evaluate all variables with trees in dependency order (may need multiple passes)
    let changed = true;
    let iterations = 0;
    const maxIterations = 10;

    while (changed && iterations < maxIterations) {
      changed = false;
      iterations++;

      for (const [varName, tree] of treesMap.entries()) {
        try {
          const evalContext: BindingTreeEvaluationContext = {
            mainThread: {
              childThreads: [],
              blocks: [{ vars: { ...result } }], // Use current global values
              loops: [],
              breakLabelValue: -1,
            },
            localContext: result,
            options: evalOptions,
          };

          const evaluatedValue = evalBinding(tree, evalContext);
          if (result[varName] !== evaluatedValue) {
            result[varName] = evaluatedValue;
            changed = true; // Something changed, may need another pass for transitive dependencies
          }
        } catch (error) {
          // If re-evaluation fails, keep the current value
          // This handles cases where dependencies aren't yet available
        }
      }
    }

    return result;
  };

  const [globalVars, setGlobalVars] = useState<Record<string, any>>(() => {
    // Get the vars in Globals.xs module directly from runtime.
    // Normalize: Vite builds export the module under `.default`; test fixtures expose vars at top level.
    const globalsXs = runtime?.[GLOBALS_XS_BUILT_RESOURCE];
    const globalsXsData = (globalsXs as any)?.default ?? globalsXs;
    // --- The app definition settles both what the globals may reference and whether
    // --- their initializers compile, so resolve it before evaluating them.
    const appDef = mergeAppDefWithRuntime(resolvedRuntime.standaloneApp, standaloneAppDef);
    const extracted = extractGlobals(
      {
        ...(globalsXsData?.vars || {}),
        ...(globalsXsData?.functions || {}),
      },
      createStandaloneBindingEvalOptions(appDef ?? undefined),
    );

    // Also include markup globals (global.* attributes) and Globals.xs functions
    // from the app definition so they are available on the very first render.
    // Without this, child components' onInit handlers fire before globals are in scope.
    // `entryPoint.functions` mixes the Globals.xs functions (already evaluated by
    // `transformMainXsToGlobalTags`) with Main's own code-behind functions; only the
    // former are globals. Main's functions stay local to the App container (#3940).
    if (appDef?.entryPoint) {
      const ep = appDef.entryPoint as ComponentDef;
      if (ep.globalVars) {
        Object.assign(extracted, ep.globalVars);
      }
      if (ep.functions) {
        for (const [name, fn] of Object.entries(ep.functions)) {
          if (resolvedRuntime.appGlobalFunctionNames?.has(name)) {
            extracted[name] = fn;
          }
        }
      }
    }

    return extracted;
  });

  // Latch for the import-resolution + tree-rebuild pass below.  Each effect run
  // rebuilds `newAppDef` from scratch, which makes the per-node
  // `scriptCollected.hasUnresolvableImports` guard inside
  // `collectImportsFromStandaloneSources` ineffective across runs — every fresh
  // tree starts with `hasUnresolvableImports = true` again.  Without this
  // top-level latch, identical re-runs (most commonly React StrictMode's
  // double-invoke in dev, but also any harmless parent re-render that does not
  // change the three deps) would trigger another async pass and potentially
  // another `fetch()` for every imported `.xs` module.  See
  // code-review-branch-vs-main.md §1.3.
  const lastImportResolutionKeyRef = useRef<{
    rt: unknown;
    def: unknown;
    bp: unknown;
  } | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (
      lastImportResolutionKeyRef.current &&
      lastImportResolutionKeyRef.current.rt === resolvedRuntime &&
      lastImportResolutionKeyRef.current.def === standaloneAppDef &&
      lastImportResolutionKeyRef.current.bp === basePath
    ) {
      // Same inputs as the last resolved pass — nothing new to do.  The state
      // (standaloneApp, projectCompilation, globalVars, pendingLintToasts) was
      // already set by the previous run; React's reconciler will reuse it.
      return;
    }
    lastImportResolutionKeyRef.current = {
      rt: resolvedRuntime,
      def: standaloneAppDef,
      bp: basePath,
    };
    void (async function () {
      const appDef = mergeAppDefWithRuntime(resolvedRuntime.standaloneApp, standaloneAppDef);

      // --- In dev mode or when the app is inlined (provided we do not use the standalone mode),
      // --- we must have the app definition available.
      if (
        (import.meta.env.VITE_XMLUI_DEV_MODE ||
          import.meta.env.VITE_XMLUI_BUILD_MODE === "INLINE_ALL" ||
          import.meta.env.VITE_XMLUI_BUILD_MODE == null) &&
        import.meta.env.MODE !== "standalone"
      ) {
        if (!appDef) {
          throw new Error("couldn't find the application metadata");
        }

        // --- Transform Globals.xs variables into <global> tags for dependency support.
        // Normalize: Vite builds export the module under `.default`; test fixtures expose vars at top level.
        const globalsXs = runtime?.[GLOBALS_XS_BUILT_RESOURCE];
        const globalsXsData = (globalsXs as any)?.default ?? globalsXs;
        if (globalsXsData?.vars || globalsXsData?.functions) {
          appDef.entryPoint = transformMainXsToGlobalTags(
            appDef.entryPoint as ComponentDef,
            globalsXsData,
            createStandaloneBindingEvalOptions(appDef),
          );
        }
        // --- After the merge and the transform, so it covers an entry point supplied through
        // --- `standaloneAppDef` (the test bed; `mergeAppDefWithRuntime` takes it verbatim) and
        // --- sees the Globals.xs functions the transform merged in (#3940).
        appDef.entryPoint = withGlobalFunctionNames(
          appDef.entryPoint as ComponentDef,
          resolvedRuntime.appGlobalFunctionNames,
        );

        const { errorComponent: lintErrorComponent, toastMessages } = processAppLinting(
          appDef,
          metadataProvider,
        );
        if (lintErrorComponent) {
          appDef.entryPoint = lintErrorComponent;
        }
        setPendingLintToasts(toastMessages);

        discoverCompilationDependencies({
          projectCompilation: resolvedRuntime.projectCompilation,
          extensionManager,
        });
        setProjectCompilation(resolvedRuntime.projectCompilation);

        // §11: dev/inline path — resolve cross-.xs imports so computedGlobalUses is not
        // suppressed by hasUnresolvableImports, mirroring the standalone fetch path.
        const wrappedMetadataHandler = createMetadataHandler(metadataProvider);
        const resolvedAny = await collectImportsFromStandaloneSources(
          appDef,
          resolvedRuntime.projectCompilation,
          wrappedMetadataHandler,
        );
        if (resolvedAny) {
          recomputeUsesForApp(appDef, resolvedRuntime.appGlobalNames);
        }
        setStandaloneApp(appDef);

        // --- Collect globalVars from the MERGED app definition (not resolved runtime)
        // --- This ensures test components' globalVars are included
        const parsedGlobals: Record<string, any> = {};

        // Collect from root element (cast as ComponentDef since entryPoint is always a component definition)
        const entryPointDef = appDef.entryPoint as ComponentDef;
        if (entryPointDef?.globalVars) {
          Object.assign(parsedGlobals, entryPointDef.globalVars);
        }

        // Collect the Globals.xs functions from the root element (already evaluated by
        // `transformMainXsToGlobalTags` into `entryPoint.functions`); they flow through
        // globalVars to be available in compound components. Main's own `<script>` /
        // code-behind functions stay local to the App container (#3940).
        if (entryPointDef?.functions) {
          for (const [name, fn] of Object.entries(entryPointDef.functions)) {
            if (resolvedRuntime.appGlobalFunctionNames?.has(name)) {
              parsedGlobals[name] = fn;
            }
          }
        }

        // Collect from compound components
        appDef.components?.forEach((compound) => {
          if (compound?.component?.globalVars) {
            Object.keys(compound.component.globalVars).forEach((key) => {
              if (!(key in parsedGlobals)) {
                parsedGlobals[key] = compound.component.globalVars[key];
              }
            });
          }
        });

        // Merge extension-provided global functions (app/component globals take precedence)
        extensionManager?.registeredExtensions?.forEach((ext) => {
          if (ext.functions) {
            Object.keys(ext.functions).forEach((key) => {
              if (!(key in parsedGlobals)) {
                parsedGlobals[key] = ext.functions![key];
              }
            });
          }
        });

        // --- Since Globals.xs variables are now transformed to <global> tags,
        // --- we only need to set the parsed globals from component definitions
        setGlobalVars(parsedGlobals);
        return;
      }

      // --- In standalone mode, we must fetch the XMLUI app's source files,
      // --- compile them, and prepare the app's definition for the rendering
      // --- engine.
      if (import.meta.env.VITE_XMLUI_BUILD_MODE === "CONFIG_ONLY") {
        // --- In config-only mode, we override the pre-compiled app definition
        // --- with elements from the configuration file. Note that we do not
        // --- check whether the config file's content is semantically valid.
        const configResponse = await fetchWithoutCache(prefixPath(CONFIG_FILE));
        await validateResponseIsNotHtml(configResponse); // Validate response is not HTML
        const config: StandaloneJsonConfig = await configResponse.json();

        const themePromises: Promise<ThemeDefinition>[] = [];
        config.themes?.forEach((theme) => {
          themePromises.push(loadThemeFile(prefixPath(theme)));
        });
        const themes = await Promise.all(themePromises);

        const newAppDef = {
          ...appDef,
          name: config.name,
          appGlobals: config.appGlobals,
          xmluiConfig: config.xmluiConfig,
          defaultTheme: config.defaultTheme,
          resources: config.resources,
          resourceMap: config.resourceMap,
          themes,
        };

        const { errorComponent: lintErrorComponent, toastMessages } = processAppLinting(
          newAppDef,
          metadataProvider,
        );
        if (lintErrorComponent) {
          newAppDef.entryPoint = lintErrorComponent;
        }
        discoverCompilationDependencies({
          projectCompilation: resolvedRuntime.projectCompilation,
          extensionManager,
        });
        setProjectCompilation(resolvedRuntime.projectCompilation);
        setStandaloneApp(newAppDef);
        setPendingLintToasts(toastMessages);
        return;
      }

      // --- Fetch the configuration file (we do not check whether the content is semantically valid)
      let config: StandaloneJsonConfig = undefined;
      try {
        const configResponse = await fetchWithoutCache(prefixPath(CONFIG_FILE));
        await validateResponseIsNotHtml(configResponse); // Validate response is not HTML
        config = await configResponse.json();
      } catch (e) {}
      const standaloneParserOptions = createStandaloneScriptParserOptions(config);

      // --- Fetch the main file
      const entryPointPromise = new Promise(async (resolve) => {
        try {
          const resp = await fetchWithoutCache(prefixPath(MAIN_FILE));
          resolve(parseComponentMarkupResponse(resp, { ...standaloneParserOptions, role: "entrypoint" }));
        } catch (e) {
          resolve({
            component: errReportMessage(`Failed to load the main component (${MAIN_FILE})`),
            inlineComponents: [],
            file: MAIN_FILE,
            hasError: true,
          });
        }
      }) as any;

      // --- Fetch the optional Globals.xs file containing global variables and functions
      const globalsPromise = new Promise(async (resolve) => {
        try {
          const resp = await fetchWithoutCache(prefixPath(GLOBALS_FILE));
          const parsedGlobals = await parseCodeBehindResponse(resp, standaloneParserOptions);

          const globalsXs = parsedGlobals?.codeBehind;
          const extractedGlobals = extractGlobals(
            {
              ...globalsXs?.vars,
              ...globalsXs?.functions,
            },
            createStandaloneBindingEvalOptions(config),
          );
          // Return structure matching vite-xmlui-plugin: codeBehind spread with src and extractedGlobals
          resolve({
            ...parsedGlobals?.codeBehind,
            src: parsedGlobals?.src,
            __extractedGlobals: extractedGlobals,
          });
        } catch (e) {
          // Globals.xs is optional — resolve with null if not found
          resolve(null);
        }
      }) as any;

      // --- Fetch the themes according to the configuration
      let themePromises: Promise<ThemeDefinition>[];
      let defaultThemeIsUrl: boolean = false;
      if ((config?.themes ?? []).length === 0 && config?.defaultTheme) {
        // --- Special case, we have only a single "defaultTheme" in the configuration
        const themeUrl = toThemeUrl(config.defaultTheme);
        defaultThemeIsUrl = themeUrl === config.defaultTheme;
        const fetchDefaultTheme = loadThemeFile(prefixPath(themeUrl));
        themePromises = [fetchDefaultTheme];
      } else {
        // --- In any other case, we fetch all themes defined in the configuration
        themePromises = config?.themes?.map((themePath) => {
          return loadThemeFile(prefixPath(themePath));
        });
      }
      // --- Fetch component files according to the configuration
      const componentPromises = config?.components?.map(async (componentPath) => {
        const value = await fetchWithoutCache(prefixPath(componentPath));
        if (componentPath.endsWith(`.${componentFileExtension}`)) {
          return await parseComponentMarkupResponse(value, standaloneParserOptions);
        } else {
          return await parseCodeBehindResponse(value, standaloneParserOptions);
        }
      });

      // --- Let the promises resolve
      const [loadedEntryPoint, loadedGlobals, loadedComponents, themes] = await Promise.all([
        entryPointPromise,
        globalsPromise,
        Promise.all(componentPromises || []),
        Promise.all(themePromises || []),
      ]);

      // Note: setGlobalVars is called later after merging with parsedGlobals from components

      // --- Collect the elements of the standalone app (and potential errors)
      const errorComponents: ComponentDef[] = [];

      // --- Check if the main component has errors
      if (loadedEntryPoint.hasError) {
        errorComponents.push(loadedEntryPoint!.component as ComponentDef);
      }

      let loadedEntryPointCodeBehind = null;
      if (loadedEntryPoint.component.props?.codeBehind !== undefined) {
        // --- We have an explicit code-behind file for the main component
        loadedEntryPointCodeBehind = (await new Promise(async (resolve) => {
          try {
            const resp = await fetchWithoutCache(
              prefixPath(
                resolvePath(
                  MAIN_FILE,
                  loadedEntryPoint.component.props?.codeBehind || MAIN_CODE_BEHIND_FILE,
                ),
              ),
            );
            const codeBehind = await parseCodeBehindResponse(resp);
            resolve(codeBehind.hasError ? codeBehind : codeBehind.codeBehind);
          } catch (e) {
            resolve(null);
          }
        })) as any;
        if (loadedEntryPointCodeBehind?.hasError) {
          errorComponents.push(loadedEntryPointCodeBehind.component as ComponentDef);
        }
      } else {
        // --- Try to load the convention-based Main.xmlui.xs code-behind file.
        // --- Its declarations are LOCAL to the Main component.
        loadedEntryPointCodeBehind = await (async () => {
          try {
            const resp = await fetchWithoutCache(prefixPath(MAIN_CODE_BEHIND_FILE));
            const parsed = await parseCodeBehindResponse(resp);
            if (parsed.hasError) {
              errorComponents.push(parsed.component as ComponentDef);
              return parsed;
            }
            // Attach src so compilation tracking picks it up
            return { ...parsed.codeBehind, src: parsed.src };
          } catch (e) {
            // Main.xmlui.xs is optional — ignore fetch failures
          }
          return null;
        })();
      }

      // --- Check if any of the components have markup errors
      loadedComponents.forEach((compWrapper) => {
        if (compWrapper.hasError) {
          errorComponents.push(compWrapper.component as ComponentDef);
        }
      });

      // --- Collect the sources and code-behinds
      const sources: Record<string, string> = {};
      const codeBehinds: any = {};

      // --- The main component source
      if (loadedEntryPoint.file) {
        sources[loadedEntryPoint.file] = loadedEntryPoint.src;

        resolvedRuntime.projectCompilation.entrypoint.filename = loadedEntryPoint.file;
        resolvedRuntime.projectCompilation.entrypoint.definition = loadedEntryPoint.component;
        resolvedRuntime.projectCompilation.entrypoint.markupSource = loadedEntryPoint.src;

        if (loadedEntryPointCodeBehind?.src !== undefined) {
          resolvedRuntime.projectCompilation.entrypoint.codeBehindSource =
            loadedEntryPointCodeBehind.src;
        }
      }

      // --- Components may have code-behind files
      loadedComponents.forEach((compWrapper) => {
        if (compWrapper?.file?.endsWith(`.${codeBehindFileExtension}`)) {
          codeBehinds[compWrapper.file] = compWrapper.codeBehind;
        } else {
          if (compWrapper.file) {
            sources[compWrapper.file] = compWrapper.src;
            // resolvedRuntime.projectCompilation.entrypoint.filename = MAIN_FILE;
            // resolvedRuntime.projectCompilation.entrypoint.definition = loadedEntryPoint.component;
            // resolvedRuntime.projectCompilation.entrypoint.markupSource = loadedEntryPoint.src;
          }
        }
      });

      // --- Assemble the runtime for the main app file
      let entryPointWithCodeBehind: ComponentDef = {
        ...loadedEntryPoint.component,
        ...optionalRecordField(
          "vars",
          mergeRecordsOrUndefined(
            loadedEntryPointCodeBehind?.vars,
            loadedEntryPoint.component.vars,
            loadedEntryPoint.codeBehind?.vars,
          ),
        ),
        ...optionalRecordField(
          "functions",
          firstNonEmptyRecord(
            loadedEntryPoint.codeBehind?.functions,
            loadedEntryPointCodeBehind?.functions,
          ),
        ),
        scriptError:
          loadedEntryPoint.codeBehind?.moduleErrors || loadedEntryPointCodeBehind?.moduleErrors,
      };
      // --- Transform Globals.xs variables into <global> tags for dependency support (same as pre-built path)
      if (
        loadedGlobals &&
        typeof loadedGlobals === "object" &&
        ((loadedGlobals as any).vars || (loadedGlobals as any).functions)
      ) {
        // Pass loadedGlobals directly - it has the same structure as runtime[GLOBALS_XS_BUILT_RESOURCE]
        entryPointWithCodeBehind = transformMainXsToGlobalTags(
          entryPointWithCodeBehind,
          loadedGlobals as any,
          createStandaloneBindingEvalOptions(config),
        );
      }
      // --- Globals.xs was fetched here, so `resolvedRuntime.appGlobalNames` cannot know its
      // --- functions; the fetched declarations are the discriminator (#3940).
      entryPointWithCodeBehind = withGlobalFunctionNames(
        entryPointWithCodeBehind as ComponentDef,
        new Set(Object.keys((loadedGlobals as any)?.functions ?? {})),
      );

      const defaultThemeProp = (entryPointWithCodeBehind as ComponentDef).props?.defaultTheme;
      // --- We test whether the default theme is not from a binding
      // --- expression and is not a built-in theme already loaded. If so,
      // --- we load it from the `themes` folder.
      if (
        defaultThemeProp &&
        typeof defaultThemeProp === "string" &&
        !defaultThemeProp.includes("{")
      ) {
        if (
          !builtInThemes.find((theme) => theme.id === defaultThemeProp) &&
          !themes.find((theme) => theme.id === defaultThemeProp)
        ) {
          defaultThemeIsUrl = defaultThemeProp === config?.defaultTheme;
          const themeUrl = toThemeUrl(defaultThemeProp);
          themes.push(await loadThemeFile(prefixPath(themeUrl)));
        }
      }

      // --- Assemble the runtime for the components
      const componentsWithCodeBehinds: CompoundComponentDef[] = loadedComponents
        .filter((compWrapper) => !compWrapper?.file?.endsWith(".xmlui.xs"))
        .map((compWrapper) => {
          const componentCodeBehind = codeBehinds[compWrapper.file + ".xs"];
          const result = {
            ...compWrapper.component,
            component: {
              ...(compWrapper.component as any).component,
              ...optionalRecordField(
                "vars",
                mergeRecordsOrUndefined(
                  (compWrapper.component as any).component.vars,
                  compWrapper.codeBehind?.vars,
                  componentCodeBehind?.vars,
                ),
              ),
              ...optionalRecordField(
                "functions",
                firstNonEmptyRecord(compWrapper.codeBehind?.functions, componentCodeBehind?.functions),
              ),
              scriptError:
                compWrapper.codeBehind?.moduleErrors || componentCodeBehind?.moduleErrors,
            },
          };
          return result as CompoundComponentDef;
        });

      for (const inlineComponent of loadedEntryPoint.inlineComponents ?? []) {
        const componentFileAlreadyLoaded = componentsWithCodeBehinds.some(
          (component) => component.name === inlineComponent.name,
        );
        if (componentFileAlreadyLoaded) {
          console.warn(
            `[xmlui] Inline component "${inlineComponent.name}" in ${loadedEntryPoint.file} ignored because a component file with the same name exists.`,
          );
          continue;
        }

        let fileBackedComponent: CompoundComponentDef | null = null;
        try {
          const componentPath = inlineComponent.name;
          const componentMarkup = await fetchWithoutCache(
            prefixPath(`components/${componentPath}.${componentFileExtension}`),
          );
          const compWrapper = await parseComponentMarkupResponse(componentMarkup);
          if (compWrapper.hasError) {
            errorComponents.push(compWrapper.component as ComponentDef);
          }

          sources[compWrapper.file] = compWrapper.src;
          const compCompilation: ComponentCompilation = {
            dependencies: new Set(),
            filename: compWrapper.file,
            markupSource: compWrapper.src,
            definition: compWrapper.component as CompoundComponentDef,
          };

          let componentCodeBehind = null;
          if (
            "codeBehind" in compWrapper.component &&
            compWrapper.component?.codeBehind !== undefined
          ) {
            componentCodeBehind = (await new Promise(async (resolve) => {
              try {
                const codeBehind = await fetchWithoutCache(
                  prefixPath(
                    resolvePath(
                      `components/${componentPath}`,
                      (compWrapper.component as CompoundComponentDef)?.codeBehind ||
                        `${componentPath}.${codeBehindFileExtension}`,
                    ),
                  ),
                );
                const codeBehindWrapper = await parseCodeBehindResponse(codeBehind);
                if (codeBehindWrapper.hasError) {
                  errorComponents.push(codeBehindWrapper.component as ComponentDef);
                }
                resolve(
                  codeBehindWrapper.hasError
                    ? (codeBehindWrapper.component as CompoundComponentDef)
                    : codeBehindWrapper,
                );
              } catch {
                resolve(null);
              }
            })) as Promise<CompoundComponentDef | ParsedResponse>;

            if (componentCodeBehind && "src" in componentCodeBehind) {
              compCompilation.codeBehindSource = componentCodeBehind.src;
            }
          }

          const compilations = resolvedRuntime.projectCompilation.components;
          const existingIdx = compilations.findIndex((c) => c.filename === compCompilation.filename);
          if (existingIdx === -1) {
            compilations.push(compCompilation);
          } else {
            compilations[existingIdx] = compCompilation;
          }

          fileBackedComponent = {
            ...compWrapper.component,
            component: {
              ...(compWrapper.component as any).component,
              ...optionalRecordField(
                "vars",
                mergeRecordsOrUndefined(
                  (compWrapper.component as any).component.vars,
                  componentCodeBehind?.codeBehind?.vars,
                ),
              ),
            },
          } as CompoundComponentDef;

          if (componentCodeBehind && "codeBehind" in componentCodeBehind) {
            const functions = firstNonEmptyRecord(componentCodeBehind.codeBehind.functions);
            if (functions) {
              fileBackedComponent.component.functions = functions;
            }
            fileBackedComponent.component.scriptError =
              componentCodeBehind.codeBehind.moduleErrors;
          }
        } catch {
          fileBackedComponent = null;
        }

        if (fileBackedComponent) {
          console.warn(
            `[xmlui] Inline component "${inlineComponent.name}" in ${loadedEntryPoint.file} ignored because a component file with the same name exists.`,
          );
          componentsWithCodeBehinds.push(fileBackedComponent);
          continue;
        }

        const filename = `${loadedEntryPoint.file}#components/${inlineComponent.name}.${componentFileExtension}`;
        sources[filename] = loadedEntryPoint.src;
        componentsWithCodeBehinds.push(inlineComponent);
        resolvedRuntime.projectCompilation.components.push({
          dependencies: new Set(),
          filename,
          markupSource: loadedEntryPoint.src,
          codeBehindSource: (inlineComponent as any).codeBehindSource,
          definition: inlineComponent,
        });
      }

      // --- We may have components that are not in the configuration file.
      // --- We need to load them and their code-behinds. First, we collect
      // --- the components to load.
      let componentsToLoad = collectMissingComponents(
        entryPointWithCodeBehind,
        componentsWithCodeBehinds,
        undefined,
        extensionManager,
      );

      // --- Try to load the components referenced in the markup, collect
      // --- those that failed
      const componentsFailedToLoad = new Set();
      while (componentsToLoad.size > 0) {
        const componentPromises = [...componentsToLoad].map(async (componentPath) => {
          try {
            // --- Promises for the component markup files
            const componentPromise = fetchWithoutCache(
              prefixPath(`components/${componentPath}.${componentFileExtension}`),
            );

            // --- Let the promises resolve
            const componentMarkup = await componentPromise;

            // --- Parse the component markup and check for errors
            const compWrapper = await parseComponentMarkupResponse(componentMarkup);
            if (compWrapper.hasError) {
              errorComponents.push(compWrapper.component as ComponentDef);
            }

            sources[compWrapper.file] = compWrapper.src;
            const compCompilation: ComponentCompilation = {
              dependencies: new Set(),
              filename: compWrapper.file,
              markupSource: compWrapper.src,
              definition: compWrapper.component as CompoundComponentDef,
            };

            let componentCodeBehind = null;
            if (
              "codeBehind" in compWrapper.component &&
              compWrapper.component?.codeBehind !== undefined
            ) {
              // --- Promises for the component code-behind files
              componentCodeBehind = (await new Promise(async (resolve) => {
                try {
                  const codeBehind = await fetchWithoutCache(
                    prefixPath(
                      resolvePath(
                        `components/${componentPath}`,
                        (compWrapper.component as CompoundComponentDef)?.codeBehind ||
                          `${componentPath}.${codeBehindFileExtension}`,
                      ),
                    ),
                  );
                  const codeBehindWrapper = await parseCodeBehindResponse(codeBehind);
                  if (codeBehindWrapper.hasError) {
                    errorComponents.push(codeBehindWrapper.component as ComponentDef);
                  }
                  resolve(
                    codeBehindWrapper.hasError
                      ? (codeBehindWrapper.component as CompoundComponentDef)
                      : codeBehindWrapper,
                  );
                } catch {
                  resolve(null);
                }
              })) as Promise<CompoundComponentDef | ParsedResponse>;

              if (componentCodeBehind && "src" in componentCodeBehind) {
                compCompilation.codeBehindSource = componentCodeBehind.src;
              }
            }

            // resolvedRuntime is memoized on [runtime], so projectCompilation is shared
            // across effect re-runs (StrictMode double-invoke, basePath/standaloneAppDef
            // changes). Guard against re-adding the same compilation to avoid duplicates.
            const compilations = resolvedRuntime.projectCompilation.components;
            const existingIdx = compilations.findIndex((c) => c.filename === compCompilation.filename);
            if (existingIdx === -1) {
              compilations.push(compCompilation);
            } else {
              compilations[existingIdx] = compCompilation;
            }

            const compoundComp = {
              ...compWrapper.component,
              component: {
                ...(compWrapper.component as any).component,
                ...optionalRecordField(
                  "vars",
                  mergeRecordsOrUndefined(
                    (compWrapper.component as any).component.vars,
                    componentCodeBehind?.codeBehind?.vars,
                  ),
                ),
              },
            };

            if (componentCodeBehind && "codeBehind" in componentCodeBehind) {
              const functions = firstNonEmptyRecord(componentCodeBehind.codeBehind.functions);
              if (functions) {
                compoundComp.component.functions = functions;
              }
              compoundComp.component.scriptError = componentCodeBehind.codeBehind.moduleErrors;
            }

            return compoundComp as CompoundComponentDef;
          } catch (e) {
            componentsFailedToLoad.add(componentPath);
            return null;
          }
        });
        const componentWrappers = await Promise.all(componentPromises);
        componentsWithCodeBehinds.push(
          ...(componentWrappers.filter((comp) => !!comp) as CompoundComponentDef[]),
        );
        componentsToLoad = collectMissingComponents(
          entryPointWithCodeBehind,
          componentsWithCodeBehinds,
          componentsFailedToLoad,
          extensionManager,
        );
      }
      warnBuiltInComponentNameCollisions(componentsWithCodeBehinds, extensionManager);
      // Advisory only — never block boot on it. Awaiting these probes held
      // startup hostage to one network round-trip per referenced built-in
      // tag (~4.5 s of serial 404s on a real deployment, #3787); the app
      // rendered nothing until the last probe answered.
      // The probe runs only for a dev-served app or with xsVerbose on (#3822), so
      // production boots don't request components/<Name>.xmlui for every built-in tag.
      let lsXsVerbose = false;
      try {
        lsXsVerbose =
          typeof localStorage !== "undefined" && localStorage.getItem("xmlui:xsVerbose") === "true";
      } catch {
        // localStorage may throw in sandboxed/private contexts; ignore.
      }
      const probeXsVerbose =
        lsXsVerbose || mergeStandaloneXmluiConfig(config?.appGlobals, config?.xmluiConfig).xsVerbose;
      if (shouldProbeShadowedComponentFiles(isDevServedApp(), probeXsVerbose)) {
        void warnShadowedLocalComponentFiles(
          entryPointWithCodeBehind,
          componentsWithCodeBehinds,
          async (componentName) => {
            try {
              const response = await fetchWithoutCache(
                prefixPath(`components/${componentName}.${componentFileExtension}`),
              );
              await validateResponseIsNotHtml(response);
              return true;
            } catch {
              return false;
            }
          },
          extensionManager,
        );
      }
      // --- Let's check for errors to display

      let defaultTheme = config?.defaultTheme;
      if (defaultThemeIsUrl) {
        const themeId = themes.at(-1)?.id;
        if (typeof themeId === "string") {
          defaultTheme = themeId;
        }
      }

      const newAppDef = {
        ...config,
        defaultTheme,
        themes,
        sources,
        components: componentsWithCodeBehinds as any,
        entryPoint: entryPointWithCodeBehind,
      };

      const { errorComponent: lintErrorComponent, toastMessages } = processAppLinting(
        newAppDef,
        metadataProvider,
      );

      const errorComponent: ComponentDef | null =
        errorComponents.length > 0
          ? {
              type: "VStack",
              props: { gap: 0, padding: 0 },
              children: errorComponents,
            }
          : null;
      if (errorComponent) {
        if (lintErrorComponent) {
          errorComponent.children!.push(lintErrorComponent);
        }
        newAppDef.entryPoint = errorComponent;
      } else if (lintErrorComponent) {
        newAppDef.entryPoint = lintErrorComponent;
      }

      discoverCompilationDependencies({
        projectCompilation: resolvedRuntime.projectCompilation,
        extensionManager,
      });

      // --- Resolve imports in standalone mode using sources map
      const wrappedMetadataHandler = createMetadataHandler(metadataProvider);
      const resolvedAny = await collectImportsFromStandaloneSources(newAppDef, resolvedRuntime.projectCompilation, wrappedMetadataHandler);

      // --- H2 & C2: Only re-compute if imports were resolved, and pass appGlobalNames to prevent regression
      if (resolvedAny) {
        recomputeUsesForApp(newAppDef, resolvedRuntime.appGlobalNames);
      }

      setProjectCompilation(resolvedRuntime.projectCompilation);
      setStandaloneApp(newAppDef);
      setPendingLintToasts(toastMessages);

      // --- Collect and merge globalVars from parsed components
      const parsedGlobals: Record<string, any> = {};

      // Collect from root element
      if (entryPointWithCodeBehind.globalVars) {
        Object.assign(parsedGlobals, entryPointWithCodeBehind.globalVars);
      }

      // Collect from compound components (root precedence already handled in component order)
      componentsWithCodeBehinds.forEach((compound) => {
        if (compound?.component?.globalVars) {
          // Only add if not already in parsedGlobals (maintains root precedence)
          Object.keys(compound.component.globalVars).forEach((key) => {
            if (!(key in parsedGlobals)) {
              parsedGlobals[key] = compound.component.globalVars[key];
            }
          });
        }
      });

      // Merge extension-provided global functions (app/component globals take precedence)
      extensionManager?.registeredExtensions?.forEach((ext) => {
        if (ext.functions) {
          Object.keys(ext.functions).forEach((key) => {
            if (!(key in parsedGlobals)) {
              parsedGlobals[key] = ext.functions![key];
            }
          });
        }
      });

      // Set globalVars with expressions from parsedGlobals (same as pre-built path)
      // DO NOT merge with extractedMainXsGlobals - those are static evaluated values that break reactivity
      setGlobalVars(parsedGlobals);
    })();
  }, [resolvedRuntime, standaloneAppDef, basePath]);

  // We already extracted resolvedRuntime via useMemo, no need to extract appGlobalNames again
  return { standaloneApp, projectCompilation, globalVars, appGlobalNames: resolvedRuntime.appGlobalNames };
}

/**
 * Collect the missing components referenced by any part of the app
 * @param entryPoint The app's main markup
 * @param components The component markups
 * @param componentsFailedToLoad The components that failed to load here
 * @returns The components that are still missing
 */
export function collectMissingComponents(
  entryPoint: ComponentDef | CompoundComponentDef,
  components: any[],
  componentsFailedToLoad = new Set(),
  extensionManager?: StandaloneExtensionManager,
) {
  // --- Add the discovered compound components to the registry
  const componentRegistry = new ComponentRegistry(
    { compoundComponents: components },
    extensionManager,
  );

  // --- Check the xmlui markup. This check will find all unloaded components
  const metadataHandler = createMetadataHandler(componentRegistry);
  const result = checkXmlUiMarkup(entryPoint as ComponentDef, components, metadataHandler);

  componentRegistry.destroy();

  // --- Collect all missing components.
  // Omit the components that failed to load and the ones that are not in #app-ns namespace
  const baseSet = new Set(
    result
      .filter((r) => r.code === "M001")
      .map((r) => r.args[0].replace("#app-ns.", ""))
      .filter((comp) => !componentsFailedToLoad.has(comp) && !comp.includes(".")),
  );

  const visitor = (
    compDef: ComponentDef,
    _parent: ComponentDef | null | undefined,
    before: boolean,
    _continuation: { cancel?: boolean; abort?: boolean },
  ) => {
    if (!compDef.props) return;
    Object.entries(compDef.props).forEach(([propKey, propValue]) => {
      if (!propKey.endsWith("Template")) return;
      if (
        typeof propValue.type === "string" &&
        !metadataHandler.componentRegistered(propValue.type)
      ) {
        baseSet.add(propValue.type);
      }
    });
  };
  visitComponent(entryPoint as ComponentDef, null, visitor, {}, metadataHandler);
  return baseSet;
}

export function warnBuiltInComponentNameCollisions(
  components: CompoundComponentDef[],
  extensionManager?: StandaloneExtensionManager,
  warn: (message: string) => void = console.warn,
) {
  const componentRegistry = new ComponentRegistry({}, extensionManager);
  try {
    const warnedNames = new Set<string>();
    for (const component of components) {
      if (
        component?.name &&
        !warnedNames.has(component.name) &&
        componentRegistry.hasCoreComponent(component.name)
      ) {
        warnedNames.add(component.name);
        warn(
          `[xmlui] Custom component "${component.name}" has the same name as a built-in component. ` +
            `Unqualified <${component.name}> tags resolve to the built-in component; ` +
            `use an app namespace or rename the custom component to render it.`,
        );
      }
    }
  } finally {
    componentRegistry.destroy();
  }
}

export async function warnShadowedLocalComponentFiles(
  entryPoint: ComponentDef | CompoundComponentDef,
  components: CompoundComponentDef[],
  componentFileExists: (componentName: string) => Promise<boolean>,
  extensionManager?: StandaloneExtensionManager,
  warn: (message: string) => void = console.warn,
) {
  const componentRegistry = new ComponentRegistry(
    { compoundComponents: components },
    extensionManager,
  );
  try {
    const metadataHandler = createMetadataHandler(componentRegistry);
    const loadedComponentNames = new Set(components.map((component) => component.name));
    const candidates = new Set<string>();

    const visitor = (
      compDef: ComponentDef,
      _parent: ComponentDef | null | undefined,
      before: boolean,
      _continuation: { cancel?: boolean; abort?: boolean },
    ) => {
      if (!before) return;
      const componentName = compDef.type;
      if (
        componentName &&
        !componentName.includes(".") &&
        !loadedComponentNames.has(componentName) &&
        componentRegistry.hasCoreComponent(componentName)
      ) {
        candidates.add(componentName);
      }
    };

    visitComponent(entryPoint as ComponentDef, null, visitor, {}, metadataHandler);
    for (const component of components) {
      visitComponent(component.component as ComponentDef, null, visitor, {}, metadataHandler);
    }

    // Probe all candidates concurrently: each probe is a network request
    // in the browser, and a serial for-await loop costs sum(RTT) — measured
    // at ~4.5 s for ~43 built-in tags on a GitHub Pages deployment (#3787).
    await Promise.all(
      Array.from(candidates).map(async (componentName) => {
        let exists = false;
        try {
          exists = await componentFileExists(componentName);
        } catch {
          exists = false;
        }
        if (exists) {
          warn(
            `[xmlui] Local component file "components/${componentName}.${componentFileExtension}" ` +
              `was not loaded because <${componentName}> already resolves to the built-in ` +
              `"${componentName}" component. Rename the custom component or reference it with ` +
              `an app namespace to avoid the collision.`,
          );
        }
      }),
    );
  } finally {
    componentRegistry.destroy();
  }
}

// --- This React hook logs the app's version number to the browser's console at startup
function usePrintVersionNumber(standaloneApp: StandaloneAppDescription | null) {
  const logged = useRef(false);
  useEffect(() => {
    if (logged.current) {
      return;
    }
    logged.current = true;
    let log = `XMLUI version: ${import.meta.env.VITE_XMLUI_VERSION || "dev"}`;
    if (standaloneApp?.name) {
      log += `; ${standaloneApp.name} version: ${import.meta.env.VITE_APP_VERSION || "dev"}`;
    }
    console.log(log);
  }, [standaloneApp?.name]);
}

let contentRoot: Root | null = null;

/**
 * This function injects the StandaloneApp component into a React app. It looks
 * up a component with the "root" id as the host of the standalone app. If such
 * an element does not exist, it creates a `<div id="root">` element.
 * @param runtime The app's runtime representation
 * @param components The related component's runtime representation
 * @returns The content's root element
 */

export function startApp(
  runtime: any,
  extensions: Extension[] | Extension = [],
  extensionManager: StandaloneExtensionManager = new StandaloneExtensionManager(),
) {
  extensionManager.registerExtension(extensions);
  let rootElement: HTMLElement | null = document.getElementById("root");
  if (!rootElement) {
    rootElement = document.createElement("div");
    rootElement.setAttribute("id", "root");
    document.body.appendChild(rootElement);
  }
  if (!contentRoot) {
    if (rootElement.innerHTML.trim().length > 0) {
      contentRoot = ReactDOM.hydrateRoot(
        rootElement,
        <StandaloneApp runtime={runtime} extensionManager={extensionManager} />,
      );
      return contentRoot;
    }
    contentRoot = ReactDOM.createRoot(rootElement);
  }
  contentRoot.render(<StandaloneApp runtime={runtime} extensionManager={extensionManager} />);
  return contentRoot;
}

/**
 * Extracts the global variables and functions from the combined pre-built `Globals.xs`
 * module, resolving initializers by fixed-point iteration so a global may reference
 * another one declared later.
 *
 * `evalOptions` carries `compileScripts`. Without it, every global initializer ran
 * interpreted whatever the app asked for — nothing downstream re-derives the switch for
 * these, unlike a component's `var.`, which is why the gap outlived #3892.
 *
 * Module-level and exported so the compilation wiring is directly testable.
 */
export function extractGlobals(
  prebuiltGlobals: Record<string, any>,
  evalOptions: EvalTreeOptions = {},
): Record<string, any> {
  const extractedVars: Record<string, any> = {};

  // Process variables in multiple passes to handle dependencies
  // Keep processing until no new variables are resolved (fixed-point iteration)
  const unprocessed = new Map(Object.entries(prebuiltGlobals));
  let progress = true;
  let maxIterations = 100; // Prevent infinite loops
  let iterations = 0;

  while (unprocessed.size > 0 && progress && iterations < maxIterations) {
    progress = false;
    iterations++;

    for (const [key, value] of Array.from(unprocessed.entries())) {
      // The value is a variable definition object with __PARSED__ and tree
      if (
        typeof value === "object" &&
        value !== null &&
        (value as any).__PARSED__ &&
        (value as any).tree
      ) {
        const tree = (value as any).tree;

        try {
          // Create an evaluation context with previously extracted variables available
          const evalContext: BindingTreeEvaluationContext = {
            mainThread: {
              childThreads: [],
              blocks: [{ vars: { ...extractedVars } }], // Include previously evaluated globals
              loops: [],
              breakLabelValue: -1,
            },
            localContext: extractedVars, // Also include in localContext for variable lookup
            // --- Without these a global initializer is pinned to the interpreter
            // --- regardless of `compileScripts`.
            options: evalOptions,
          };

          // Evaluate the expression tree (handles literals, binary expressions, etc.)
          const evaluatedValue = evalBinding(tree, evalContext);
          extractedVars[key] = evaluatedValue;

          // IMPORTANT: Store the original tree to enable re-evaluation on global updates (for reactivity)
          extractedVars[`__tree_${key}`] = tree;

          unprocessed.delete(key);
          progress = true;
        } catch (error) {
          // If evaluation fails, skip for now (may be waiting for dependencies)
          // It will be retried in the next iteration if another variable gets resolved
        }
      } else {
        // Literal value, not an expression
        extractedVars[key] = value;
        unprocessed.delete(key);
        progress = true;
      }
    }
  }

  // Handle any remaining unprocessed variables (circular dependencies or evaluation errors)
  for (const [key, value] of unprocessed.entries()) {
    if (typeof value === "object" && value !== null && (value as any).tree) {
      try {
        extractedVars[key] = (value as any).tree.value ?? 0;
        // Still store the tree for potential re-evaluation
        extractedVars[`__tree_${key}`] = (value as any).tree;
      } catch {
        extractedVars[key] = 0;
      }
    } else {
      extractedVars[key] = value;
    }
  }

  return extractedVars;
}

/**
 * Transform Globals.xs variables into globalVars property to leverage
 * the existing dependency system that works correctly for globalVars
 */
export function transformMainXsToGlobalTags(
  entryPoint: ComponentDef,
  globalsXsDef: { vars?: Record<string, any>; functions?: Record<string, any>; src?: string },
  evalOptions: EvalTreeOptions = {},
): ComponentDef {
  const globalVars: Record<string, any> = {};

  // Process vars from Globals.xs
  if (globalsXsDef.vars) {
    Object.entries(globalsXsDef.vars).forEach(([varName, varDef]) => {
      // If the var has a parsed expression tree with source text, convert it
      // to a binding expression string so useGlobalVariables can evaluate it
      // reactively. This preserves reactivity for dependent vars (e.g.,
      // var dummy = 3*count) and correctly handles multi-line expressions
      // (e.g., object literals spanning multiple lines).
      if (
        typeof varDef === "object" &&
        varDef !== null &&
        (varDef as any).__PARSED__ &&
        (varDef as any).tree
      ) {
        const source = (varDef as any).tree.source;
        if (typeof source === "string") {
          // Wrap in {…} so extractParam recognizes it as a binding expression
          globalVars[varName] = "{" + source + "}";
          return;
        }
      }

      // Fallback for vars without a parse tree (e.g., already-evaluated values)
      globalVars[varName] = varDef;
    });
  }

  // Process functions from Globals.xs
  // Functions are parse trees that need to be evaluated to become callable
  const functions: Record<string, any> = {};
  if (globalsXsDef.functions) {
    Object.entries(globalsXsDef.functions).forEach(([funcName, funcDef]) => {
      // Functions come as objects with __PARSED__ mark and tree property
      if (
        typeof funcDef === "object" &&
        funcDef !== null &&
        (funcDef as any).__PARSED__ &&
        (funcDef as any).tree
      ) {
        try {
          const evalContext: BindingTreeEvaluationContext = {
            mainThread: {
              childThreads: [],
              blocks: [{ vars: {} }],
              loops: [],
              breakLabelValue: -1,
            },
            localContext: {},
            // --- Carried for consistency with every other binding site. Code-behind
            // --- functions are collected as arrow expressions, and `evalBinding`
            // --- routes those to the interpreter by design — a compiled global
            // --- function comes from its build-time `#function-` artifact, not from
            // --- here. Passing the options costs nothing and keeps this correct if
            // --- the arrow exclusion is ever lifted.
            options: evalOptions,
          };
          const evaluatedFunc = evalBinding((funcDef as any).tree, evalContext);
          functions[funcName] = evaluatedFunc;
        } catch (error) {
          console.error(`Failed to evaluate function ${funcName}:`, error);
        }
      } else {
        functions[funcName] = funcDef;
      }
    });
  }

  // Merge globalVars: .xs vars come FIRST (for evaluation order — markup globals
  // like global.catColors="{categoryColorMap}" can depend on .xs vars), and .xs
  // vars take PRECEDENCE over markup globals with the same name.
  if (Object.keys(globalVars).length > 0 || Object.keys(functions).length > 0) {
    const mergedGlobalVars: Record<string, any> = { ...globalVars };
    if (entryPoint.globalVars) {
      for (const [key, value] of Object.entries(entryPoint.globalVars)) {
        if (!(key in globalVars)) {
          mergedGlobalVars[key] = value;
        }
      }
    }

    const transformedEntryPoint: ComponentDef = {
      ...entryPoint,
      globalVars: mergedGlobalVars,
      functions: {
        ...entryPoint.functions,
        ...functions,
      },
    };

    return transformedEntryPoint;
  }

  return entryPoint;
}

// Note: reconstructExpressionFromTree function removed - now using source text directly from parser

export default StandaloneApp;

function processAppLinting(
  appDef: StandaloneAppDescription,
  metadataProvider: MetadataProvider,
): { errorComponent: ComponentDef | null; toastMessages: string[] } {
  const lintSeverity =
    appDef.xmluiConfig?.lintSeverity ?? appDef.appGlobals?.lintSeverity;
  const validationSeverity = getStandaloneValidationSeverity(lintSeverity);

  if (validationSeverity !== StandaloneValidationSeverity.Skip) {
    const strictTypeContracts =
      appDef.xmluiConfig?.strictTypeContracts ?? appDef.appGlobals?.strictTypeContracts;
    const allComponentIssues = validateStandaloneAppTypeContracts({
      appDef,
      metadataProvider,
      strict: strictTypeContracts !== false,
    });

    if (allComponentIssues.length > 0) {
      if (validationSeverity === StandaloneValidationSeverity.Warning) {
        allComponentIssues.forEach(printComponentValidationIssues);
      } else if (validationSeverity === StandaloneValidationSeverity.Error) {
        return { errorComponent: validationErrorsComponent(allComponentIssues), toastMessages: [] };
      } else if (validationSeverity === StandaloneValidationSeverity.Strict) {
        allComponentIssues.forEach(printComponentValidationIssues);
        const toastMessages = allComponentIssues.map(({ componentName, issues }) => {
          const messages = issues.map(({ message }) => message).join("\n");
          return `Validation issues in '${componentName}':\n${messages}`;
        });
        return { errorComponent: null, toastMessages };
      }
    }
  }
  return { errorComponent: null, toastMessages: [] };
}

function discoverCompilationDependencies({
  projectCompilation: { components, entrypoint },
  extensionManager,
}: {
  projectCompilation: ProjectCompilation;
  extensionManager?: StandaloneExtensionManager;
}) {
  const registry = new ComponentRegistry({}, extensionManager);

  const entrypointDependencies = discoverDirectComponentDependencies(
    entrypoint.definition,
    registry,
  );
  entrypoint.dependencies = entrypointDependencies;

  for (const componentCompilation of components) {
    const compDependencies = discoverDirectComponentDependencies(
      componentCompilation.definition.component,
      registry,
    );
    compDependencies.delete(componentCompilation.definition.name);
    componentCompilation.dependencies = compDependencies;
  }

  registry.destroy();
}

function discoverDirectComponentDependencies(
  entrypoint: ComponentDef,
  registry: ComponentRegistry,
): Set<string> {
  return discoverDirectComponentDependenciesHelp(entrypoint, registry, new Set<string>());
}

function discoverDirectComponentDependenciesHelp(
  component: ComponentDef,
  registry: ComponentRegistry,
  deps: Set<string>,
): Set<string> {
  if (!component) {
    return deps;
  }
  const compName = component.type;
  if (!registry.hasComponent(compName)) {
    deps.add(compName);
  }
  if (!component.children) {
    return deps;
  }

  for (const child of component.children) {
    discoverDirectComponentDependenciesHelp(child, registry, deps);
  }

  return deps;
}

function toThemeUrl(themeNameOrUrl: string): string {
  const startsWithHttp = /^https?:\/\//;
  if (startsWithHttp.test(themeNameOrUrl)) {
    return themeNameOrUrl;
  }
  let res = "themes/" + themeNameOrUrl;
  if (!themeNameOrUrl.endsWith(".json")) {
    res += ".json";
  }
  return res;
}

/**
 * Resolves imports for all components in standalone mode using the global sources map.
 */
export async function collectImportsFromStandaloneSources(
  appDef: StandaloneAppDescription,
  projectCompilation: ProjectCompilation,
  metadataHandler: MetadataHandler,
): Promise<boolean> {
  const sources = appDef.sources || {};
  let resolvedAny = false;

  const moduleFetcher: ModuleFetcher = async (modulePath: string) => {
    // C1: Use sources map from appDef instead of global window._xsSources
    if (modulePath in sources) return sources[modulePath];
    // Fallback to fetch for external modules
    const response = await fetch(normalizePath(modulePath));
    if (!response.ok) throw new Error(`Failed to fetch module: ${modulePath}`);
    return await response.text();
  };
  const parserOptions = createStandaloneScriptParserOptions(appDef);

  const resolveForComponent = async (comp: ComponentDef | CompoundComponentDef, fileId: string) => {
    const script = comp.script;
    if (script && comp.scriptCollected?.hasUnresolvableImports) {
      try {
        // C4: Sequential execution because this clears global caches
        const resolved = await collectCodeBehindFromSourceWithImports(
          fileId,
          script,
          moduleFetcher,
          createStandaloneCodeBehindCollectionOptions(fileId, script, parserOptions),
        );
        removeCodeBehindTokensFromTree(resolved);

        // M3: Merge resolved imports. Sync-collected own decls win.
        comp.scriptCollected.functions = { ...resolved.functions, ...comp.scriptCollected.functions };
        comp.scriptCollected.vars = { ...resolved.vars, ...comp.scriptCollected.vars };
        comp.scriptCollected.hasUnresolvableImports = resolved.hasUnresolvableImports;
        if (!resolved.hasUnresolvableImports) {
          resolvedAny = true;
        }
      } catch (e) {
        // M2: Leave a structured warning in the console
        console.warn(`[XMLUI] Failed to resolve imports for ${fileId}:`, e);
      }
    }
  };

  // H1: Recursively walk the tree to find all script blocks.
  // NOTE: all nodes collected from this subtree are resolved against the same `fileId`.
  // This is correct for the single-file-per-component case. If multi-source merged trees
  // with relative imports are ever supported, each node would need its own fileId.
  const walkTreeAndResolve = async (root: ComponentDef | CompoundComponentDef, fileId: string) => {
    const nodesToProcess: ComponentDef[] = [];
    const visitor = (node: ComponentDef, _parent: any, before: boolean) => {
      if (before && node.scriptCollected?.hasUnresolvableImports) {
        nodesToProcess.push(node);
      }
    };
    visitComponent(root as ComponentDef, null, visitor, {}, metadataHandler);

    for (const node of nodesToProcess) {
      await resolveForComponent(node, fileId);
    }
  };

  // C3: Use real paths from projectCompilation, but walk the actual render tree from appDef
  if (appDef.entryPoint) {
    await walkTreeAndResolve(appDef.entryPoint as ComponentDef, projectCompilation.entrypoint.filename);
  }

  if (appDef.components) {
    for (const comp of appDef.components) {
      // Find the filename from projectCompilation
      const compFileName = projectCompilation.components.find((c) => c.definition?.name === comp.name)?.filename || comp.name + ".xmlui";

      // For compound components, the wrapper itself might have a script
      if (comp.scriptCollected?.hasUnresolvableImports) {
        await resolveForComponent(comp, compFileName);
      }
      if (comp.component) {
        await walkTreeAndResolve(comp.component as ComponentDef, compFileName);
      }
    }
  }

  return resolvedAny;
}
