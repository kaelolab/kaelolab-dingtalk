/**
 * KaeloLab DingTalk 消息业务处理器
 * 
 * 职责：
 * - 处理钉钉消息的业务逻辑
 * - 支持多种消息类型
 * - 媒体文件下载和上传
 * - 会话上下文构建和管理
 * - Policy 检查
 */

import type { ClawdbotConfig, RuntimeEnv } from "openclaw/plugin-sdk";
import type { ResolvedKaeloDingtalkAccount, KaeloDingtalkConfig } from "../types/index.ts";
import { resolveKaeloDingtalkAccount } from "../config/accounts.ts";
import { buildSessionContext } from "../utils/session.ts";
import { resolveAgentWorkspaceDir } from "../utils/agent.ts";
import { getAccessToken, getOapiAccessToken, DINGTALK_API, DINGTALK_OAPI } from "../utils/token.ts";
import { kaeloDingtalkHttp } from "../utils/http-client.ts";
import { createLoggerFromConfig } from "../utils/logger.ts";
import { NEW_SESSION_COMMANDS, QUEUE_BUSY_ACK_PHRASES } from "../utils/constants.ts";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

// ============ 会话级别消息队列 ============

const sessionQueues = new Map<string, Promise<void>>();
const sessionLastActivity = new Map<string, number>();
const SESSION_QUEUE_TTL = 5 * 60 * 1000;

function cleanupExpiredSessionQueues(): void {
  const now = Date.now();
  for (const [queueKey, lastActivity] of sessionLastActivity.entries()) {
    if (now - lastActivity > SESSION_QUEUE_TTL) {
      sessionQueues.delete(queueKey);
      sessionLastActivity.delete(queueKey);
    }
  }
}

setInterval(cleanupExpiredSessionQueues, 60_000);

// ============ 类型定义 ============

interface ExtractedMessage {
  text: string;
  messageType: string;
  imageUrls: string[];
  downloadCodes: string[];
  fileNames: string[];
  atDingtalkIds: string[];
  atMobiles: string[];
}

// ============ 消息内容提取 ============

function resolveContent(data: any): any | null {
  const raw = data?.content;
  if (raw == null) return null;
  if (typeof raw === "object") return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // 忽略
    }
  }
  return null;
}

function extractQuotedMsgText(container: any, maxDepth: number): string | null {
  if (maxDepth <= 0 || !container) return null;
  if (!container.isReplyMsg) return null;

  const repliedMsg = container.repliedMsg;
  if (!repliedMsg) return null;

  const msgType = repliedMsg.msgType || "text";

  let contentObj: any = null;
  const rawContent = repliedMsg.content;
  if (rawContent && typeof rawContent === "object") {
    contentObj = rawContent;
  } else if (typeof rawContent === "string") {
    try {
      const parsed = JSON.parse(rawContent);
      if (parsed && typeof parsed === "object") contentObj = parsed;
    } catch {
      // 忽略
    }
  }

  let bodyText = "";
  switch (msgType) {
    case "text": {
      bodyText = contentObj?.text?.trim() || repliedMsg.text?.trim() || "";
      if (contentObj?.isReplyMsg) {
        const nested = extractQuotedMsgText(contentObj, maxDepth - 1);
        if (nested) bodyText = bodyText ? `${bodyText}\n${nested}` : nested;
      }
      break;
    }
    default:
      bodyText = contentObj?.text?.trim() || "";
  }

  return bodyText || null;
}

function extractMessageContent(data: any): ExtractedMessage {
  const result: ExtractedMessage = {
    text: "",
    messageType: data.msgtype || "text",
    imageUrls: [],
    downloadCodes: [],
    fileNames: [],
    atDingtalkIds: [],
    atMobiles: [],
  };

  // 提取文本内容
  if (data.text?.content) {
    result.text = data.text.content;
  } else if (data.content) {
    const content = resolveContent(data);
    if (content?.text) {
      result.text = content.text;
    }
  }

  // 提取图片
  if (data.msgtype === "picture" && data.content?.downloadCode) {
    result.downloadCodes.push(data.content.downloadCode);
  }

  // 提取 @ 信息
  if (data.atUsers && Array.isArray(data.atUsers)) {
    for (const user of data.atUsers) {
      if (user.dingtalkId) {
        result.atDingtalkIds.push(user.dingtalkId);
      }
      if (user.mobile) {
        result.atMobiles.push(user.mobile);
      }
    }
  }

  return result;
}

// ============ Policy 检查 ============

function checkDmPolicy(
  config: KaeloDingtalkConfig,
  senderId: string,
  log?: any
): { allowed: boolean; reason?: string } {
  const dmPolicy = config.dmPolicy ?? "open";
  const allowFrom = config.allowFrom ?? [];

  switch (dmPolicy) {
    case "open":
      return { allowed: true };

    case "pairing":
      // 配对模式需要额外检查
      return { allowed: true };

    case "allowlist":
      if (allowFrom.length === 0 || allowFrom.includes("*")) {
        return { allowed: true };
      }
      if (allowFrom.includes(senderId)) {
        return { allowed: true };
      }
      log?.warn?.(`[KaeloDingTalk] DM 不在白名单中：${senderId}`);
      return { allowed: false, reason: "Sender not in allowlist" };

    default:
      return { allowed: true };
  }
}

function checkGroupPolicy(
  config: KaeloDingtalkConfig,
  conversationId: string,
  senderId: string,
  isMentioned: boolean,
  log?: any
): { allowed: boolean; reason?: string } {
  const groupPolicy = config.groupPolicy ?? "open";
  const groupAllowFrom = config.groupAllowFrom ?? [];
  const requireMention = config.requireMention ?? true;

  switch (groupPolicy) {
    case "open":
      if (requireMention && !isMentioned) {
        return { allowed: false, reason: "Message not mentioning bot" };
      }
      return { allowed: true };

    case "allowlist":
      if (groupAllowFrom.length === 0 || groupAllowFrom.includes("*")) {
        if (requireMention && !isMentioned) {
          return { allowed: false, reason: "Message not mentioning bot" };
        }
        return { allowed: true };
      }
      if (groupAllowFrom.includes(conversationId)) {
        if (requireMention && !isMentioned) {
          return { allowed: false, reason: "Message not mentioning bot" };
        }
        return { allowed: true };
      }
      log?.warn?.(`[KaeloDingTalk] 群不在白名单中：${conversationId}`);
      return { allowed: false, reason: "Group not in allowlist" };

    case "disabled":
      log?.info?.(`[KaeloDingTalk] 群聊功能已禁用`);
      return { allowed: false, reason: "Group chat disabled" };

    default:
      return { allowed: true };
  }
}

// ============ 消息处理入口 ============

export async function handleKaeloDingTalkMessage(params: {
  accountId: string;
  config: any;
  data: any;
  sessionWebhook: string;
  runtime?: RuntimeEnv;
  log?: any;
  cfg: ClawdbotConfig;
}): Promise<void> {
  const { accountId, config, data, sessionWebhook, runtime, log, cfg } = params;

  const logger = createLoggerFromConfig(config, `KaeloDingTalk:${accountId}`);

  // 提取消息内容
  const extracted = extractMessageContent(data);
  const conversationType = data.conversationType;
  const conversationId = data.conversationId;
  const senderId = data.senderStaffId || data.senderId;
  const senderNick = data.senderNick || "Unknown";

  // 检查是否是新会话命令
  const trimmedText = extracted.text.trim();
  const isNewSession = NEW_SESSION_COMMANDS.some(
    (cmd) => trimmedText.toLowerCase() === cmd.toLowerCase()
  );

  if (isNewSession) {
    logger.info(`检测到新会话命令：${trimmedText}`);
    // 处理新会话逻辑
    return;
  }

  // Policy 检查
  let policyResult: { allowed: boolean; reason?: string };

  if (conversationType === "1") {
    // 单聊
    policyResult = checkDmPolicy(config, senderId, logger);
  } else if (conversationType === "2") {
    // 群聊
    const atDingtalkIds = extracted.atDingtalkIds;
    const robotCode = data.robotCode || config.clientId;
    const isMentioned = atDingtalkIds.includes(robotCode);
    policyResult = checkGroupPolicy(config, conversationId, senderId, isMentioned, logger);
  } else {
    policyResult = { allowed: true };
  }

  if (!policyResult.allowed) {
    logger.info(`消息被 Policy 拦截：${policyResult.reason}`);
    return;
  }

  // 构建会话上下文
  const sessionContext = buildSessionContext({
    cfg,
    conversationId,
    conversationType,
    senderId,
    accountId,
    runtime,
  });

  logger.info(`会话 ID: ${sessionContext.sessionId}`);

  // 构建消息载荷
  const messagePayload = {
    role: "user",
    content: extracted.text,
    senderId,
    senderNick,
    conversationType,
    conversationId,
    messageType: extracted.messageType,
    imageUrls: extracted.imageUrls,
  };

  // 调用 AI 处理
  try {
    const token = await getAccessToken(config);

    // 使用 OpenClaw SDK 的 dispatchReplyFromConfig
    const core = await import("openclaw/plugin-sdk/channel-runtime");

    // 构建回复分发器
    const { createKaeloDingtalkReplyDispatcher } = await import("../reply-dispatcher.ts");
    const { dispatcher, replyOptions } = createKaeloDingtalkReplyDispatcher({
      cfg,
      agentId: undefined, // 由 SDK 解析
      runtime: runtime || {},
      conversationId,
      senderId,
      isDirect: conversationType === "1",
      accountId,
      sessionWebhook,
      asyncMode: config.asyncMode ?? false,
    });

    // 分发消息
    await dispatcher.dispatchMessage({
      content: extracted.text,
      metadata: {
        senderId,
        senderNick,
        conversationType,
        conversationId,
        messageType: extracted.messageType,
      },
    });
  } catch (err: any) {
    logger.error(`处理消息失败：${err.message}`);
    logger.error(`堆栈：${err.stack}`);
    throw err;
  }
}

// 兼容旧名称
export const handleDingTalkMessage = handleKaeloDingTalkMessage;

