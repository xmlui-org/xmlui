export interface ScheduledTask {
  traceId: string;
  spanId: string;
  enqueuedAt: number;
  handler: () => Promise<void>;
  label: string;
}

export interface Scheduler {
  enqueue(task: ScheduledTask): Promise<void>;
  drain(traceId: string): Promise<void>;
  /**
   * Labels of the task running on `traceId` (first) and of the tasks queued
   * behind it, in queue order; empty when the trace is idle (#3956).
   */
  queuedLabels(traceId: string): string[];
  mode: "fifo" | "concurrent";
}

export interface SchedulerOptions {
  maxQueuedPerTrace?: number;
  strict?: boolean;
  onDiagnostic?: (diagnostic: {
    code:
      | "determinism-handler-reordered"
      | "determinism-convergence-failed"
      | "determinism-handler-queued";
    severity: "error" | "warn" | "info";
    message: string;
    traceId?: string;
    data?: unknown;
  }) => void;
}

type QueuedTask = ScheduledTask & {
  resolve: () => void;
  reject: (error: unknown) => void;
};

export function createScheduler(
  mode: "fifo" | "concurrent",
  options: SchedulerOptions = {},
): Scheduler {
  const queues = new Map<string, QueuedTask[]>();
  const drains = new Map<string, Promise<void>>();
  const activeCounts = new Map<string, number>();
  // --- The label of the FIFO task currently running on each trace, so a
  // --- `determinism-handler-queued` entry can name what the newcomer waits behind.
  const activeLabels = new Map<string, string>();
  // --- Traces whose drain loop is running right now (set and cleared synchronously).
  const draining = new Set<string>();
  const expectedConcurrentOrder = new Map<string, string[]>();
  const actualConcurrentOrder = new Map<string, string[]>();
  const reorderedConcurrentTraces = new Set<string>();
  const maxQueuedPerTrace = options.maxQueuedPerTrace ?? 64;

  const report = (diagnostic: Parameters<NonNullable<SchedulerOptions["onDiagnostic"]>>[0]) => {
    options.onDiagnostic?.(diagnostic);
  };

  return {
    mode,
    enqueue(task) {
      if (mode === "concurrent") {
        const expected = expectedConcurrentOrder.get(task.traceId) ?? [];
        expected.push(task.spanId);
        expectedConcurrentOrder.set(task.traceId, expected);
        return task.handler().finally(() => {
          const actual = actualConcurrentOrder.get(task.traceId) ?? [];
          actual.push(task.spanId);
          actualConcurrentOrder.set(task.traceId, actual);
          const expectedPrefix = expected.slice(0, actual.length);
          if (!sameOrder(expectedPrefix, actual) && !reorderedConcurrentTraces.has(task.traceId)) {
            reorderedConcurrentTraces.add(task.traceId);
            report({
              code: "determinism-handler-reordered",
              severity: options.strict ? "warn" : "info",
              traceId: task.traceId,
              message: "Concurrent handler completion order differed from enqueue order.",
              data: { expected: expectedPrefix, actual },
            });
          }
        });
      }
      const queue = queues.get(task.traceId) ?? [];
      // --- What the newcomer would wait for: the running task, then the queue.
      const activeLabel = activeLabels.get(task.traceId);
      const behind = [
        ...(activeLabel !== undefined ? [activeLabel] : []),
        ...queue.map((queued) => queued.label),
      ];
      const promise = new Promise<void>((resolve, reject) => {
        queue.push({ ...task, resolve, reject });
      });
      if (queue.length + (activeCounts.get(task.traceId) ?? 0) > maxQueuedPerTrace) {
        const rejected = queue.pop();
        rejected?.reject(new Error("Deterministic scheduler queue exceeded maxQueuedPerTrace."));
        report({
          code: "determinism-convergence-failed",
          severity: options.strict ? "error" : "warn",
          traceId: task.traceId,
          message: `Scheduler queue exceeded maxQueuedPerTrace (${maxQueuedPerTrace}).`,
          data: { maxQueuedPerTrace, label: task.label },
        });
        return promise;
      }
      if (behind.length > 0) {
        // --- #3956: a handler that has to wait for an earlier one on its trace is
        // --- the mechanism behind "the body ran at defaultHandlerTimeoutMs", so say
        // --- so while it happens.
        report({
          code: "determinism-handler-queued",
          severity: "info",
          traceId: task.traceId,
          message: `Handler ${task.label} queued behind ${behind.length} handler(s) on its trace.`,
          data: { label: task.label, behind, depth: behind.length },
        });
      }
      queues.set(task.traceId, queue);
      // --- `draining` is kept synchronously by drainQueue. The `drains` promise map
      // --- alone is not enough to decide here: its entry is removed in a `.finally`
      // --- microtask that runs AFTER an awaiting caller of the last task has resumed,
      // --- so a task enqueued in that continuation would never be drained.
      if (!draining.has(task.traceId)) {
        const tracked: Promise<void> = drainQueue(
          task.traceId,
          queues,
          activeCounts,
          activeLabels,
          draining,
        ).finally(() => {
          if (drains.get(task.traceId) === tracked) drains.delete(task.traceId);
        });
        drains.set(task.traceId, tracked);
      }
      return promise;
    },
    async drain(traceId) {
      await (drains.get(traceId) ?? Promise.resolve());
      await drainQueue(traceId, queues, activeCounts, activeLabels, draining);
    },
    queuedLabels(traceId) {
      const activeLabel = activeLabels.get(traceId);
      return [
        ...(activeLabel !== undefined ? [activeLabel] : []),
        ...(queues.get(traceId) ?? []).map((queued) => queued.label),
      ];
    },
  };
}

async function drainQueue(
  traceId: string,
  queues: Map<string, QueuedTask[]>,
  activeCounts: Map<string, number>,
  activeLabels: Map<string, string>,
  draining: Set<string>,
): Promise<void> {
  const queue = queues.get(traceId);
  if (!queue || draining.has(traceId)) return;
  draining.add(traceId);
  try {
    while (queue.length > 0) {
      const task = queue.shift()!;
      activeCounts.set(traceId, (activeCounts.get(traceId) ?? 0) + 1);
      activeLabels.set(traceId, task.label);
      try {
        await task.handler();
        task.resolve();
      } catch (error) {
        task.reject(error);
      } finally {
        const active = Math.max(0, (activeCounts.get(traceId) ?? 1) - 1);
        if (active === 0) {
          activeCounts.delete(traceId);
          activeLabels.delete(traceId);
        } else {
          activeCounts.set(traceId, active);
        }
      }
    }
    queues.delete(traceId);
  } finally {
    draining.delete(traceId);
  }
}

function sameOrder(expected: readonly string[], actual: readonly string[]): boolean {
  if (expected.length !== actual.length) return false;
  return expected.every((value, index) => value === actual[index]);
}
