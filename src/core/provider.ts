/**
 * KaeloLab DingTalk 消息流 Provider 入口
 */

import type { ClawdbotConfig, RuntimeEnv } from "openclaw/plugin-sdk";
import * as monitorState from "./state";
import { createLogger } from "../utils/logger";

const {
  clearDingtalkWebhookRateLimitStateForTest,
  getDingtalkWebhookRateLimitStateSizeForTest,
  isWebhookRateLimitedForTest,
  stopDingtalkMonitorState,
} = monitorState;

export type MonitorKaeloDingtalkOpts = {
  config?: ClawdbotConfig;
  runtime?: RuntimeEnv;
  abortSignal?: AbortSignal;
  accountId?: string;
  onStatusChange?: (patch: Record<string, unknown>) => void;
};

export {
  clearDingtalkWebhookRateLimitStateForTest,
  getDingtalkWebhookRateLimitStateSizeForTest,
  isWebhookRateLimitedForTest,
} from "./state";

export type { KaeloDingtalkReactionCreatedEvent } from "./connection";

export async function monitorKaeloDingtalkProvider(opts: MonitorKaeloDingtalkOpts = {}): Promise<void> {
  const cfg = opts.config;
  if (!cfg) {
    throw new Error("Config is required for KaeloLab DingTalk monitor");
  }

  const log = createLogger(cfg.channels?.["kaelolab-dingtalk"]?.debug ?? false);

  // 并行导入所有模块
  const [accountsModule, monitorAccountModule, monitorSingleModule] = await Promise.all([
    import("../config/accounts"),
    import("./message-handler"),
    import("./connection"),
  ]);

  const { resolveKaeloDingtalkAccount, listEnabledKaeloDingtalkAccounts } = accountsModule;
  const { handleKaeloDingTalkMessage } = monitorAccountModule;
  const { monitorSingleAccount, resolveReactionSyntheticEvent } = monitorSingleModule;

  if (opts.accountId) {
    const account = resolveKaeloDingtalkAccount({ cfg, accountId: opts.accountId });
    if (!account.enabled || !account.configured) {
      throw new Error(`KaeloLab DingTalk account "${opts.accountId}" not configured or disabled`);
    }
    return monitorSingleAccount({
      cfg,
      account,
      runtime: opts.runtime,
      abortSignal: opts.abortSignal,
      messageHandler: handleKaeloDingTalkMessage,
      onStatusChange: opts.onStatusChange,
    });
  }

  const accounts = listEnabledKaeloDingtalkAccounts(cfg);
  if (accounts.length === 0) {
    throw new Error("No enabled KaeloLab DingTalk accounts configured");
  }

  log?.info?.(
    `kaelolab-dingtalk: starting ${accounts.length} account(s): ${accounts.map((a) => a.accountId).join(", ")}`
  );

  const monitorPromises: Promise<void>[] = [];
  for (const account of accounts) {
    if (opts.abortSignal?.aborted) {
      log?.info?.("kaelolab-dingtalk: abort signal received during startup; stopping startup");
      break;
    }

    monitorPromises.push(
      monitorSingleAccount({
        cfg,
        account,
        runtime: opts.runtime,
        abortSignal: opts.abortSignal,
        messageHandler: handleKaeloDingTalkMessage,
        onStatusChange: opts.onStatusChange,
      })
    );
  }

  await Promise.all(monitorPromises);
}

export function stopKaeloDingtalkMonitor(accountId?: string): void {
  stopDingtalkMonitorState(accountId);
}

// 兼容旧名称
export const monitorDingtalkProvider = monitorKaeloDingtalkProvider;
export const stopDingtalkMonitor = stopKaeloDingtalkMonitor;

