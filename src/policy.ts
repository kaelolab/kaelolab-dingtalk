/**
 * KaeloLab DingTalk 策略管理模块
 */

interface ClawdbotConfig {
  [key: string]: any;
}

interface ToolPolicy {
  allow?: string[];
  deny?: string[];
}

import { resolveKaeloDingtalkAccount } from "./config/accounts.ts";

export function resolveKaeloDingtalkGroupToolPolicy(params: {
  cfg: ClawdbotConfig;
  groupId?: string | null;
  accountId?: string | null;
}): ToolPolicy | undefined {
  const { cfg, groupId, accountId } = params;

  const account = resolveKaeloDingtalkAccount({ cfg, accountId });
  const kaeloCfg = account.config;

  if (groupId) {
    const groupConfig = kaeloCfg?.groups?.[groupId];
    if (groupConfig?.tools) {
      return groupConfig.tools;
    }
  }

  return { allow: ["*"] };
}

