/**
 * KaeloLab DingTalk 目录查询模块
 */

import type { ClawdbotConfig } from "openclaw/plugin-sdk";
import { resolveKaeloDingtalkAccount } from "./config/accounts.ts";
import { normalizeKaeloDingtalkTarget } from "./targets.ts";

export type KaeloDingtalkDirectoryPeer = {
  kind: "user";
  id: string;
  name?: string;
};

export type KaeloDingtalkDirectoryGroup = {
  kind: "group";
  id: string;
  name?: string;
};

export async function listKaeloDingtalkDirectoryPeers(params: {
  cfg: ClawdbotConfig;
  query?: string;
  limit?: number;
  accountId?: string;
}): Promise<KaeloDingtalkDirectoryPeer[]> {
  const account = resolveKaeloDingtalkAccount({ cfg: params.cfg, accountId: params.accountId });
  const kaeloCfg = account.config;
  const q = params.query?.trim().toLowerCase() || "";
  const ids = new Set<string>();

  for (const entry of kaeloCfg?.allowFrom ?? []) {
    const trimmed = String(entry).trim();
    if (trimmed && trimmed !== "*") {
      ids.add(trimmed);
    }
  }

  return Array.from(ids)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw) => normalizeKaeloDingtalkTarget(raw) ?? raw)
    .filter((id) => (q ? id.toLowerCase().includes(q) : true))
    .slice(0, params.limit && params.limit > 0 ? params.limit : undefined)
    .map((id) => ({ kind: "user" as const, id }));
}

export async function listKaeloDingtalkDirectoryGroups(params: {
  cfg: ClawdbotConfig;
  query?: string;
  limit?: number;
  accountId?: string;
}): Promise<KaeloDingtalkDirectoryGroup[]> {
  const account = resolveKaeloDingtalkAccount({ cfg: params.cfg, accountId: params.accountId });
  const kaeloCfg = account.config;
  const q = params.query?.trim().toLowerCase() || "";
  const ids = new Set<string>();

  for (const groupId of Object.keys(kaeloCfg?.groups ?? {})) {
    const trimmed = groupId.trim();
    if (trimmed && trimmed !== "*") {
      ids.add(trimmed);
    }
  }

  for (const entry of kaeloCfg?.groupAllowFrom ?? []) {
    const trimmed = String(entry).trim();
    if (trimmed && trimmed !== "*") {
      ids.add(trimmed);
    }
  }

  return Array.from(ids)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .filter((id) => (q ? id.toLowerCase().includes(q) : true))
    .slice(0, params.limit && params.limit > 0 ? params.limit : undefined)
    .map((id) => ({ kind: "group" as const, id }));
}

export async function listKaeloDingtalkDirectoryPeersLive(params: {
  cfg: ClawdbotConfig;
  query?: string;
  limit?: number;
  accountId?: string;
}): Promise<KaeloDingtalkDirectoryPeer[]> {
  return listKaeloDingtalkDirectoryPeers(params);
}

export async function listKaeloDingtalkDirectoryGroupsLive(params: {
  cfg: ClawdbotConfig;
  query?: string;
  limit?: number;
  accountId?: string;
}): Promise<KaeloDingtalkDirectoryGroup[]> {
  return listKaeloDingtalkDirectoryGroups(params);
}

