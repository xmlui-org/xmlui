/**
 * Global Variables Module
 *
 * Handles global variable evaluation and reactivity for XMLUI containers.
 *
 * OVERVIEW:
 * Global variables are defined at the root level and inherited by all child containers.
 * They can be updated at runtime (e.g., count++) and must trigger re-evaluation of
 * dependent globals.
 *
 * REACTIVITY MODEL:
 * 1. Static Dependencies: Globals can depend on other globals (expressions evaluated once)
 * 2. Runtime Updates: When a global is updated (e.g., count++), the new value is stored
 *    in componentState and dependent globals must re-evaluate
 * 3. Dependency Tracking: Expression trees are analyzed to identify variable dependencies
 * 4. Shadowing: Local variables can shadow global variables (locals take precedence)
 *
 * EVALUATION STRATEGY:
 * - Parent globals are evaluated first, creating a context
 * - Node globals are evaluated in order, seeing previous globals
 * - Runtime values (from componentState) override initial expressions
 * - Dependencies trigger re-evaluation when their values change
 *
 * EXAMPLE:
 * globalVars: {
 *   count: "0",              // Initial value
 *   doubled: "$count * 2"    // Depends on count
 * }
 *
 * After count++ (count becomes 1):
 * - count = 1 (from componentState, not re-evaluated)
 * - doubled = 2 (re-evaluated with new count value)
 *
 * Part of StateContainer.tsx refactoring - Step 8
 */

import { useMemo } from "react";
import type { ContainerState } from "../../abstractions/ContainerDefs";
import { collectVariableDependencies } from "../script-runner/visitors";
import { extractParam } from "../utils/extractParam";
import { useShallowCompareMemoize } from "../utils/hooks";
import { useAppContext } from "../AppContext";

/**
 * A `functions` record may carry, under this symbol, the names of its entries that are app
 * globals. The app's entry point uses it: `entryPoint.functions` holds Main's own code-behind
 * functions (local to the App container) together with the Globals.xs functions that
 * `transformMainXsToGlobalTags` merges in, and only the latter belong in the global layer
 * (#3940). Symbol-keyed so that every `Object.keys` / `Object.entries` consumer (the optimizer,
 * variable resolution, the inspector) ignores it, while spreads keep it and the record reaches the
 * container by reference (`ContainerWrapper` rebuilds the node but passes `functions` through).
 * A record without the symbol adds all of its functions, as before.
 */
export const GLOBAL_FUNCTION_NAMES: unique symbol = Symbol.for("xmlui.globalFunctionNames");

/**
 * Hook to manage global variables with reactivity and dependency tracking.
 *
 * This hook:
 * 1. Collects dependencies between global variables
 * 2. Tracks runtime changes to global values in componentState
 * 3. Evaluates global variable expressions with proper dependency resolution
 * 4. Returns a stable reference that only changes when values change
 *
 * @param parentGlobalVars - Global variables inherited from parent container
 * @param nodeGlobalVars - Global variables defined on this node
 * @param nodeFunctions - Functions defined on this node (added to globals; when the record
 *   carries GLOBAL_FUNCTION_NAMES, only the functions it names)
 * @param componentStateWithApis - Current component state (includes runtime updates)
 * @returns Evaluated global variables as a state object
 */
export function useGlobalVariables(
  parentGlobalVars: Record<string, any> | undefined,
  nodeGlobalVars: Record<string, any> | undefined,
  nodeFunctions: Record<string, any> | undefined,
  componentStateWithApis: ContainerState,
): ContainerState {
  const appContext = useAppContext();

  // ========================================================================
  // STEP 1: COLLECT DEPENDENCIES
  // ========================================================================

  // Collect dependencies of global variables from expression trees
  // This enables re-evaluation when dependencies change (reactivity)
  const globalDependencies = useMemo(() => {
    const deps: Record<string, string[]> = {};

    // Collect dependencies from parent global vars
    if (parentGlobalVars) {
      for (const [key, value] of Object.entries(parentGlobalVars)) {
        if (key.startsWith("__")) continue;
        const treeKey = `__tree_${key}`;
        const tree = parentGlobalVars[treeKey];

        if (tree && typeof tree === "object") {
          // Extract variable dependencies from expression tree
          deps[key] = collectVariableDependencies(tree);
        }
      }
    }

    // Collect dependencies from node global vars
    if (nodeGlobalVars) {
      for (const [key, value] of Object.entries(nodeGlobalVars)) {
        if (key.startsWith("__")) continue;
        const treeKey = `__tree_${key}`;
        const tree = nodeGlobalVars[treeKey];

        if (tree && typeof tree === "object") {
          // Extract variable dependencies from expression tree
          deps[key] = collectVariableDependencies(tree);
        }
      }
    }

    return deps;
  }, [parentGlobalVars, nodeGlobalVars]);

  // ========================================================================
  // STEP 2: BUILD DEPENDENCY VALUE MAP
  // ========================================================================

  // Build a dependency map for triggering re-evaluation when global dependencies change
  // This includes actual runtime values of globals that other globals depend on
  // IMPORTANT: This map is stabilized with useShallowCompareMemoize to prevent
  // unrelated componentState changes (e.g., loader results) from triggering
  // global variable re-evaluation. Only changes to actual global variable keys
  // in componentState will propagate.
  const globalDepValueMap = useShallowCompareMemoize(useMemo(() => {
    const depMap: Record<string, any> = {};
    const allCurrentGlobals = { ...parentGlobalVars, ...nodeGlobalVars };

    // For each global, collect the actual values of its dependencies
    for (const [globalKey, depNames] of Object.entries(globalDependencies)) {
      if (!depNames) continue;

      // Include values of direct dependencies
      for (const depName of depNames) {
        // Check if this is another global (in parentGlobalVars or nodeGlobalVars)
        if (depName in allCurrentGlobals && !depName.startsWith("__")) {
          // Use the original string expression as the key, not the value
          // This way we can track when the definition changes
          const depGlobalValue = allCurrentGlobals[depName];
          const depKey = `${globalKey}:${depName}`;
          depMap[depKey] = depGlobalValue;
        }
      }
    }

    // Also include current values of componentState globals to detect runtime changes
    // When a global is updated (e.g., count++), the new value is stored in componentState
    // We need to detect this change to trigger re-evaluation of dependent globals
    if (nodeGlobalVars) {
      for (const globalKey of Object.keys(nodeGlobalVars)) {
        if (!globalKey.startsWith("__") && globalKey in componentStateWithApis) {
          // Include the actual runtime value from componentState
          const componentValue = componentStateWithApis[globalKey];
          depMap[`runtime:${globalKey}`] = componentValue;
        }
      }

      // Track live-reference sentinels for reactive API bindings.
      // When a global was assigned a component API (e.g. myData = ds), its
      // runtime value in componentState is the sentinel { __liveApiRef__: "ds" }.
      // We add the *current* API value to depMap so that when the API changes
      // (e.g. DataSource fetches new data) this map changes, triggering the
      // global to re-evaluate with the fresh API value.
      for (const globalKey of Object.keys(nodeGlobalVars)) {
        if (!globalKey.startsWith("__")) {
          const runtimeValue = componentStateWithApis[globalKey];
          if (
            runtimeValue &&
            typeof runtimeValue === "object" &&
            typeof runtimeValue.__liveApiRef__ === "string"
          ) {
            const apiKey = runtimeValue.__liveApiRef__;
            if (apiKey in componentStateWithApis) {
              depMap[`liveApiValue:${globalKey}`] = componentStateWithApis[apiKey];
            }
          }
        }
      }
    }

    return depMap;
  }, [globalDependencies, parentGlobalVars, nodeGlobalVars, componentStateWithApis]));

  // ========================================================================
  // STEP 3: EVALUATE GLOBAL VARIABLES
  // ========================================================================

  // Merge parent's globalVars with current node's globalVars
  // Current node's globalVars take precedence (usually only root defines them)
  // Evaluate any string expressions (binding expressions) in globalVars
  // IMPORTANT: This memo includes globalDepValueMap to trigger re-evaluation
  // when globals that affect others change during component lifetime
  const currentGlobalVars = useMemo(() => {
    // Evaluate parentGlobalVars if they contain string expressions
    const evaluatedParentGlobals: Record<string, any> = {};
    if (parentGlobalVars) {
      // Process parent globals in order, accumulating evaluated values
      // Skip __tree_* keys as they're metadata for re-evaluation
      for (const [key, value] of Object.entries(parentGlobalVars)) {
        if (key.startsWith("__")) {
          // Skip internal metadata keys
          continue;
        }
        if (typeof value === "string") {
          // Create state with previously evaluated parent globals for dependency resolution
          evaluatedParentGlobals[key] = extractParam(
            evaluatedParentGlobals, // Include previously evaluated globals
            value,
            appContext,
            false,
          );
        } else {
          evaluatedParentGlobals[key] = value;
        }
      }
    }

    // Evaluate node.globalVars if they contain string expressions
    // Include both parent globals and previously evaluated node globals
    const evaluatedNodeGlobals: Record<string, any> = {};
    if (nodeGlobalVars) {
      // Merge parent globals with node globals for evaluation context
      // START with runtime values for any globals that have been updated at runtime
      // This is KEY for reactivity: when count++ updates count, subsequent globals can see the new value
      let globalsForContext = { ...evaluatedParentGlobals, ...evaluatedNodeGlobals };

      for (const [key, value] of Object.entries(nodeGlobalVars)) {
        if (key.startsWith("__")) {
          // Skip internal metadata keys
          continue;
        }

        // CRITICAL: If this global was updated at runtime, use the runtime value directly
        // from globalDepValueMap (which tracks runtime:key entries).
        // Don't re-evaluate the original expression (which would give the old value)
        const runtimeKey = `runtime:${key}`;
        if (runtimeKey in globalDepValueMap) {
          let runtimeValue = globalDepValueMap[runtimeKey];
          // If the runtime value is a live-reference sentinel ({ __liveApiRef__: "ds" }),
          // resolve it to the current component API value so the binding stays reactive.
          if (
            runtimeValue &&
            typeof runtimeValue === "object" &&
            typeof runtimeValue.__liveApiRef__ === "string"
          ) {
            const liveKey = `liveApiValue:${key}`;
            if (liveKey in globalDepValueMap) {
              runtimeValue = globalDepValueMap[liveKey];
            }
          }
          evaluatedNodeGlobals[key] = runtimeValue;
          globalsForContext[key] = runtimeValue;
          continue;
        }

        if (typeof value === "string") {
          // For evaluation, use runtime values from globalDepValueMap if they exist
          // This ensures that when a global is updated (e.g., count++), we see the NEW value, not the old one
          const evalContext: Record<string, any> = {};

          // First, define all globals that might be dependencies from their current runtime values
          if (nodeGlobalVars) {
            for (const [globalKey] of Object.entries(nodeGlobalVars)) {
              if (!globalKey.startsWith("__")) {
                // Prefer runtime value (from globalDepValueMap) over initially evaluated value
                const rk = `runtime:${globalKey}`;
                if (rk in globalDepValueMap) {
                  evalContext[globalKey] = globalDepValueMap[rk];
                } else if (globalKey in globalsForContext) {
                  evalContext[globalKey] = globalsForContext[globalKey];
                }
              }
            }
          }

          // Also include parent globals
          for (const [pkey, pval] of Object.entries(evaluatedParentGlobals)) {
            if (!(pkey in evalContext)) {
              evalContext[pkey] = pval;
            }
          }

          // Create state with all available globals for dependency resolution
          let evaluated = extractParam(evalContext, value, appContext, false);

          evaluatedNodeGlobals[key] = evaluated;
          // Update the context for subsequent variables with the newly evaluated value
          globalsForContext[key] = evaluatedNodeGlobals[key];
        } else {
          evaluatedNodeGlobals[key] = value;
          globalsForContext[key] = value;
        }
      }
    }

    // Add functions from node.functions (these are already evaluated function objects, not strings).
    // The app's entry point lists which of its functions are globals (the Globals.xs ones) under
    // GLOBAL_FUNCTION_NAMES; its other functions (Main.xmlui.xs) stay local to the App container
    // (#3940). A record without that list adds all of its functions, as before.
    if (nodeFunctions) {
      const globalFunctionNames = (nodeFunctions as Record<string | symbol, any>)[
        GLOBAL_FUNCTION_NAMES
      ] as ReadonlyArray<string> | undefined;
      Object.entries(nodeFunctions).forEach(([funcName, funcValue]) => {
        if (globalFunctionNames && !globalFunctionNames.includes(funcName)) {
          return;
        }
        evaluatedNodeGlobals[funcName] = funcValue;
      });
    }

    // Merge with node globals taking precedence
    return {
      ...evaluatedParentGlobals,
      ...evaluatedNodeGlobals,
    };
  }, [
    parentGlobalVars,
    nodeGlobalVars,
    nodeFunctions,
    appContext,
    globalDepValueMap,
    globalDependencies,
  ]);

  // ========================================================================
  // STEP 4: STABILIZE REFERENCE
  // ========================================================================

  // Stabilize currentGlobalVars reference to prevent unnecessary re-renders
  // Only create new reference when values actually change (shallow comparison)
  const stableCurrentGlobalVars = useShallowCompareMemoize(currentGlobalVars);

  return stableCurrentGlobalVars;
}
