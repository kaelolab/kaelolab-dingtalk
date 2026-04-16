/**
 * KaeloLab DingTalk 连接探测模块
 */

import { raceWithTimeoutAndAbort } from "./utils/async.ts";
import type { KaeloDingtalkProbeResult } from "./types/index.ts";

/** LRU Cache for probe results */
class LRUCache<K, V> {
  private cache = new Map<K, V>();
  private maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = maxSize;
  }

  get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    this.cache.set(key, value);
    if (this.cache.size > this.maxSize) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) {
        this.cache.delete(oldest);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }
}

const probeCache = new LRUCache<string, { result: KaeloDingtalkProbeResult; expiresAt: number }>(64);
const PROBE_SUCCESS_TTL_MS = 10 * 60 * 1000;
const PROBE_ERROR_TTL_MS = 60 * 1000;
export const KAELO_DINGTALK_PROBE_REQUEST_TIMEOUT_MS = 10_000;

export type ProbeKaeloDingtalkOptions = {
  timeoutMs?: number;
  abortSignal?: AbortSignal;
};

type KaeloDingtalkBotInfoResponse = {
  errcode?: number;
  errmsg?: string;
  nick?: string;
  unionid?: string;
};

function setCachedProbeResult(
  cacheKey: string,
  result: KaeloDingtalkProbeResult,
  ttlMs: number,
): KaeloDingtalkProbeResult {
  probeCache.set(cacheKey, { result, expiresAt: Date.now() + ttlMs });
  return result;
}

export async function probeKaeloDingtalk(
  creds?: { clientId: string; clientSecret: string; accountId?: string },
  options: ProbeKaeloDingtalkOptions = {},
): Promise<KaeloDingtalkProbeResult> {
  if (!creds?.clientId || !creds?.clientSecret) {
    return {
      ok: false,
      error: "missing credentials (clientId, clientSecret)",
    };
  }
  if (options.abortSignal?.aborted) {
    return {
      ok: false,
      clientId: creds.clientId,
      error: "probe aborted",
    };
  }

  const timeoutMs = options.timeoutMs ?? KAELO_DINGTALK_PROBE_REQUEST_TIMEOUT_MS;
  const cacheKey = creds.accountId ?? `${creds.clientId}:${creds.clientSecret.slice(0, 8)}`;
  const cached = probeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  try {
    const tokenResponse = await raceWithTimeoutAndAbort(
      fetch("https://api.dingtalk.com/v1.0/oauth2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appKey: creds.clientId,
          appSecret: creds.clientSecret,
        }),
      }),
      { timeoutMs, abortSignal: options.abortSignal },
    );

    if (tokenResponse.status === "aborted") {
      return { ok: false, clientId: creds.clientId, error: "probe aborted" };
    }
    if (tokenResponse.status === "timeout") {
      return setCachedProbeResult(
        cacheKey,
        { ok: false, clientId: creds.clientId, error: `probe timed out after ${timeoutMs}ms` },
        PROBE_ERROR_TTL_MS,
      );
    }

    const tokenData = (await tokenResponse.value.json()) as { accessToken?: string };
    if (!tokenData.accessToken) {
      return setCachedProbeResult(
        cacheKey,
        { ok: false, clientId: creds.clientId, error: "failed to get access token" },
        PROBE_ERROR_TTL_MS,
      );
    }

    const botResponse = await raceWithTimeoutAndAbort(
      fetch(`https://api.dingtalk.com/v1.0/contact/users/me`, {
        method: "GET",
        headers: {
          "x-acs-dingtalk-access-token": tokenData.accessToken,
          "Content-Type": "application/json",
        },
      }),
      { timeoutMs, abortSignal: options.abortSignal },
    );

    if (botResponse.status === "aborted") {
      return { ok: false, clientId: creds.clientId, error: "probe aborted" };
    }
    if (botResponse.status === "timeout") {
      return setCachedProbeResult(
        cacheKey,
        { ok: false, clientId: creds.clientId, error: `probe timed out after ${timeoutMs}ms` },
        PROBE_ERROR_TTL_MS,
      );
    }

    const botData = (await botResponse.value.json()) as KaeloDingtalkBotInfoResponse;
    if (botData.errcode && botData.errcode !== 0) {
      return setCachedProbeResult(
        cacheKey,
        { ok: false, clientId: creds.clientId, error: `API error: ${botData.errmsg || `code ${botData.errcode}`}` },
        PROBE_ERROR_TTL_MS,
      );
    }

    return setCachedProbeResult(
      cacheKey,
      { ok: true, clientId: creds.clientId, botName: botData.nick },
      PROBE_SUCCESS_TTL_MS,
    );
  } catch (err) {
    return setCachedProbeResult(
      cacheKey,
      { ok: false, clientId: creds.clientId, error: err instanceof Error ? err.message : String(err) },
      PROBE_ERROR_TTL_MS,
    );
  }
}

export function clearProbeCache(): void {
  probeCache.clear();
}

