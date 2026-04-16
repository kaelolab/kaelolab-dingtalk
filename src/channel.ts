/**
 * KaeloLab DingTalk Channel 插件定义
 */

import type { ChannelPlugin, ClawdbotConfig } from "openclaw/plugin-sdk";
import { buildChannelConfigSchema } from "openclaw/plugin-sdk/core";
import {
  createDefaultChannelRuntimeState,
  DEFAULT_ACCOUNT_ID,
  resolveAllowlistProviderRuntimeGroupPolicy,
  resolveDefaultGroupPolicy,
} from "./sdk/helpers.ts";
import { KaeloDingtalkConfigBaseSchema } from "./config/schema.ts";
import { createLogger } from "./utils/logger.ts";
import {
  resolveKaeloDingtalkAccount,
  listKaeloDingtalkAccountIds,
  resolveDefaultKaeloDingtalkAccountId,
} from "./config/accounts.ts";
import {
  listKaeloDingtalkDirectoryPeers,
  listKaeloDingtalkDirectoryGroups,
  listKaeloDingtalkDirectoryPeersLive,
  listKaeloDingtalkDirectoryGroupsLive,
} from "./directory.ts";
import { resolveKaeloDingtalkGroupToolPolicy } from "./policy.ts";
import { probeKaeloDingtalk } from "./probe.ts";
import { normalizeKaeloDingtalkTarget, looksLikeKaeloDingtalkId } from "./targets.ts";
import { kaeloOnboardingAdapter } from "./onboarding.ts";
import { monitorKaeloDingtalkProvider } from "./core/provider.ts";
import { sendTextToKaeloDingTalk, sendMediaToKaeloDingTalk } from "./services/messaging/index.ts";
import type { ResolvedKaeloDingtalkAccount, KaeloDingtalkConfig } from "./types/index.ts";

// ============ 插件元信息 ============

const meta = {
  id: "kaelolab-dingtalk",
  label: "KaeloLab DingTalk",
  selectionLabel: "KaeloLab DingTalk (钉钉)",
  docsPath: "/channels/kaelolab-dingtalk",
  docsLabel: "kaelolab-dingtalk",
  blurb: "钉钉企业内部机器人，使用 Stream 模式，无需公网 IP，支持 AI Card 流式响应。",
  aliases: ["dd", "ding", "kaelo"] as string[],
  order: 70,
};

// ============ 插件定义 ============

export const kaeloPlugin: ChannelPlugin<ResolvedKaeloDingtalkAccount> = {
  id: "kaelolab-dingtalk",
  meta: {
    ...meta,
  },
  pairing: {
    idLabel: "kaeloDingtalkUserId",
    normalizeAllowEntry: (entry) => entry.replace(/^(kaelo|dingtalk|user|dd):/i, ""),
    notifyApproval: async ({ cfg, id }) => {
      const logger = createLogger(false, "KaeloDingTalk:Pairing");
      logger.info(`Pairing approved for user: ${id}`);
    },
  },
  capabilities: {
    chatTypes: ["direct", "group"],
    polls: false,
    threads: false,
    media: true,
    reactions: false,
    edit: false,
    reply: false,
  },
  agentPrompt: {
    messageToolHints: () => [
      "- KaeloLab DingTalk targeting: omit `target` to reply to the current conversation.",
      "- Explicit targets: `user:userId` or `group:conversationId`.",
      "- KaeloLab DingTalk supports interactive cards for rich messages.",
    ],
  },
  groups: {
    resolveToolPolicy: resolveKaeloDingtalkGroupToolPolicy,
  },
  mentions: {
    stripPatterns: () => ["@[^\\s]+"],
  },
  reload: { configPrefixes: ["channels.kaelolab-dingtalk"] },
  configSchema: buildChannelConfigSchema(KaeloDingtalkConfigBaseSchema),
  config: {
    listAccountIds: (cfg) => listKaeloDingtalkAccountIds(cfg),
    resolveAccount: (cfg, accountId) => resolveKaeloDingtalkAccount({ cfg, accountId }),
    defaultAccountId: (cfg) => resolveDefaultKaeloDingtalkAccountId(cfg),
    setAccountEnabled: ({ cfg, accountId, enabled }) => {
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      const isDefault = accountId === DEFAULT_ACCOUNT_ID;

      if (isDefault) {
        return {
          ...cfg,
          channels: {
            ...cfg.channels,
            "kaelolab-dingtalk": {
              ...cfg.channels?.["kaelolab-dingtalk"],
              enabled,
            },
          },
        };
      }

      const dingtalkCfg = cfg.channels?.["kaelolab-dingtalk"] as KaeloDingtalkConfig | undefined;
      return {
        ...cfg,
        channels: {
          ...cfg.channels,
          "kaelolab-dingtalk": {
            ...dingtalkCfg,
            accounts: {
              ...dingtalkCfg?.accounts,
              [accountId]: {
                ...dingtalkCfg?.accounts?.[accountId],
                enabled,
              },
            },
          },
        },
      };
    },
    deleteAccount: ({ cfg, accountId }) => {
      const isDefault = accountId === DEFAULT_ACCOUNT_ID;

      if (isDefault) {
        const next = { ...cfg } as ClawdbotConfig;
        const nextChannels = { ...cfg.channels };
        delete (nextChannels as Record<string, unknown>)["kaelolab-dingtalk"];
        if (Object.keys(nextChannels).length > 0) {
          next.channels = nextChannels;
        } else {
          delete next.channels;
        }
        return next;
      }

      const dingtalkCfg = cfg.channels?.["kaelolab-dingtalk"] as KaeloDingtalkConfig | undefined;
      const accounts = { ...dingtalkCfg?.accounts };
      delete accounts[accountId];

      return {
        ...cfg,
        channels: {
          ...cfg.channels,
          "kaelolab-dingtalk": {
            ...dingtalkCfg,
            accounts,
          },
        },
      };
    },
  },
  monitor: monitorKaeloDingtalkProvider,
  onboarding: kaeloOnboardingAdapter,
  directory: {
    listPeers: listKaeloDingtalkDirectoryPeers,
    listGroups: listKaeloDingtalkDirectoryGroups,
    listPeersLive: listKaeloDingtalkDirectoryPeersLive,
    listGroupsLive: listKaeloDingtalkDirectoryGroupsLive,
  },
  probe: probeKaeloDingtalk,
  targets: {
    normalize: normalizeKaeloDingtalkTarget,
    looksLikeId: looksLikeKaeloDingtalkId,
  },
  message: {
    sendText: async ({ cfg, accountId, target, content }) => {
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      // 简化实现
      return { ok: true };
    },
    sendMedia: async ({ cfg, accountId, target, media }) => {
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      // 简化实现
      return { ok: true };
    },
  },
};

// 兼容旧名称
export const dingtalkPlugin = kaeloPlugin;

