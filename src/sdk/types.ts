/**
 * KaeloLab DingTalk SDK 类型定义
 */

import type { SecretInputRef } from "../types/index.ts";

// ============ SecretInput 类型 ============

export type { SecretInputRef } from "../types/index.ts";

export type SecretInput = string | SecretInputRef;

// ============ 钉钉消息类型 ============

export interface DingtalkMessageHeaders {
  messageId?: string;
  topic?: string;
  createTime?: string;
  [key: string]: unknown;
}

export interface DingtalkMessageData {
  msgtype?: string;
  msgId?: string;
  conversationId?: string;
  conversationType?: "1" | "2";
  senderId?: string;
  senderStaffId?: string;
  senderNick?: string;
  sessionWebhook?: string;
  robotCode?: string;
  text?: { content?: string };
  content?: any;
  [key: string]: unknown;
}

export interface DingtalkStreamMessage {
  headers: DingtalkMessageHeaders;
  data: string;
}

// ============ AI Card 类型 ============

export interface AICardInstance {
  cardInstanceId: string;
  accessToken: string;
  tokenExpireTime: number;
  inputingStarted: boolean;
}

export type AICardTarget =
  | { type: "user"; userId: string }
  | { type: "group"; openConversationId: string };

// ============ 策略类型 ============

export type DmPolicy = "open" | "pairing" | "allowlist";
export type GroupPolicy = "open" | "allowlist" | "disabled";
export type GroupSessionScope = "group" | "group_sender";

// ============ 会话类型 ============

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

// ============ 媒体类型 ============

export interface MediaInfo {
  type: "image" | "video" | "audio" | "file";
  path: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  duration?: number;
  width?: number;
  height?: number;
}

export interface UploadResult {
  success: boolean;
  mediaId?: string;
  error?: string;
}

