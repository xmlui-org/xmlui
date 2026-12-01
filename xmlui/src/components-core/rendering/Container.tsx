import type { Dispatch, MutableRefObject, ReactNode, RefObject, SetStateAction } from "react";
import {
  cloneElement,
  createContext,
  forwardRef,
  Fragment,
  isValidElement,
  memo,
  useEffect,
  useRef,
  useMemo,
  useTransition,
} from "react";
import { useLocation } from "react-router-dom";
import type { AppContextObject } from "../../abstractions/AppContextDefs";
import type { ParentRenderContext } from "../../abstractions/ComponentDefs";
import type { ContainerState } from "../../abstractions/ContainerDefs";
import type { LayoutContext } from "../../abstractions/RendererDefs";
import type { Statement } from "../script-runner/ScriptingSourceTree";
import type { ContainerDispatcher, MemoedVars } from "../abstractions/ComponentRenderer";
import { useAppContext } from "../AppContext";
import type { StatePartChangedFn } from "./ContainerWrapper";
import type {
  ContainerWrapperDef,
  RegisterComponentApiFnInner,
} from "../rendering/ContainerWrapper";
import { extractParam } from "../utils/extractParam";
import { useIsomorphicLayoutEffect } from "../utils/hooks";
import { useTheme } from "../theming/ThemeContext";
import { useApiInterceptorContext } from "../interception/useApiInterceptorContext";
import { createHandlerLogger } from "../inspector/handler-logging";
import { createEventHandlers } from "../container/event-handlers";
import { createEventHandlerCache } from "../container/event-handler-cache";
import { createActionLookup } from "../container/action-lookup";
import { createChildRenderer } from "../container/child-rendering";
import { renderLoaders } from "../container/loader-rendering";
import { enterRenderPhase, exitRenderPhase } from "../scheduler";
import { getCurrentTrace, pushXsLog } from "../inspector/inspectorUtils";
import type { EvalTreeOptions } from "../script-runner/BindingTreeEvaluationContext";

// Re-export for backward compatibility
export { getCurrentTrace } from "../inspector/inspectorUtils";

/**
 * With read-scoped rendering (#3941), a getter for the enclosing StateContainer's
 * live state. A container under a skipped subtree doesn't re-render, so the
 * parent state it was given goes stale; its event handlers combine its own
 * latest state with this getter instead (see `latestStateRef`).
 */
export const LiveStateContext = createContext<(() => Record<string | symbol, any>) | null>(null);

/**
 * With read-scoped rendering (#3941), the enclosing StateContainers' count of
 * handler writes to a variable: the container's own count plus its parent's.
 * Summing up the chain over-counts a shadowed name, which only costs a render.
 */
export const WriteStampContext = createContext<((key: string) => number) | null>(null);

/**
 * With read-scoped rendering (#3941), the uids of the loaders declared by the
 * enclosing containers. A nested implicit container sees their entries in its
 * combined state; they are loader state, not a component's own state.
 */
export const LoaderNamesContext = createContext<ReadonlySet<string> | null>(null);

/**
 * With read-scoped rendering (#3941), whether a component's field is registered
 * API only (not reducer state), asked of the container that holds the uid.
 */
export const ApiOnlyFieldContext = createContext<
  ((uid: symbol, field: string) => boolean) | null
>(null);

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/**
 * Props for the Container component.
 * Container manages component state, event handlers, and child rendering.
 */
type Props = {
  /** Container wrapper definition with children and loaders */
  node: ContainerWrapperDef;
  /** Resolved key for React reconciliation */
  resolvedKey?: string;
  /** Current component state */
  componentState: ContainerState;
  /** Global variables available to the container */
  globalVars?: Record<string, any>;
  /** Dispatcher for container state updates */
  dispatch: ContainerDispatcher;
  /** Function to set version number for re-rendering */
  setVersion: Dispatch<SetStateAction<number>>;
  /** Current version number for state updates */
  version: number;
  /** Callback when part of state changes */
  statePartChanged: StatePartChangedFn;
  /** Function to register component APIs */
  registerComponentApi: RegisterComponentApiFnInner;
  /** Parent's function to register component APIs */
  parentRegisterComponentApi: RegisterComponentApiFnInner;
  /** Reference to layout context */
  layoutContextRef: MutableRefObject<LayoutContext | undefined>;
  /** Reference to memoized variables */
  memoedVarsRef: MutableRefObject<MemoedVars>;
  /** Whether this is an implicit container */
  isImplicit?: boolean;
  /** Stable ref holding the full un-narrowed parent state — used by event handlers
   *  so they can write to any parent variable even when computedUses has scoped the
   *  render state. Using a ref (not a value) keeps Container.memo stable when
   *  unrelated parent state changes, preserving the computedUses render optimization. */
  fullParentStateRef?: MutableRefObject<Record<string, any> | undefined>;
  /** Parent container's dispatcher */
  parentDispatch: ContainerDispatcher;
  /** Parent rendering context */
  parentRenderContext?: ParentRenderContext;
  /** Reference to UID information */
  uidInfoRef?: RefObject<Record<string, any>>;
  /**
   * With read-scoped rendering (#3941), the latest state of the owning
   * StateContainer, updated on every render. `componentState` may then be the
   * state from an earlier render, so event handlers read this instead.
   */
  latestStateRef?: MutableRefObject<Record<string, any>>;
  /**
   * With read-scoped rendering (#3941), where this Container puts the function
   * that resolves its pending statement promises, so the owning StateContainer
   * can resolve them on a version change this Container doesn't render for.
   */
  statementCommitRef?: MutableRefObject<(() => void) | null>;
  /** Child elements to render */
  children?: ReactNode;
};

// ============================================================================
// CONTAINER COMPONENT
// ============================================================================

/**
 * Container component that manages component state, event handlers, and child rendering.
 * Provides:
 * - Event handler execution (async and sync)
 * - Event handler caching and lifecycle tracking
 * - Child component rendering
 * - Loader rendering
 * - API registration for compound components
 */
export const Container = memo(
  forwardRef(function Container(
    {
      node,
      componentState,
      globalVars,
      dispatch: containerDispatch,
      parentDispatch,
      resolvedKey,
      version,
      setVersion,
      statePartChanged,
      registerComponentApi: containerRegisterComponentApi,
      parentRegisterComponentApi,
      layoutContextRef,
      parentRenderContext,
      memoedVarsRef,
      isImplicit,
      fullParentStateRef,
      uidInfoRef: parentUidInfoRef,
      latestStateRef,
      statementCommitRef,
      children,
      ...rest
    }: Props,
    ref,
  ) {
    const { apiBoundContainer } = node;
    const dispatch = isImplicit ? parentDispatch : containerDispatch;
    const registerComponentApi = isImplicit
      ? parentRegisterComponentApi
      : containerRegisterComponentApi;

    const baseAppContext = useAppContext();
    const udcEvalOptions = useMemo<EvalTreeOptions | undefined>(() => {
      if (!node.udcContract) return undefined;
      return {
        udcContract: node.udcContract,
        strictUdcSandbox:
          baseAppContext.xmluiConfig?.strictUdcSandbox !== false ||
          (node.udcContract.trust === "untrusted" &&
            baseAppContext.xmluiConfig?.udcTrust === "strict"),
        udcDiagnosticLogger: (diagnostic) => {
          pushXsLog({
            ts: Date.now(),
            perfTs: typeof performance !== "undefined" ? performance.now() : undefined,
            traceId: getCurrentTrace(),
            kind: "udc",
            trust: node.udcContract?.trust,
            ...diagnostic,
          });
        },
      };
    }, [
      baseAppContext.xmluiConfig?.strictUdcSandbox,
      baseAppContext.xmluiConfig?.udcTrust,
      node.udcContract,
    ]);
    const appContext: AppContextObject = useMemo(() => {
      if (!udcEvalOptions) return baseAppContext;
      return {
        ...baseAppContext,
        __udcEvalOptions: udcEvalOptions,
      } as AppContextObject;
    }, [baseAppContext, udcEvalOptions]);
    const { getThemeVar } = useTheme();
    const location = useLocation();
    // Use navigate from appContext to respect willNavigate/didNavigate events
    const navigate = appContext.navigate;

    const fnsRef = useRef<Record<symbol, any>>({});

    // Merge full parent state so event handlers can write to any parent variable
    // even when computedUses has narrowed the render state. The Proxy built by
    // getComponentStateClone() records any SET as a change that is then forwarded
    // via statePartChanged — so the write still goes through the normal bubbling
    // path. Without fullParentStateRef, variables not in computedUses are invisible
    // to the eval engine and it throws "variable not found in scope".
    // fullParentStateRef is a stable MutableRefObject (not a value prop) so that
    // Container.memo is not invalidated on every unrelated parent state change —
    // preserving the computedUses render optimization.
    //
    // Initialise cheaply with componentState — the layout effect below performs the
    // actual merge before the browser paints. Using `useRef({ ...fullParentState, ...componentState })`
    // would force the JS engine to evaluate the spread on every render even though
    // React only consumes the initial value once.
    const stateRef = useRef<Record<string, any>>(componentState);

    // Stable ref tracking the latest componentState value. Updated in render phase
    // (idempotent assignment) so that event handlers running while Container is
    // memo-blocked can still read the most recent componentState via this ref.
    const componentStateRef = useRef<Record<string, any>>(componentState);
    componentStateRef.current = componentState;

    // Sync ref in layout effect to ensure consistency before browser paint.
    // fullParentStateRef is stable (same object reference), so the dep array is
    // effectively [componentState] — the effect only fires when the scoped state changes.
    useIsomorphicLayoutEffect(() => {
      const fp = fullParentStateRef?.current;
      stateRef.current = fp ? { ...fp, ...componentState } : componentState;
    }, [componentState, fullParentStateRef]);

    const parsedStatementsRef = useRef<Record<string, Array<Statement> | null>>({});
    const [_, startTransition] = useTransition();
    const mountedRef = useRef(true);

    // ========================================================================
    // LIFECYCLE MANAGEMENT
    // ========================================================================

    // --- This ref holds a map of promises for each statement execution that cause any state change.
    const statementPromises = useRef<Map<string, any>>(new Map());

    // --- Ensure that re-rendering because of version change resolves all pending statement promises.
    useIsomorphicLayoutEffect(() => {
      for (const resolve of statementPromises.current.values()) {
        resolve();
      }
    }, [version]);
    // --- With read-scoped rendering this Container may not re-render on a version
    // --- change, so the owning StateContainer resolves the promises instead
    if (statementCommitRef) {
      statementCommitRef.current = () => {
        for (const resolve of statementPromises.current.values()) {
          resolve();
        }
      };
    }

    // --- Ensure that component disposal resolves all pending statement promises.
    useEffect(() => {
      mountedRef.current = true;
      const leftPromises = statementPromises.current;
      return () => {
        mountedRef.current = false;
        for (const resolve of leftPromises.values()) {
          resolve();
        }
      };
    }, []);

    const { apiInstance } = useApiInterceptorContext();

    // ========================================================================
    // INSPECTOR LOGGING SETUP
    // ========================================================================

    const handlerLogger = createHandlerLogger({
      appContext,
      nodeDebugSource: (node as any)?.debug?.source,
    });

    // ========================================================================
    // EVENT HANDLER EXECUTION
    // ========================================================================
    // Create event handler executors (async and sync)

    const { runCodeAsync, runCodeSync } = createEventHandlers({
      appContext,
      handlerLogger,
      stateRef,
      // --- Read-scoped rendering may skip this render; handlers then read the
      // --- owner's latest state, which it updates on every render
      componentStateRef: latestStateRef ?? componentStateRef,
      fullParentStateRef,
      getThemeVar,
      dispatch,
      apiInstance,
      navigate,
      location,
      lookupAction: (action, uid, options) => {
        // This will be resolved after lookupAction is defined below
        return lookupAction(action, uid, options);
      },
      statePartChanged,
      startTransition,
      setVersion,
      mountedRef,
      statementPromises,
      parsedStatementsRef,
      refreshBeforeEachStatement: !!latestStateRef,
    });

    // ========================================================================
    // EVENT HANDLER CACHING
    // ========================================================================
    // Create event handler cache functions

    const {
      getOrCreateEventHandlerFn,
      getOrCreateSyncCallbackFn,
      getOrCreateSyncEventHandlerFn,
      cleanup,
    } = createEventHandlerCache({
      fnsRef,
      runCodeAsync,
      runCodeSync,
      handlerLogger,
    });

    // ========================================================================
    // ACTION AND CALLBACK LOOKUP
    // ========================================================================
    // Create action lookup functions

    const { lookupAction, lookupSyncCallback, lookupSyncAction } = createActionLookup({
      componentState,
      getOrCreateEventHandlerFn,
      getOrCreateSyncCallbackFn,
      getOrCreateSyncEventHandlerFn,
    });

    // ========================================================================
    // API REGISTRATION
    // ========================================================================
    // Registers component APIs for compound components and parent access.

    const isApiRegisteredInnerRef = useRef(false);
    useEffect(() => {
      if (!node.api) {
        return;
      }
      if (!node.containerUid) {
        return;
      }
      if (isApiRegisteredInnerRef.current) {
        return;
      }
      isApiRegisteredInnerRef.current = true;
      const api: Record<string, any> = {};
      const self = Symbol("$self");
      Object.entries(node.api).forEach(([key, value]) => {
        // --- An API method runs in its caller's turn: the caller awaits it, so
        // --- queuing it behind the caller on the FIFO scheduler can only deadlock
        // --- until `defaultHandlerTimeoutMs` (#3956). Same bypass the APICall
        // --- lifecycle handlers carry (#3540).
        api[key] = lookupAction(value, self, { eventName: key, schedulerBypass: true });
      });
      if (!isImplicit) {
        registerComponentApi(self, api); //we register the api as $self for the compound components,
      }
      parentRegisterComponentApi(node.containerUid, api); // and register it for the parent component instance
    }, [
      lookupAction,
      node.api,
      node.containerUid,
      node.uid,
      isImplicit,
      parentRegisterComponentApi,
      registerComponentApi,
    ]);

    // ========================================================================
    // CHILD RENDERING
    // ========================================================================
    // stableRenderChild: Renders child components recursively with proper ref composition.

    const { stableRenderChild } = createChildRenderer({
      componentState,
      getCurrentState: () => stateRef.current,
      globalVars,
      dispatch,
      appContext,
      lookupAction,
      lookupSyncCallback,
      lookupSyncAction,
      registerComponentApi,
      statePartChanged,
      memoedVarsRef,
      cleanup,
    });

    // ========================================================================
    // COMPONENT RENDERING
    // ========================================================================

    // --- Use this object to store information about already rendered UIDs.
    // --- We do not allow any action, loader, or transform to use the same UID; however (as of now) children
    // --- may use the same UID.
    const uidInfo: Record<string, string> = {};

    const thisUidInfoRef = useRef({});
    const uidInfoRef = node.uses === undefined ? parentUidInfoRef : thisUidInfoRef;

    enterRenderPhase();
    let renderedChildren: ReactNode | ReactNode[];
    let renderedLoaders: ReactNode;
    try {
      renderedChildren = stableRenderChild(
        node.children,
        layoutContextRef?.current,
        parentRenderContext,
        uidInfoRef,
        ref,
        rest,
      );

      renderedLoaders = renderLoaders({
        uidInfo,
        uidInfoRef,
        loaders: node.loaders,
        componentState,
        memoedVarsRef,
        //if it's an api bound container, we always use this container, otherwise use the parent if it's an implicit one
        dispatch: apiBoundContainer ? containerDispatch : dispatch,
        registerComponentApi: apiBoundContainer
          ? containerRegisterComponentApi
          : registerComponentApi,
        appContext,
        lookupAction,
        lookupSyncCallback,
        lookupSyncAction,
        cleanup,
      });
    } finally {
      exitRenderPhase();
    }
    //TODO illesg
    const containerContent = (
      <>
        {renderedLoaders}
        {!!children && isValidElement(renderedChildren)
          ? cloneElement(renderedChildren, null, children)
          : renderedChildren}
      </>
    );
    return (
      <Fragment
        key={
          node.uid
            ? `${resolvedKey}>${extractParam(componentState, node.uid, appContext, true)}`
            : undefined
        }
      >
        {containerContent}
      </Fragment>
    );
  }),
);

// ============================================================================
// TYPE GUARDS
// ============================================================================
// Type guards are now imported from ContainerUtils.ts
// See: isParsedEventValue, isArrowExpression
