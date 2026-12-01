/**
 * Shared utilities for inspector logging and tracing.
 * These functions are used across Container, DataLoader, StateContainer, and AppContent.
 *
 * ## Window Properties (available when xsVerbose=true)
 *
 * The inspector stores state on the window object for external tooling access:
 *
 * ### Logging & Tracing
 * - `window._xsLogs` - Array of log entries (state changes, handler events, API calls)
 * - `window._xsCurrentTrace` - Current trace ID for correlating related events
 * - `window._xsStartupTrace` - Trace ID for app startup events
 * - `window._xsStartupComplete` - Boolean, true after first user interaction
 * - `window._xsLastInteraction` - Last user interaction { id, ts, type, target }
 *
 * ### Component Mapping
 * - `window._xsInspectMap` - Map of inspectId -> { componentType, componentLabel, uid }
 * - `window._xsTestIdMap` - Map of testId -> { componentType, componentLabel, uid }
 *
 * ### Source Code
 * - `window._xsSources` - Map of fileId -> source code string
 * - `window._xsSourceFiles` - Array of source file paths
 *
 * ### Handler Context
 * - `window._xsHandlerSourceInfo` - Source location for current handler
 * - `window._xsPendingConfirmTrace` - Trace ID for pending confirmation dialogs
 *
 * ### API Tracking
 * - `window._xsLastApiStatus` - Map of transactionId -> HTTP status code
 */

import { currentContext, BOOT_TRACE_ID } from "../audit/correlation";
import { processAuditEntry } from "../audit/pipeline";

// =============================================================================
// SAFE STRINGIFY
// =============================================================================

/**
 * Maximum number of objects `safeStringify` expands before it stops repeating shared subtrees.
 * Expanding a shared object at every occurrence can grow exponentially for a pathological
 * DAG; past this budget the value is serialized again with each repeat replaced by "[Shared]".
 */
const MAX_EXPANDED_OBJECTS = 200_000;

class ExpansionBudgetExceeded extends Error {}

/**
 * Replaces values JSON cannot (or should not) represent in the inspector log with placeholders.
 * Returns `undefined` when the value needs no placeholder.
 */
function placeholderFor(val: any): string | undefined {
  if (typeof val === "function") return "[Function]";
  if (typeof window !== "undefined") {
    if (val === window) return "[Window]";
    if (typeof document !== "undefined" && val === document) return "[Document]";
  }
  if (val && typeof Node !== "undefined" && val instanceof Node) {
    return "[DOM Node]";
  }
  return undefined;
}

/**
 * Safely stringify a value to JSON, handling circular references and special objects.
 *
 * Only a true cycle (an object that is one of its own ancestors) becomes "[Circular]". An object
 * reached more than once through different paths (a shared reference) is serialized in full at
 * each occurrence.
 */
export function safeStringify(value: any): string {
  if (value === undefined) return "undefined";
  try {
    return stringifyWithAncestors(value);
  } catch (error) {
    if (!(error instanceof ExpansionBudgetExceeded)) return String(value);
  }
  try {
    return stringifyMarkingRepeats(value);
  } catch {
    return String(value);
  }
}

function stringifyWithAncestors(value: any): string {
  // JSON.stringify walks depth-first and calls the replacer with `this` bound to the object that
  // holds the current key. Unwinding the stack down to that holder leaves exactly the ancestors
  // of the current value on it.
  const ancestors: object[] = [];
  let expanded = 0;
  return JSON.stringify(
    value,
    function (this: any, _key, val) {
      const placeholder = placeholderFor(val);
      if (placeholder !== undefined) return placeholder;
      if (val && typeof val === "object") {
        while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) {
          ancestors.pop();
        }
        if (ancestors.includes(val)) return "[Circular]";
        if (++expanded > MAX_EXPANDED_OBJECTS) throw new ExpansionBudgetExceeded();
        ancestors.push(val);
      }
      return val;
    },
    2,
  );
}

function stringifyMarkingRepeats(value: any): string {
  const seen = new WeakSet();
  return JSON.stringify(
    value,
    (_key, val) => {
      const placeholder = placeholderFor(val);
      if (placeholder !== undefined) return placeholder;
      if (val && typeof val === "object") {
        if (seen.has(val)) return "[Shared]";
        seen.add(val);
      }
      return val;
    },
    2,
  );
}

/**
 * Safely deep-clone a value, replacing circular references, functions,
 * and DOM nodes with placeholder strings. Use when storing values in
 * _xsLogs that will later be JSON.stringify'd during trace capture.
 */
export function safeClone<T>(value: T): T {
  if (value == null || typeof value !== "object") return value;
  try {
    return JSON.parse(safeStringify(value));
  } catch {
    return "[uncloneable]" as any;
  }
}

/**
 * Simple stringify for diff display (no circular reference handling needed).
 */
export function simpleStringify(value: any): string {
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

// =============================================================================
// DIFF FORMATTING
// =============================================================================

/**
 * Prefix each line of text with a given prefix.
 */
export function prefixLines(text: string, prefix: string): string {
  return text
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

export interface DiffEntry {
  path: string;
  type: "add" | "remove" | "update";
  before: any;
  after: any;
  beforeJson: string;
  afterJson: string;
  diffText: string;
  diffPretty: string;
}

/**
 * Format a diff between two values.
 */
export function formatDiff(path: string, before: any, after: any): DiffEntry {
  const beforeJson = simpleStringify(before);
  const afterJson = simpleStringify(after);
  const diffPretty =
    `path: ${path}\n` + `${prefixLines(beforeJson, "- ")}\n` + `${prefixLines(afterJson, "+ ")}`;
  return {
    path,
    type: "update",
    before,
    after,
    beforeJson,
    afterJson,
    diffText: `path: ${path}\n- ${beforeJson}\n+ ${afterJson}`,
    diffPretty,
  };
}

/**
 * Format a state change (from immer-style change objects).
 */
export function formatChange(change: {
  path: string;
  action?: string;
  previousValue: any;
  newValue: any;
}): DiffEntry {
  const prev = change.previousValue;
  const next = change.newValue;
  let kind: "add" | "remove" | "update" = "update";
  if (change.action === "unset") {
    kind = "remove";
  } else if (prev === undefined && next !== undefined) {
    kind = "add";
  }
  const beforeJson = simpleStringify(prev);
  const afterJson = simpleStringify(next);
  const diffPretty =
    `path: ${change.path}\n` +
    `${prefixLines(beforeJson, "- ")}\n` +
    `${prefixLines(afterJson, "+ ")}`;
  return {
    path: change.path,
    type: kind,
    before: prev,
    after: next,
    beforeJson,
    afterJson,
    diffText: `path: ${change.path}\n- ${beforeJson}\n+ ${afterJson}`,
    diffPretty,
  };
}

// =============================================================================
// LOG ENTRY CREATION
// =============================================================================

export interface XsLogEntry {
  ts: number;
  perfTs?: number;
  startPerfTs?: number;
  traceId?: string;
  /** W3C span ID generated by `withSpan`. Undefined for entries produced outside any span. */
  spanId?: string;
  /** Parent span ID (innermost enclosing span). Undefined for root spans. */
  parentSpanId?: string;
  /**
   * Event kind. Well-known values:
   * - `"interaction"` — user interaction (click, input, etc.)
   * - `"navigate"` — route navigation
   * - `"api:start"` / `"api:complete"` — HTTP request lifecycle
   * - `"handler:start"` / `"handler:complete"` / `"handler:error"` — event handler lifecycle
   * - `"state:change"` — container state mutation
   * - `"sandbox:warn"` — a banned DOM API was accessed while `strictDomSandbox` is `false`;
   *   the access was allowed but flagged. Strict boolean mode and string-array allow-list
   *   mode throw instead unless the API is exempted. Contains `api` and optionally `help`
   *   fields.
   * - `"log:debug"` | `"log:info"` | `"log:warn"` | `"log:error"` — Log.* calls from
   *   expressions. Contains `args: unknown[]`.
   * - `"app:randomBytes"` — App.randomBytes(n) called. Contains `n: number`.
   * - `"app:mark"` — App.mark(label). Contains `label: string`, `perfTs: number`.
   * - `"app:measure"` — App.measure(label, from, to?). Contains `duration: number`.
   * - `"app:fetch"` — App.fetch(url) called. Contains `url: string`, `method: string`.
   * - `"clipboard:copy"` — Clipboard.copy(text). Contains `length: number`.
   * - `"navigate"` — navigate(to, options) call. Contains `to: string`,
   *   `target: "_self" | "_blank"`. Emitted whether navigation goes through the
   *   router or opens an external tab.
   * - `"ws:connect"` | `"ws:message"` | `"ws:error"` | `"ws:close"` — WebSocket lifecycle.
   * - `"eventsource:connect"` | `"eventsource:message"` | `"eventsource:error"` | `"eventsource:close"` — EventSource lifecycle.
   * - `"build"` — build-time validation diagnostic echoed at runtime; produced by the
   *   analyzer pipeline (plan #13). Contains `code: string`, `severity`, `file`, `line`,
   *   `column`, `message`, and optional `data` / `suggestions`.
   * - `"errors"` — structured error event; produced when the error pipeline encounters a
   *   noteworthy condition (unhandled error, retry exhausted, circuit open, etc.) (plan #07).
   *   Contains `code: ErrorDiagnosticCode`, `source: ErrorSource`, `severity`, `message`,
   *   and optionally `componentUid`, `correlationId`.
   * - `"audit"` — audit-pipeline self-diagnostic; produced when the audit subsystem
   *   encounters a structural problem (redaction gap, sink failure, buffer overflow, etc.)
   *   (plan #15). Contains `code: AuditDiagCode`, `severity`, `message`, optional `data`.
   * - `"compile"` — a script block that is not running as compiled JavaScript.
   *   Contains `code: CompileDiagnosticCode` (one of `compile-unsupported-node`,
   *   `compile-unserializable-literal`, `compile-runtime-fallback`,
   *   `compile-source-unavailable`), `severity`, `sourceId`, `message`, and, where the
   *   compiler knows them, `construct` / `line` / `column`. Recorded whenever a
   *   fallback happens; `xmluiConfig.reportCompileFallbacks` additionally prints it.
   * - `"a11y"` — accessibility linter finding emitted at runtime when
   *   `App.xmluiConfig.strictAccessibility` is truthy; produced by the accessibility
   *   module (plan #05). Contains `code: A11yCode`, `severity`, `componentName`,
   *   `message`, and optional `fix`.
   * - `"reactive-cycle"` — a reactive dependency cycle detected at app startup by
   *   the static graph analyzer (plan #03). Contains `severity: "warn" | "error"`,
   *   `cycle: string[]` (node ids in order, cycle closed implicitly), `nodes` (resolved
   *   `ReactiveNode[]`), `message` (human-readable diagnostic from `formatCycle`),
   *   and `cycleId` (stable hash for deduplication within a session).
   * - `"type-contract"` — a parse-time type-contract violation surfaced at runtime
   *   when `App.xmluiConfig.strictTypeContracts` is truthy; produced by the
   *   type-contract verifier (plan #01). Contains `code: TypeContractCode`,
   *   `severity`, `componentName`, optional `propName` / `expected` / `actual`,
   *   `message`, and optional `suggestion`.
   * - `"lifecycle"` — a lifecycle event or violation (plan #04). Contains
   *   `severity: "info" | "warn" | "error"`, `phase: "mount" | "unmount" |
   *   "beforeDispose"`, `componentUid`, optional `componentType` /
   *   `componentLabel`, optional `durationMs` (info entries), optional
   *   `reason: LifecycleViolationReason` (warn/error entries), and optional
   *   `error: { message, stack? }`. Severity escalates from `warn` to `error`
   *   when `App.xmluiConfig.strictLifecycle` is truthy.
   * - `"concurrency"` — handler-concurrency event or diagnostic emitted by the
   *   handler-coordinator surface (plan #06). Contains
   *   `code: ConcurrencyCode` (one of `concurrency-handler-cancelled`,
   *   `concurrency-handler-timeout`, `concurrency-handler-dropped`,
   *   `concurrency-handler-superseded`, `concurrency-transactional-conflict`),
   *   `severity: "info" | "warn" | "error"`, optional `componentUid` /
   *   `eventName`, and `message`. W3-6 ships only the API surface (token
   *   types + coordinator stub); the dispatcher wiring that emits these
   *   entries lands in W7-1.
   * - `"forms"` — forms-validation diagnostic emitted by the validator
   *   registry, cross-field `<FormValidator>`, server-error mapping, or
   *   submission guard (plan #09). Contains `code: FormDiagnosticCode`
   *   (one of `unknown-validator`, `duplicate-validator`,
   *   `server-error-unmapped`, `submit-while-busy`, `csrf-token-missing`,
   *   `validator-throw`, `deprecated-alias`), `severity: "info" | "warn"
   *   | "error"`, optional `formId` / `fieldName` / `validatorName`, and
   *   `message`. Severity escalates from `warn` to `error` when
   *   `App.xmluiConfig.strictForms` is truthy.
   * - `"i18n"` — internationalisation diagnostic (plan #11). Contains
   *   `code: I18nDiagnosticCode`, `severity`, optional `locale` / `key`, and `message`.
   * - `"scheduler"` — scheduler/determinism event or diagnostic (plan #16). Contains
   *   `code?: DeterminismDiagCode`, `severity`, optional `traceId`, and `message`.
   * - `"theming"` — theming-sandbox diagnostic (plan #08) emitted by the
   *   theme validator or the inline-style validator. Contains
   *   `code: ThemeDiagnosticCode` (one of `invalid-theme-value`,
   *   `unknown-theme-variable`, `raw-css-in-prop`, `important-blocked`,
   *   `url-in-style`, `position-fixed-blocked`),
   *   `severity: "warn" | "error"`, optional `variableName` / `propName`
   *   / `componentName` / `expected` / `actual`, and `message`. Severity
   *   escalates from `warn` to `error` when
   *   `App.xmluiConfig.strictTheming` is truthy.
   * - `"udc"` — user-defined-component sandbox diagnostic (plan #14)
   *   emitted by the UDC contract / scope / capability gates. Contains
   *   `code: UdcDiagCode` (one of `udc-prop-undeclared`,
   *   `udc-prop-shape-mismatch`, `udc-event-undeclared`,
   *   `udc-method-undeclared`, `udc-slot-undeclared`, `udc-scope-leak`,
   *   `udc-capability-missing`, `udc-capability-undeclared`,
   *   `udc-manifest-mismatch`, `udc-untrusted-violation`),
   *   `severity: "info" | "warn" | "error"`, `udc` (the component name),
   *   optional `file` / `line` / `column`, and `message`. Severity
   *   escalates to `error` when `App.xmluiConfig.strictUdcSandbox` is truthy.
   * - `"versioning"` — versioning diagnostic (plan #12) emitted by the
   *   versioning verifier at parse / runtime when markup references
   *   deprecated, removed, renamed, experimental, or internal API
   *   elements. Contains `code: VersioningDiagnosticCode` (one of
   *   `deprecated-component`, `deprecated-prop`, `deprecated-event`,
   *   `deprecated-method`, `deprecated-value`, `removed-prop`,
   *   `renamed-prop`, `experimental-use`, `default-value-changed`,
   *   `internal-component-use`), `severity: "info" | "warn" | "error"`,
   *   optional `componentName` / `propName` / `eventName` /
   *   `methodName` / `deprecatedSince` / `removedIn` / `replacement`,
   *   and `message`. Severity escalates from `warn` to `error` for
   *   `removed-prop` and `internal-component-use` when
   *   `App.xmluiConfig.strictVersioning` is truthy. Per-session
   *   deduplication by `(componentName, propName, code)` keeps the
   *   trace bounded.
   */
  kind?: string;
  eventName?: string;
  componentType?: string;
  componentLabel?: string;
  uid?: string;
  text?: string;
  diffPretty?: string;
  diffJson?: DiffEntry[];
  error?: { message: string; stack?: string };
  [key: string]: any; // Allow additional properties
}

/**
 * Push a log entry to window._xsLogs with max limit enforcement.
 *
 * @param entry - The log entry to push.
 * @param xsLogMax - Maximum buffer size. Defaults to the app's configured
 *   `xsVerboseLogMax` (published by AppContent as `window._xsLogMax`), else 200.
 *   When the buffer is full:
 *   - `"drop-oldest"` (default): evicts the oldest evictable entries.
 *   - `"drop-newest"`: drops `entry` and returns `false`.
 *   - `"block"`: drops `entry`, emits an `audit-buffer-overflow` info entry,
 *     and returns `false`.
 * @returns `true` when the entry was added, `false` when it was dropped.
 */
export function pushXsLog(
  entry: XsLogEntry,
  xsLogMaxArg?: number,
  onOverflow: "drop-oldest" | "drop-newest" | "block" = "drop-oldest",
): boolean {
  if (typeof window === "undefined") return false;
  const w = window as any;
  // _xsLogs is only initialized by AppContent when xsVerbose=true.
  // If it doesn't exist, tracing is off — noop.
  if (!Array.isArray(w._xsLogs)) return false;
  const xsLogMax =
    xsLogMaxArg ?? (Number.isFinite(w._xsLogMax) && w._xsLogMax > 0 ? w._xsLogMax : 200);

  const preservedEntry = isPreservedLogKind(entry?.kind);
  const bounded = Number.isFinite(xsLogMax) && xsLogMax > 0;
  if (bounded) {
    // --- Each class has its own cap (#3969): high-frequency entries `xsLogMax`, the kinds
    // --- kept for interaction replay PRESERVED_LOG_FACTOR times that.
    const preservedMax = xsLogMax * PRESERVED_LOG_FACTOR;
    const counts = xsLogCounts(w);
    const full = preservedEntry ? counts.preserved >= preservedMax : counts.evictable >= xsLogMax;
    if (full) {
      if (onOverflow === "drop-newest") {
        return false;
      }
      if (onOverflow === "block") {
        // Emit overflow diagnostic (but only if there's room to avoid recursion)
        if (w._xsLogs.length < xsLogMax + preservedMax + 10) {
          w._xsLogs.push(
            safeClone({
              ts: Date.now(),
              kind: "audit",
              code: "audit-buffer-overflow",
              severity: "warn",
              message: `Audit log buffer overflow (capacity: ${xsLogMax}). Entry dropped.`,
            }),
          );
        }
        return false;
      }
      // --- "drop-oldest" (default): bring the full class down to TRIM_TARGET of its cap in one
      // --- pass, so the trim runs once per batch of pushes rather than on every push
      trimXsLogs(
        w._xsLogs,
        preservedEntry ? xsLogMax : Math.floor(xsLogMax * TRIM_TARGET),
        preservedEntry ? Math.floor(preservedMax * TRIM_TARGET) : preservedMax,
      );
    }
  }

  // Safe-clone the entry to prevent circular references from live objects
  // (e.g., React Query cache) from poisoning _xsLogs and breaking JSON export.
  const cloned = safeClone(entry);
  // --- Counts as of now (after any trim), then account for the new entry
  const counts = xsLogCounts(w);
  w._xsLogs.push(cloned);
  if (preservedEntry) counts.preserved++;
  else counts.evictable++;
  counts.length = w._xsLogs.length;
  // Phase 4 of plan #15: forward to the audit pipeline (redaction → sampling → sinks).
  try {
    processAuditEntry(cloned);
  } catch {
    // pipeline must not break logging
  }
  return true;
}

/**
 * Kinds kept for Playwright test generation and semantic trace comparison:
 * everything needed to reconstruct user journeys (interactions, navigation,
 * APIs, handlers, modals, toasts), plus any `native:*` entry, plus the rare
 * `concurrency` / `scheduler` diagnostics a render-pass storm would otherwise
 * turn over before anyone reads them (#3956). High-frequency kinds
 * (state:changes, component:vars:*, api:lifecycle) are evictable.
 */
const PRESERVED_LOG_KINDS = new Set([
  "interaction",
  "navigate",
  "api:start",
  "api:complete",
  "api:error",
  "handler:start",
  "handler:complete",
  "modal:show",
  "modal:confirm",
  "modal:cancel",
  "toast",
  "submenu:open",
  "selection:change",
  "focus:change",
  "method:call",
  "value:change",
  "concurrency",
  "scheduler",
]);

export function isPreservedLogKind(kind: unknown): boolean {
  return typeof kind === "string" && (PRESERVED_LOG_KINDS.has(kind) || kind.startsWith("native:"));
}

/**
 * Preserved kinds have their own cap, this many times `xsVerboseLogMax` (#3969).
 * Without one they were never evicted, so a long-lived app with tracing on grew
 * the buffer for its whole life.
 */
export const PRESERVED_LOG_FACTOR = 10;

/** A trim brings a full class down to this share of its cap, so it runs once per batch. */
const TRIM_TARGET = 0.9;

type XsLogCounts = { logs: any[]; length: number; preserved: number; evictable: number };

/**
 * Per-class entry counts for `w._xsLogs`, kept on `w._xsLogCounts` so the
 * capacity check on each push is O(1). Recounted when the array was replaced
 * or changed length behind pushXsLog's back (a direct push, a test, a host).
 */
function xsLogCounts(w: any): XsLogCounts {
  const logs: any[] = w._xsLogs;
  let counts: XsLogCounts | undefined = w._xsLogCounts;
  if (!counts || counts.logs !== logs || counts.length !== logs.length) {
    let preserved = 0;
    for (const entry of logs) {
      if (isPreservedLogKind(entry?.kind)) preserved++;
    }
    counts = { logs, length: logs.length, preserved, evictable: logs.length - preserved };
    w._xsLogCounts = counts;
  }
  return counts;
}

/**
 * Keep the newest `maxEvictable` high-frequency entries and the newest
 * `maxPreserved` preserved ones, in place, in their original order. One
 * backward pass to choose and one forward pass to compact: no sort and no
 * merged copy, since the buffer is already in insertion order.
 */
export function trimXsLogs(logs: any[], maxEvictable: number, maxPreserved: number): void {
  const keep = new Uint8Array(logs.length);
  let evictable = 0;
  let preserved = 0;
  for (let i = logs.length - 1; i >= 0; i--) {
    if (isPreservedLogKind(logs[i]?.kind)) {
      if (preserved < maxPreserved) {
        keep[i] = 1;
        preserved++;
      }
    } else if (evictable < maxEvictable) {
      keep[i] = 1;
      evictable++;
    }
  }
  let write = 0;
  for (let i = 0; i < logs.length; i++) {
    if (keep[i]) logs[write++] = logs[i];
  }
  logs.length = write;
}

/**
 * Trim _xsLogs so it holds at most `maxSize` high-frequency entries and at most
 * `maxSize * PRESERVED_LOG_FACTOR` preserved ones (see PRESERVED_LOG_KINDS).
 * Kept for callers of the earlier API; pushXsLog uses trimXsLogs directly.
 */
export function splicePreservingInteractions(logs: any[], maxSize: number): void {
  trimXsLogs(logs, maxSize, maxSize * PRESERVED_LOG_FACTOR);
}

/**
 * Create a log entry with common fields populated.
 *
 * The entry is stamped with the current W3C trace context (traceId, spanId,
 * parentSpanId) from `correlation.currentContext()` when an active span exists.
 * Entries produced outside any span use the boot-trace ID as fallback and
 * emit an `audit-correlation-missing` info diagnostic.
 */
export function createLogEntry(kind: string, extras: Partial<XsLogEntry> = {}): XsLogEntry {
  const w = typeof window !== "undefined" ? (window as any) : {};
  const ctx = currentContext();
  const traceId = ctx ? ctx.traceId : (w._xsCurrentTrace ?? BOOT_TRACE_ID);
  // Only emit `audit-correlation-missing` for "user-facing" kinds that *should*
  // happen inside an active span. Framework-internal/diagnostic kinds
  // (versioning, forms, audit, build, errors, lifecycle, sandbox warnings,
  // Log.* calls, i18n) often fire outside spans by design, so suppress.
  const INTERNAL_KINDS = new Set([
    "audit",
    "versioning",
    "forms",
    "build",
    "errors",
    "lifecycle",
    "sandbox:warn",
    "log:debug",
    "log:info",
    "log:warn",
    "log:error",
    "i18n",
    "debug-source",
  ]);
  if (!ctx && !INTERNAL_KINDS.has(kind) && Array.isArray(w._xsLogs)) {
    // Per-session dedup by kind to bound the diagnostic volume.
    const seen: Set<string> = (w._xsCorrelationMissingSeen ??= new Set<string>());
    if (!seen.has(kind)) {
      seen.add(kind);
      w._xsLogs.push({
        ts: Date.now(),
        kind: "audit",
        code: "audit-correlation-missing",
        severity: "info",
        message: `Trace entry of kind "${kind}" was produced outside any active span; used boot-trace fallback.`,
        offendingKind: kind,
      });
    }
  }
  const entry: XsLogEntry = {
    ts: Date.now(),
    perfTs: typeof performance !== "undefined" ? performance.now() : undefined,
    traceId,
    spanId: ctx?.spanId,
    parentSpanId: ctx?.parentSpanId,
    kind,
    ...extras,
  };
  return entry;
}

/**
 * No-op. Inspector data is captured via pushXsLog; this previously also
 * mirrored every trace to the browser console, which flooded devtools.
 */
export function xsConsoleLog(..._args: any[]): void {}

// =============================================================================
// TRACE ID MANAGEMENT
// =============================================================================

const traceStack: string[] = [];

/**
 * Generate a unique trace ID.
 */
export function generateTraceId(): string {
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Push a trace ID onto the stack and set it as current.
 */
export function pushTrace(preferredId?: string): string {
  const id = preferredId || generateTraceId();
  traceStack.push(id);
  if (typeof window !== "undefined") {
    (window as any)._xsCurrentTrace = id;
  }
  return id;
}

/**
 * Pop the current trace ID from the stack.
 */
export function popTrace(): void {
  traceStack.pop();
  if (typeof window !== "undefined") {
    (window as any)._xsCurrentTrace = traceStack[traceStack.length - 1];
  }
}

/**
 * Get the current trace ID.
 * After startup is complete, never return the startup trace — events that
 * fire without an active interaction trace should get no traceId rather
 * than being incorrectly attributed to startup.
 */
export function getCurrentTrace(): string | undefined {
  if (typeof window !== "undefined") {
    const w = window as any;
    const current = w._xsCurrentTrace;
    if (current && w._xsStartupComplete && current === w._xsStartupTrace) {
      return undefined;
    }
    return current;
  }
  return traceStack[traceStack.length - 1];
}
