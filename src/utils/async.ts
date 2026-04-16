/**
 * KaeloLab DingTalk 异步工具
 */

/**
 * 带超时和取消的 Promise 竞赛
 */
export async function raceWithTimeoutAndAbort<T>(
  promise: Promise<T>,
  options: {
    timeoutMs?: number;
    abortSignal?: AbortSignal;
  },
): Promise<
  | { status: "ok"; value: T }
  | { status: "timeout" }
  | { status: "aborted" }
> {
  const { timeoutMs = 30000, abortSignal } = options;

  return new Promise((resolve) => {
    let settled = false;

    const settle = (result: any) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    // 超时定时器
    const timeoutId = setTimeout(() => {
      settle({ status: "timeout" as const });
    }, timeoutMs);

    // 取消监听
    const onAbort = () => {
      clearTimeout(timeoutId);
      settle({ status: "aborted" as const });
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        clearTimeout(timeoutId);
        settle({ status: "aborted" as const });
        return;
      }
      abortSignal.addEventListener("abort", onAbort, { once: true });
    }

    // 主 Promise
    promise
      .then((value) => {
        clearTimeout(timeoutId);
        if (abortSignal) {
          abortSignal.removeEventListener("abort", onAbort);
        }
        settle({ status: "ok" as const, value });
      })
      .catch(() => {
        clearTimeout(timeoutId);
        if (abortSignal) {
          abortSignal.removeEventListener("abort", onAbort);
        }
        // 如果已经 settled（timeout 或 aborted），忽略错误
        if (!settled) {
          settle({ status: "timeout" as const });
        }
      });
  });
}

/**
 * 延迟执行
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 带重试的异步操作
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    onRetry?: (attempt: number, error: Error) => void;
  } = {},
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelayMs = 1000,
    maxDelayMs = 30000,
    onRetry,
  } = options;

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;

      if (attempt < maxAttempts) {
        const delayMs = Math.min(baseDelayMs * Math.pow(2, attempt - 1), maxDelayMs);
        onRetry?.(attempt, err);
        await delay(delayMs);
      }
    }
  }

  throw lastError ?? new Error("Retry failed");
}

/**
 * 并发执行带限制
 */
export async function parallelLimit<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  limit: number = 5,
): Promise<R[]> {
  const results: R[] = [];
  const executing: Promise<void>[] = [];

  for (const item of items) {
    const promise = fn(item).then((result) => {
      results.push(result);
    });

    executing.push(promise);

    if (executing.length >= limit) {
      await Promise.race(executing);
      // 移除已完成的 promise
      for (let i = executing.length - 1; i >= 0; i--) {
        const p = executing[i];
        const status = await Promise.race([
          p.then(() => "done", () => "done"),
          Promise.resolve("pending"),
        ]);
        if (status === "done") {
          executing.splice(i, 1);
        }
      }
    }
  }

  await Promise.all(executing);
  return results;
}

