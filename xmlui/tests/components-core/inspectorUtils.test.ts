import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  safeStringify,
  safeClone,
  simpleStringify,
  prefixLines,
  formatDiff,
  formatChange,
  pushXsLog,
  splicePreservingInteractions,
  PRESERVED_LOG_FACTOR,
  isPreservedLogKind,
  createLogEntry,
  generateTraceId,
  pushTrace,
  popTrace,
  getCurrentTrace,
} from "../../src/components-core/inspector/inspectorUtils";

/**
 * Unit tests for inspectorUtils.ts utility functions.
 */

describe("inspectorUtils", () => {
  // ==========================================================================
  // SAFE STRINGIFY
  // ==========================================================================
  describe("safeStringify", () => {
    it("handles undefined", () => {
      expect(safeStringify(undefined)).toBe("undefined");
    });

    it("handles null", () => {
      expect(safeStringify(null)).toBe("null");
    });

    it("handles primitives", () => {
      expect(safeStringify(42)).toBe("42");
      expect(safeStringify("hello")).toBe('"hello"');
      expect(safeStringify(true)).toBe("true");
    });

    it("handles simple objects", () => {
      const result = safeStringify({ a: 1, b: "test" });
      expect(JSON.parse(result)).toEqual({ a: 1, b: "test" });
    });

    it("handles arrays", () => {
      const result = safeStringify([1, 2, 3]);
      expect(JSON.parse(result)).toEqual([1, 2, 3]);
    });

    it("handles functions by replacing with [Function]", () => {
      const obj = { fn: () => {} };
      const result = safeStringify(obj);
      expect(result).toContain("[Function]");
    });

    it("handles circular references", () => {
      const obj: any = { a: 1 };
      obj.self = obj;
      const result = safeStringify(obj);
      expect(result).toContain("[Circular]");
    });

    it("handles nested circular references", () => {
      const obj: any = { a: { b: { c: 1 } } };
      obj.a.b.parent = obj.a;
      const result = safeStringify(obj);
      expect(result).toContain("[Circular]");
    });

    it("serializes a shared (non-circular) object in full at each occurrence", () => {
      const shared = { a: 1 };
      const result = JSON.parse(safeStringify({ x: shared, y: shared }));
      expect(result).toEqual({ x: { a: 1 }, y: { a: 1 } });
    });

    it("serializes an object repeated in an array in full", () => {
      const rec = { id: 7, tags: ["t"] };
      const result = JSON.parse(safeStringify([rec, rec, { nested: rec }]));
      expect(result).toEqual([rec, rec, { nested: rec }]);
    });

    it("marks only the back-reference of a cycle reached through a shared object", () => {
      const shared: any = { name: "s" };
      shared.self = shared;
      const result = JSON.parse(safeStringify({ x: shared, y: shared }));
      expect(result).toEqual({
        x: { name: "s", self: "[Circular]" },
        y: { name: "s", self: "[Circular]" },
      });
    });

    it("marks a deep back-reference to an ancestor as circular", () => {
      const root: any = { child: { grandchild: {} } };
      root.child.grandchild.up = root;
      const result = JSON.parse(safeStringify(root));
      expect(result).toEqual({ child: { grandchild: { up: "[Circular]" } } });
    });

    it("falls back to marking repeats when shared subtrees would expand exponentially", () => {
      // 40 levels, each pointing twice at the next: 2^40 paths when expanded in full.
      let node: any = { leaf: true };
      for (let i = 0; i < 40; i++) node = { left: node, right: node };
      const result = JSON.parse(safeStringify(node));
      expect(result.left.left.left).toBeTypeOf("object");
      expect(result.right).toBe("[Shared]");
    });

    it("handles Window object", () => {
      const obj = { win: window };
      const result = safeStringify(obj);
      expect(result).toContain("[Window]");
    });

    it("handles Document object", () => {
      const obj = { doc: document };
      const result = safeStringify(obj);
      expect(result).toContain("[Document]");
    });

    it("handles DOM nodes", () => {
      const div = document.createElement("div");
      const obj = { element: div };
      const result = safeStringify(obj);
      expect(result).toContain("[DOM Node]");
    });
  });

  // ==========================================================================
  // SIMPLE STRINGIFY
  // ==========================================================================
  describe("safeClone", () => {
    it("keeps shared references instead of replacing them with [Circular]", () => {
      const status = { state: "ok" };
      const clone = safeClone({ recStatus: [status, status], latest: status });
      expect(clone).toEqual({
        recStatus: [{ state: "ok" }, { state: "ok" }],
        latest: { state: "ok" },
      });
    });

    it("still replaces a true cycle with [Circular]", () => {
      const a: any = { v: 1 };
      a.me = a;
      expect(safeClone(a)).toEqual({ v: 1, me: "[Circular]" });
    });
  });

  describe("simpleStringify", () => {
    it("handles undefined", () => {
      expect(simpleStringify(undefined)).toBe("undefined");
    });

    it("handles objects with formatting", () => {
      const result = simpleStringify({ a: 1 });
      expect(result).toContain("\n"); // Should have newlines from formatting
      expect(JSON.parse(result)).toEqual({ a: 1 });
    });

    it("returns String() for non-serializable values", () => {
      const circular: any = {};
      circular.self = circular;
      // simpleStringify doesn't handle circular refs, so it falls back to String()
      const result = simpleStringify(circular);
      expect(result).toBe("[object Object]");
    });
  });

  // ==========================================================================
  // PREFIX LINES
  // ==========================================================================
  describe("prefixLines", () => {
    it("prefixes single line", () => {
      expect(prefixLines("hello", "- ")).toBe("- hello");
    });

    it("prefixes multiple lines", () => {
      expect(prefixLines("line1\nline2\nline3", "+ ")).toBe("+ line1\n+ line2\n+ line3");
    });

    it("handles empty string", () => {
      expect(prefixLines("", "- ")).toBe("- ");
    });

    it("handles empty prefix", () => {
      expect(prefixLines("hello\nworld", "")).toBe("hello\nworld");
    });
  });

  // ==========================================================================
  // FORMAT DIFF
  // ==========================================================================
  describe("formatDiff", () => {
    it("creates correct structure", () => {
      const result = formatDiff("test.path", 1, 2);
      expect(result.path).toBe("test.path");
      expect(result.type).toBe("update");
      expect(result.before).toBe(1);
      expect(result.after).toBe(2);
      expect(result.beforeJson).toBe("1");
      expect(result.afterJson).toBe("2");
    });

    it("generates diffText", () => {
      const result = formatDiff("x", "old", "new");
      expect(result.diffText).toContain("path: x");
      expect(result.diffText).toContain('"old"');
      expect(result.diffText).toContain('"new"');
    });

    it("generates diffPretty with prefixes", () => {
      const result = formatDiff("myVar", { a: 1 }, { a: 2 });
      expect(result.diffPretty).toContain("path: myVar");
      expect(result.diffPretty).toContain("- ");
      expect(result.diffPretty).toContain("+ ");
    });

    it("handles undefined values", () => {
      const result = formatDiff("newVar", undefined, "value");
      expect(result.beforeJson).toBe("undefined");
      expect(result.afterJson).toBe('"value"');
    });
  });

  // ==========================================================================
  // FORMAT CHANGE
  // ==========================================================================
  describe("formatChange", () => {
    it("detects add type (undefined to value)", () => {
      const result = formatChange({
        path: "newVar",
        previousValue: undefined,
        newValue: 42,
      });
      expect(result.type).toBe("add");
    });

    it("detects remove type (action: unset)", () => {
      const result = formatChange({
        path: "oldVar",
        action: "unset",
        previousValue: "value",
        newValue: undefined,
      });
      expect(result.type).toBe("remove");
    });

    it("detects update type (value to different value)", () => {
      const result = formatChange({
        path: "myVar",
        previousValue: 1,
        newValue: 2,
      });
      expect(result.type).toBe("update");
    });

    it("generates correct structure", () => {
      const result = formatChange({
        path: "data.items",
        previousValue: [1, 2],
        newValue: [1, 2, 3],
      });
      expect(result.path).toBe("data.items");
      expect(result.before).toEqual([1, 2]);
      expect(result.after).toEqual([1, 2, 3]);
      expect(result.diffPretty).toContain("path: data.items");
    });
  });

  // ==========================================================================
  // PUSH XS LOG
  // ==========================================================================
  describe("pushXsLog", () => {
    let originalXsLogs: any;

    beforeEach(() => {
      originalXsLogs = (window as any)._xsLogs;
      (window as any)._xsLogs = undefined;
    });

    afterEach(() => {
      (window as any)._xsLogs = originalXsLogs;
    });

    it("is a noop when _xsLogs does not exist (xsVerbose off)", () => {
      pushXsLog({ ts: 123, kind: "test" });
      expect((window as any)._xsLogs).toBeUndefined();
    });

    it("appends to existing _xsLogs array", () => {
      (window as any)._xsLogs = [{ ts: 1, kind: "existing" }];
      pushXsLog({ ts: 2, kind: "new" });
      expect((window as any)._xsLogs).toHaveLength(2);
    });

    it("enforces max limit", () => {
      (window as any)._xsLogs = []; // simulate xsVerbose on
      for (let i = 0; i < 10; i++) {
        pushXsLog({ ts: i, kind: "test" }, 5);
      }
      expect((window as any)._xsLogs).toHaveLength(5);
      expect((window as any)._xsLogs[0].ts).toBe(5);
      expect((window as any)._xsLogs[4].ts).toBe(9);
    });

    it("uses default max of 200", () => {
      (window as any)._xsLogs = []; // simulate xsVerbose on
      for (let i = 0; i < 250; i++) {
        pushXsLog({ ts: i, kind: "test" });
      }
      // --- Trimmed in batches to 90% of the cap, so the length cycles between 181 and 200
      const logs = (window as any)._xsLogs;
      expect(logs.length).toBeLessThanOrEqual(200);
      expect(logs.length).toBeGreaterThan(180);
      expect(logs[logs.length - 1].ts).toBe(249);
    });

    // --- #3956: the rare diagnostics a render-pass storm used to turn over
    it("keeps concurrency and scheduler entries through an evictable flood", () => {
      expect(isPreservedLogKind("concurrency")).toBe(true);
      expect(isPreservedLogKind("scheduler")).toBe(true);
      expect(isPreservedLogKind("api:lifecycle")).toBe(false);
      (window as any)._xsLogs = [];
      pushXsLog({ ts: 0, kind: "concurrency", code: "concurrency-handler-timeout" } as any, 20);
      pushXsLog({ ts: 1, kind: "scheduler", code: "determinism-handler-queued" } as any, 20);
      for (let i = 2; i < 402; i++) {
        pushXsLog({ ts: i, kind: "render:pass" }, 20);
      }
      const kinds = (window as any)._xsLogs.map((entry: any) => entry.kind);
      expect(kinds.filter((kind: string) => kind === "concurrency")).toHaveLength(1);
      expect(kinds.filter((kind: string) => kind === "scheduler")).toHaveLength(1);
      expect(kinds.filter((kind: string) => kind === "render:pass").length).toBeLessThanOrEqual(20);
    });

    // --- #3969: the kinds kept for interaction replay used to be exempt from the cap
    it("bounds preserved kinds at PRESERVED_LOG_FACTOR times the cap", () => {
      (window as any)._xsLogs = [];
      for (let i = 0; i < 1000; i++) {
        pushXsLog({ ts: i, kind: i % 2 ? "handler:start" : "api:complete" }, 20);
      }
      const logs = (window as any)._xsLogs;
      expect(logs.length).toBeLessThanOrEqual(20 * PRESERVED_LOG_FACTOR);
      expect(logs.length).toBeGreaterThan(20 * PRESERVED_LOG_FACTOR * 0.9);
      expect(logs[logs.length - 1].ts).toBe(999);
    });

    it("keeps preserved entries through a flood of high-frequency ones", () => {
      (window as any)._xsLogs = [];
      pushXsLog({ ts: 0, kind: "interaction" }, 10);
      pushXsLog({ ts: 1, kind: "native:click" }, 10);
      for (let i = 2; i < 500; i++) {
        pushXsLog({ ts: i, kind: "state:changes" }, 10);
      }
      const logs = (window as any)._xsLogs;
      expect(logs.filter((e: any) => e.kind === "state:changes").length).toBeLessThanOrEqual(10);
      expect(logs.map((e: any) => e.kind).slice(0, 2)).toEqual(["interaction", "native:click"]);
      expect(logs[logs.length - 1].ts).toBe(499);
    });

    it("keeps entries in insertion order after a trim", () => {
      (window as any)._xsLogs = [];
      for (let i = 0; i < 300; i++) {
        pushXsLog({ ts: i, kind: i % 3 === 0 ? "navigate" : "state:changes" }, 20);
      }
      const ts = (window as any)._xsLogs.map((e: any) => e.ts);
      expect(ts).toEqual([...ts].sort((a: number, b: number) => a - b));
    });

    it("trims in batches, not on every push", () => {
      (window as any)._xsLogs = [];
      const lengths: number[] = [];
      for (let i = 0; i < 400; i++) {
        pushXsLog({ ts: i, kind: "state:changes" }, 100);
        lengths.push((window as any)._xsLogs.length);
      }
      // --- After filling, a trim drops to 90 and the next 10 pushes only append
      const trims = lengths.filter((n, i) => i > 0 && n < lengths[i - 1]).length;
      expect(trims).toBeLessThanOrEqual(Math.ceil(300 / 10) + 1);
      expect(Math.min(...lengths.slice(100))).toBeGreaterThanOrEqual(91);
    });

    it("recounts when the buffer is replaced or pushed to directly", () => {
      (window as any)._xsLogs = [];
      for (let i = 0; i < 5; i++) pushXsLog({ ts: i, kind: "state:changes" }, 5);
      (window as any)._xsLogs.push({ ts: 5, kind: "audit" }); // a direct push
      pushXsLog({ ts: 6, kind: "state:changes" }, 5);
      expect((window as any)._xsLogs.length).toBeLessThanOrEqual(5);
      (window as any)._xsLogs = [{ ts: 7, kind: "state:changes" }]; // replaced
      pushXsLog({ ts: 8, kind: "state:changes" }, 5);
      expect((window as any)._xsLogs.map((e: any) => e.ts)).toEqual([7, 8]);
    });
  });

  describe("splicePreservingInteractions", () => {
    it("bounds both classes and keeps order", () => {
      const logs = [
        ...Array.from({ length: 50 }, (_, i) => ({ ts: i, kind: i % 2 ? "toast" : "state:changes" })),
      ];
      splicePreservingInteractions(logs, 2);
      expect(logs.filter((e) => e.kind === "state:changes").map((e) => e.ts)).toEqual([46, 48]);
      expect(logs.filter((e) => e.kind === "toast").length).toBe(20);
      expect(logs.map((e) => e.ts)).toEqual([...logs.map((e) => e.ts)].sort((a, b) => a - b));
    });
  });

  // ==========================================================================
  // CREATE LOG ENTRY
  // ==========================================================================
  describe("createLogEntry", () => {
    let originalXsCurrentTrace: any;

    beforeEach(() => {
      originalXsCurrentTrace = (window as any)._xsCurrentTrace;
    });

    afterEach(() => {
      (window as any)._xsCurrentTrace = originalXsCurrentTrace;
    });

    it("creates entry with kind", () => {
      const entry = createLogEntry("test:event");
      expect(entry.kind).toBe("test:event");
    });

    it("includes timestamp", () => {
      const before = Date.now();
      const entry = createLogEntry("test");
      const after = Date.now();
      expect(entry.ts).toBeGreaterThanOrEqual(before);
      expect(entry.ts).toBeLessThanOrEqual(after);
    });

    it("includes performance timestamp", () => {
      const entry = createLogEntry("test");
      expect(entry.perfTs).toBeDefined();
      expect(typeof entry.perfTs).toBe("number");
    });

    it("includes current trace ID", () => {
      (window as any)._xsCurrentTrace = "trace-123";
      const entry = createLogEntry("test");
      expect(entry.traceId).toBe("trace-123");
    });

    it("merges extras", () => {
      const entry = createLogEntry("test", {
        componentType: "Button",
        eventName: "onClick",
      });
      expect(entry.componentType).toBe("Button");
      expect(entry.eventName).toBe("onClick");
    });
  });

  // ==========================================================================
  // TRACE ID MANAGEMENT
  // ==========================================================================
  describe("generateTraceId", () => {
    it("generates unique IDs", () => {
      const id1 = generateTraceId();
      const id2 = generateTraceId();
      expect(id1).not.toBe(id2);
    });

    it("starts with t- prefix", () => {
      const id = generateTraceId();
      expect(id).toMatch(/^t-/);
    });

    it("contains timestamp component", () => {
      const id = generateTraceId();
      // Format: t-{timestamp in base36}-{random}
      const parts = id.split("-");
      expect(parts.length).toBe(3);
      // Timestamp part should be parseable as base36
      const timestamp = parseInt(parts[1], 36);
      expect(timestamp).toBeGreaterThan(0);
    });
  });

  describe("pushTrace / popTrace / getCurrentTrace", () => {
    let originalXsCurrentTrace: any;

    beforeEach(() => {
      originalXsCurrentTrace = (window as any)._xsCurrentTrace;
      (window as any)._xsCurrentTrace = undefined;
    });

    afterEach(() => {
      // Clear the internal stack by popping until empty BEFORE restoring original value
      // (otherwise getCurrentTrace() returns undefined immediately and the loop never runs)
      while (getCurrentTrace()) {
        popTrace();
      }
      (window as any)._xsCurrentTrace = originalXsCurrentTrace;
    });

    it("pushTrace sets current trace", () => {
      const id = pushTrace("test-trace-1");
      expect(id).toBe("test-trace-1");
      expect(getCurrentTrace()).toBe("test-trace-1");
      expect((window as any)._xsCurrentTrace).toBe("test-trace-1");
    });

    it("pushTrace generates ID if not provided", () => {
      const id = pushTrace();
      expect(id).toMatch(/^t-/);
      expect(getCurrentTrace()).toBe(id);
    });

    it("popTrace restores previous trace", () => {
      pushTrace("trace-1");
      pushTrace("trace-2");
      expect(getCurrentTrace()).toBe("trace-2");

      popTrace();
      expect(getCurrentTrace()).toBe("trace-1");

      popTrace();
      expect(getCurrentTrace()).toBeUndefined();
    });

    it("handles nested traces correctly", () => {
      pushTrace("outer");
      expect(getCurrentTrace()).toBe("outer");

      pushTrace("middle");
      expect(getCurrentTrace()).toBe("middle");

      pushTrace("inner");
      expect(getCurrentTrace()).toBe("inner");

      popTrace();
      expect(getCurrentTrace()).toBe("middle");

      popTrace();
      expect(getCurrentTrace()).toBe("outer");

      popTrace();
      expect(getCurrentTrace()).toBeUndefined();
    });

    it("getCurrentTrace returns undefined when stack is empty", () => {
      expect(getCurrentTrace()).toBeUndefined();
    });
  });
});
