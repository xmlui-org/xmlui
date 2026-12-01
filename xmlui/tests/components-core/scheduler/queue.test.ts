import { describe, expect, it } from "vitest";

import { createScheduler } from "../../../src/components-core/scheduler";

describe("createScheduler", () => {
  it("runs concurrent tasks immediately", async () => {
    const calls: string[] = [];
    const scheduler = createScheduler("concurrent");
    await scheduler.enqueue({
      traceId: "t",
      spanId: "s",
      enqueuedAt: 1,
      label: "a",
      handler: async () => {
        calls.push("a");
      },
    });
    await scheduler.drain("t");
    expect(calls).toEqual(["a"]);
  });

  it("drains fifo tasks in enqueue order", async () => {
    const calls: string[] = [];
    const scheduler = createScheduler("fifo");
    const promises = [];
    for (const label of ["a", "b"]) {
      promises.push(scheduler.enqueue({
        traceId: "t",
        spanId: label,
        enqueuedAt: calls.length,
        label,
        handler: async () => {
          calls.push(label);
        },
      }));
    }
    await Promise.all(promises);
    await scheduler.drain("t");
    expect(calls).toEqual(["a", "b"]);
  });

  it("allows different fifo traces to drain independently", async () => {
    const calls: string[] = [];
    const scheduler = createScheduler("fifo");
    const a = scheduler.enqueue({
      traceId: "a",
      spanId: "a1",
      enqueuedAt: 1,
      label: "a1",
      handler: async () => {
        await Promise.resolve();
        calls.push("a1");
      },
    });
    const b = scheduler.enqueue({
      traceId: "b",
      spanId: "b1",
      enqueuedAt: 2,
      label: "b1",
      handler: async () => {
        calls.push("b1");
      },
    });
    await Promise.all([a, b]);
    expect(calls).toEqual(["b1", "a1"]);
  });

  it("reports reordered concurrent completions", async () => {
    const diagnostics: any[] = [];
    const resolvers: Array<() => void> = [];
    const scheduler = createScheduler("concurrent", {
      onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
    });
    const first = scheduler.enqueue({
      traceId: "t",
      spanId: "first",
      enqueuedAt: 1,
      label: "first",
      handler: () => new Promise<void>((resolve) => resolvers.push(resolve)),
    });
    const second = scheduler.enqueue({
      traceId: "t",
      spanId: "second",
      enqueuedAt: 2,
      label: "second",
      handler: async () => undefined,
    });
    await second;
    resolvers[0]();
    await first;
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: "determinism-handler-reordered",
        traceId: "t",
      }),
    ]);
  });

  it("rejects fifo tasks beyond maxQueuedPerTrace", async () => {
    const diagnostics: any[] = [];
    const scheduler = createScheduler("fifo", {
      maxQueuedPerTrace: 1,
      onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
    });
    const hold = scheduler.enqueue({
      traceId: "t",
      spanId: "first",
      enqueuedAt: 1,
      label: "first",
      handler: () => new Promise<void>(() => undefined),
    });
    const rejected = scheduler.enqueue({
      traceId: "t",
      spanId: "second",
      enqueuedAt: 2,
      label: "second",
      handler: async () => undefined,
    });
    await expect(rejected).rejects.toThrow("maxQueuedPerTrace");
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: "determinism-convergence-failed",
        traceId: "t",
      }),
    ]);
    void hold.catch(() => undefined);
  });

  // --- #3956: a handler waiting behind another on its trace says so, naming what it waits for.
  it("reports a fifo task queued behind the running task and the queue", async () => {
    const diagnostics: any[] = [];
    const scheduler = createScheduler("fifo", {
      onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
    });
    let release!: () => void;
    const first = scheduler.enqueue({
      traceId: "t",
      spanId: "first",
      enqueuedAt: 1,
      label: "toggle.didChange",
      handler: () => new Promise<void>((resolve) => (release = resolve)),
    });
    await Promise.resolve();
    const second = scheduler.enqueue({
      traceId: "t",
      spanId: "second",
      enqueuedAt: 2,
      label: "list.visibleRangeDidChange",
      handler: async () => undefined,
    });
    const third = scheduler.enqueue({
      traceId: "t",
      spanId: "third",
      enqueuedAt: 3,
      label: "save.success",
      handler: async () => undefined,
    });
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: "determinism-handler-queued",
        severity: "info",
        traceId: "t",
        data: { label: "list.visibleRangeDidChange", behind: ["toggle.didChange"], depth: 1 },
      }),
      expect.objectContaining({
        code: "determinism-handler-queued",
        traceId: "t",
        data: {
          label: "save.success",
          behind: ["toggle.didChange", "list.visibleRangeDidChange"],
          depth: 2,
        },
      }),
    ]);
    release();
    await Promise.all([first, second, third]);
  });

  it("does not report a fifo task enqueued on an idle trace", async () => {
    const diagnostics: any[] = [];
    const scheduler = createScheduler("fifo", {
      onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
    });
    await scheduler.enqueue({
      traceId: "t",
      spanId: "only",
      enqueuedAt: 1,
      label: "only",
      handler: async () => undefined,
    });
    await scheduler.enqueue({
      traceId: "t",
      spanId: "next",
      enqueuedAt: 2,
      label: "next",
      handler: async () => undefined,
    });
    expect(diagnostics).toEqual([]);
  });

  it("queuedLabels lists the running task first, then the queue, and empties when idle", async () => {
    const scheduler = createScheduler("fifo");
    expect(scheduler.queuedLabels("t")).toEqual([]);
    let release!: () => void;
    const first = scheduler.enqueue({
      traceId: "t",
      spanId: "first",
      enqueuedAt: 1,
      label: "first",
      handler: () => new Promise<void>((resolve) => (release = resolve)),
    });
    await Promise.resolve();
    const second = scheduler.enqueue({
      traceId: "t",
      spanId: "second",
      enqueuedAt: 2,
      label: "second",
      handler: async () => undefined,
    });
    expect(scheduler.queuedLabels("t")).toEqual(["first", "second"]);
    expect(scheduler.queuedLabels("other")).toEqual([]);
    release();
    await Promise.all([first, second]);
    expect(scheduler.queuedLabels("t")).toEqual([]);
  });
});
