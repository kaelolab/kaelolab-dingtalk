/**
 * KaeloLab DingTalk 类型定义
 */

import type {
  DingtalkConfigSchema,
  DingtalkGroupSchema,
  DingtalkAccountConfigSchema,
  z,
} from "../config/schema.ts";

export type KaeloDingtalkConfig = z.infer<typeof DingtalkConfigSchema>;
export type KaeloDingtalkGroupConfig = z.infer<typeof DingtalkGroupSchema>;
export type KaeloDingtalkAccountConfig = z.infer<typeof DingtalkAccountConfigSchema>;

export type KaeloDingtalkConnectionMode = "stream";

export type KaeloDingtalkDefaultAccountSelectionSource =
  | "explicit-default"
  | "mapped-default"
  | "fallback";

export type KaeloDingtalkAccountSelectionSource = 
  | "explicit" 
  | KaeloDingtalkDefaultAccountSelectionSource;

export type ResolvedKaeloDingtalkAccount = {
  accountId: string;
  selectionSource: KaeloDingtalkAccountSelectionSource;
  enabled: boolean;
  configured: boolean;
  name?: string;
  clientId?: string;
  clientSecret?: string;
  /** Merged config (top-level defaults + account-specific overrides) */
  config: KaeloDingtalkConfig;
};

export type KaeloDingtalkMessageContext = {
  conversationId: string;
  messageId: string;
  senderId: string;
  senderName?: string;
  conversationType: "1" | "2"; // 1=单聊, 2=群聊
  content: string;
  contentType: string;
  groupSubject?: string;
};

export type KaeloDingtalkSendResult = {
  messageId: string;
  conversationId: string;
};

export type KaeloDingtalkProbeResult = {
  ok: boolean;
  error?: string;
  data?: any;
  clientId?: string;
  botName?: string;
};

export type SecretInputRef = {
  source: "env" | "file" | "exec";
  provider: string;
  id: string;
};

export type SecretInput = string | SecretInputRef;

