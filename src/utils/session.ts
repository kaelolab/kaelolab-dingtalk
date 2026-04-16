/**
 * KaeloLab DingTalk 会话管理工具
 */

import type { ClawdbotConfig, RuntimeEnv } from "openclaw/plugin-sdk";
import type { KaeloDingtalkConfig, ResolvedKaeloDingtalkAccount } from "../types/index.ts";
import { resolveKaeloDingtalkAccount } from "../config/accounts.ts";

// ============ 常量 ============

/** 新会话触发命令 */
export const NEW_SESSION_COMMANDS = ["/new", "/reset", "/clear", "新会话", "重新开始", "清空对话"];

// ============ 会话上下文 ============

export interface SessionContext {
  sessionId: string;
  agentId?: string;
  accountId?: string;
  conversationType: "1" | "2";
  conversationId: string;
  senderId: string;
  history: Array<{ role: string; content: string }>;
  createdAt: number;
  lastActivityAt: number;
}

/**
 * 规范化斜杠命令
 */
export function normalizeSlashCommand(text: string): string {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  if (NEW_SESSION_COMMANDS.some((cmd) => lower === cmd.toLowerCase())) {
    return "/new";
  }
  return text;
}

/**
 * 检查是否是新会话命令
 */
export function isNewSessionCommand(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return NEW_SESSION_COMMANDS.some((cmd) => trimmed === cmd.toLowerCase());
}

/**
 * 构建会话 ID
 */
export function buildSessionId(params: {
  conversationId: string;
  conversationType: "1" | "2";
  senderId?: string;
  groupSessionScope?: "group" | "group_sender";
}): string {
  const { conversationId, conversationType, senderId, groupSessionScope = "group" } = params;

  // 单聊：使用 conversationId
  if (conversationType === "1") {
    return `dm:${conversationId}`;
  }

  // 群聊：根据 scope 决定
  if (groupSessionScope === "group_sender" && senderId) {
    return `group:${conversationId}:${senderId}`;
  }
  
  return `group:${conversationId}`;
}

/**
 * 构建会话上下文
 */
export function buildSessionContext(params: {
  cfg: ClawdbotConfig;
  conversationId: string;
  conversationType: "1" | "2";
  senderId: string;
  accountId?: string;
  runtime?: RuntimeEnv;
}): SessionContext {
  const { cfg, conversationId, conversationType, senderId, accountId, runtime } = params;
  
  const account = resolveKaeloDingtalkAccount({ cfg, accountId });
  const groupSessionScope = account.config.groupSessionScope ?? "group";
  const separateSession = account.config.separateSessionByConversation ?? true;

  // 构建会话 ID
  let sessionId: string;
  if (!separateSession) {
    // 不区分会话，使用发送者 ID
    sessionId = `user:${senderId}`;
  } else {
    sessionId = buildSessionId({
      conversationId,
      conversationType,
      senderId,
      groupSessionScope,
    });
  }

  return {
    sessionId,
    accountId: account.accountId,
    conversationType,
    conversationId,
    senderId,
    history: [],
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
  };
}

/**
 * 检查会话是否过期
 */
export function isSessionExpired(
  lastActivityAt: number,
  timeoutMs: number = 30 * 60 * 1000 // 默认 30 分钟
): boolean {
  return Date.now() - lastActivityAt > timeoutMs;
}

