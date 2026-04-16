/**
 * KaeloLab DingTalk 目标解析模块
 */

import type { KaeloDingtalkMessageContext } from "./types/index.ts";

function stripProviderPrefix(raw: string): string {
  return raw.replace(/^(kaelo|dingtalk|dd|ding):/i, "").trim();
}

export function normalizeKaeloDingtalkTarget(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const withoutProvider = stripProviderPrefix(trimmed);
  const lowered = withoutProvider.toLowerCase();
  if (lowered.startsWith("user:")) {
    return withoutProvider.slice("user:".length).trim() || null;
  }
  if (lowered.startsWith("group:")) {
    return withoutProvider.slice("group:".length).trim() || null;
  }

  return withoutProvider;
}

export function formatKaeloDingtalkTarget(id: string, type?: "user" | "group"): string {
  const trimmed = id.trim();
  if (type === "group") {
    return `group:${trimmed}`;
  }
  if (type === "user") {
    return `user:${trimmed}`;
  }
  return trimmed;
}

export function looksLikeKaeloDingtalkId(raw: string): boolean {
  const trimmed = stripProviderPrefix(raw.trim());
  if (!trimmed) {
    return false;
  }
  if (/^(user|group):/i.test(trimmed)) {
    return true;
  }
  return true;
}

