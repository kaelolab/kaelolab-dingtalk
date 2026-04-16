/**
 * KaeloLab DingTalk 配置 Schema 定义
 */

import { normalizeAccountId } from "../sdk/helpers.ts";
import { z } from "zod";

export { z };

import { buildSecretInputSchema, hasConfiguredSecretInput } from "../secret-input.ts";

// ============ 策略 Schema ============

const DmPolicySchema = z.enum(["open", "pairing", "allowlist"]);
const GroupPolicySchema = z.enum(["open", "allowlist", "disabled"]);

const ToolPolicySchema = z
  .object({
    allow: z.array(z.string()).optional(),
    deny: z.array(z.string()).optional(),
  })
  .strict()
  .optional();

/**
 * 群聊会话范围
 * - "group" (default): 一个群聊一个会话
 * - "group_sender": 一个群聊中每个用户独立会话
 */
const GroupSessionScopeSchema = z
  .enum(["group", "group_sender"])
  .optional();

/**
 * 工具配置
 */
const KaeloDingtalkToolsConfigSchema = z
  .object({
    docs: z.boolean().optional(),
    media: z.boolean().optional(),
  })
  .strict()
  .optional();

// ============ 群组配置 Schema ============

export const KaeloDingtalkGroupSchema = z
  .object({
    requireMention: z.boolean().optional(),
    tools: ToolPolicySchema,
    enabled: z.boolean().optional(),
    allowFrom: z.array(z.union([z.string(), z.number()])).optional(),
    systemPrompt: z.string().optional(),
    groupSessionScope: GroupSessionScopeSchema,
  })
  .strict();

// ============ 共享配置 Shape ============

const KaeloDingtalkSharedConfigShape = {
  dmPolicy: DmPolicySchema.optional(),
  allowFrom: z.array(z.union([z.string(), z.number()])).optional(),
  groupPolicy: GroupPolicySchema.optional(),
  groupAllowFrom: z.array(z.union([z.string(), z.number()])).optional(),
  requireMention: z.boolean().optional(),
  groups: z.record(z.string(), KaeloDingtalkGroupSchema.optional()).optional(),
  historyLimit: z.number().int().min(0).optional(),
  textChunkLimit: z.number().int().positive().optional(),
  mediaMaxMb: z.number().positive().optional(),
  tools: KaeloDingtalkToolsConfigSchema,
  typingIndicator: z.boolean().optional(),
  resolveSenderNames: z.boolean().optional(),
  separateSessionByConversation: z.boolean().optional(),
  sharedMemoryAcrossConversations: z.boolean().optional(),
  groupSessionScope: GroupSessionScopeSchema,
  asyncMode: z.boolean().optional(),
  ackText: z.string().optional(),
  endpoint: z.string().optional(),
  debug: z.boolean().optional(),
  enableMediaUpload: z.boolean().optional(),
  systemPrompt: z.string().optional(),
};

// ============ 账号配置 Schema ============

/**
 * 单账号配置
 */
export const KaeloDingtalkAccountConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    name: z.string().optional(),
    clientId: z.union([z.string(), z.number()]).optional(),
    clientSecret: buildSecretInputSchema().optional(),
    ...KaeloDingtalkSharedConfigShape,
  })
  .strict();

// ============ 主配置 Schema ============

/**
 * 基础配置 Schema（用于 JSON Schema 生成）
 */
export const KaeloDingtalkConfigBaseSchema = z
  .object({
    enabled: z.boolean().optional(),
    defaultAccount: z.string().optional(),
    clientId: z.union([z.string(), z.number()]).optional(),
    clientSecret: buildSecretInputSchema().optional(),
    ...KaeloDingtalkSharedConfigShape,
    dmPolicy: DmPolicySchema.optional().default("open"),
    groupPolicy: GroupPolicySchema.optional().default("open"),
    requireMention: z.boolean().optional().default(true),
    separateSessionByConversation: z.boolean().optional().default(true),
    sharedMemoryAcrossConversations: z.boolean().optional().default(false),
    groupSessionScope: GroupSessionScopeSchema.optional().default("group"),
    accounts: z.record(z.string(), KaeloDingtalkAccountConfigSchema.optional()).optional(),
  })
  .strict();

/**
 * 完整配置 Schema（带验证）
 */
export const KaeloDingtalkConfigSchema = KaeloDingtalkConfigBaseSchema.superRefine((value, ctx) => {
  // 验证 defaultAccount
  const defaultAccount = value.defaultAccount?.trim();
  if (defaultAccount && value.accounts && Object.keys(value.accounts).length > 0) {
    const normalizedDefaultAccount = normalizeAccountId(defaultAccount);
    if (!Object.prototype.hasOwnProperty.call(value.accounts, normalizedDefaultAccount)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["defaultAccount"],
        message: `channels.kaelolab-dingtalk.defaultAccount="${defaultAccount}" does not match a configured account key`,
      });
    }
  }

  // 验证 dmPolicy 和 allowFrom 一致性
  if (value.dmPolicy === "allowlist") {
    const allowFrom = value.allowFrom ?? [];
    if (allowFrom.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allowFrom"],
        message: 'channels.kaelolab-dingtalk.dmPolicy="allowlist" requires channels.kaelolab-dingtalk.allowFrom to contain at least one entry',
      });
    }
  }

  // 验证 groupPolicy 和 groupAllowFrom 一致性
  if (value.groupPolicy === "allowlist") {
    const groupAllowFrom = value.groupAllowFrom ?? [];
    if (groupAllowFrom.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["groupAllowFrom"],
        message: 'channels.kaelolab-dingtalk.groupPolicy="allowlist" requires channels.kaelolab-dingtalk.groupAllowFrom to contain at least one entry',
      });
    }
  }
});

// 类型导出（兼容旧名称）
export const DingtalkConfigSchema = KaeloDingtalkConfigSchema;
export const DingtalkGroupSchema = KaeloDingtalkGroupSchema;
export const DingtalkAccountConfigSchema = KaeloDingtalkAccountConfigSchema;
export const DingtalkConfigBaseSchema = KaeloDingtalkConfigBaseSchema;

