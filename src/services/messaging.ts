/**
 * KaeloLab DingTalk 消息服务主模块
 */

import type { KaeloDingtalkConfig } from "../types/index.ts";
import { getAccessToken } from "../utils/token.ts";
import { dingtalkHttp } from "../utils/http-client.ts";
import { createAICardForTarget, streamAICard, finishAICard, type AICardInstance, type AICardTarget } from "./messaging/card.ts";
import { sendTextMessage, sendProactiveMessage } from "./messaging/send.ts";

// ============ 类型定义 ============

interface SendMessageOptions {
  useMarkdown?: boolean;
  useAICard?: boolean;
  title?: string;
  log?: any;
  msgType?: string;
}

interface SendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

// ============ 消息发送 ============

/**
 * 发送消息
 */
export async function sendMessage(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  content: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { useMarkdown = true, log } = options;

  try {
    return await sendTextMessage(config, sessionWebhook, content, { useMarkdown, log });
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] sendMessage 失败：${err.message}`);
    return { ok: false, error: err.message };
  }
}

/**
 * 主动发送消息
 */
export async function sendProactive(
  config: KaeloDingtalkConfig,
  target: { userId: string } | { userIds: string[] } | { openConversationId: string },
  content: string,
  options: SendMessageOptions & { fallbackToNormal?: boolean } = {}
): Promise<SendResult> {
  const { useAICard = true, fallbackToNormal = true, log, msgType, title } = options;

  try {
    // 群聊发送
    if ("openConversationId" in target) {
      return await sendToGroup(config, target.openConversationId, content, options);
    }

    // 单聊发送
    return await sendProactiveMessage(config, target, content, { log, msgType, title });
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] sendProactive 失败：${err.message}`);
    return { ok: false, error: err.message };
  }
}

/**
 * 发送单聊消息
 */
export async function sendToUser(
  config: KaeloDingtalkConfig,
  userId: string,
  content: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  return sendProactiveMessage(config, { userId }, content, options);
}

/**
 * 发送群聊消息
 */
export async function sendToGroup(
  config: KaeloDingtalkConfig,
  openConversationId: string,
  content: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { log, msgType = "text", title } = options;

  try {
    const token = await getAccessToken(config);

    const body = {
      robotCode: config.clientId,
      openConversationId,
      msgKey: msgType,
      msgParam: JSON.stringify(
        msgType === "markdown"
          ? { title: title || "消息", text: content }
          : { content }
      ),
    };

    const resp = await dingtalkHttp.post(
      "https://api.dingtalk.com/v1.0/robot/groupMessages/send",
      body,
      {
        headers: {
          "x-acs-dingtalk-access-token": token,
          "Content-Type": "application/json",
        },
      }
    );

    log?.info?.(`[KaeloDingTalk] 群消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId || resp.data?.processQueryKey,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 群消息发送失败：${err.message}`);
    return { ok: false, error: err.message };
  }
}

/**
 * 发送文本消息到钉钉
 */
export async function sendTextToDingTalk(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  content: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  return sendMessage(config, sessionWebhook, content, { ...options, useMarkdown: false });
}

/**
 * 发送媒体消息到钉钉
 */
export async function sendMediaToDingTalk(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  mediaId: string,
  type: "image" | "video" | "audio" | "file",
  options: SendMessageOptions & { fileName?: string; duration?: number } = {}
): Promise<SendResult> {
  const { log, fileName, duration } = options;

  try {
    const token = await getAccessToken(config);

    let body: any;

    switch (type) {
      case "image":
        body = { msgtype: "picture", picture: { mediaId } };
        break;
      case "video":
        body = { msgtype: "video", video: { mediaId, duration: String(duration || 0) } };
        break;
      case "audio":
        body = { msgtype: "voice", voice: { mediaId, duration: String(duration || 0) } };
        break;
      case "file":
        body = { msgtype: "file", file: { mediaId, fileName: fileName || "file" } };
        break;
    }

    const resp = await dingtalkHttp.post(sessionWebhook, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 媒体消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 媒体消息发送失败：${err.message}`);
    return { ok: false, error: err.message };
  }
}

// 导出类型
export type { AICardInstance, AICardTarget };

// 别名导出（兼容不同调用方式）
export const sendKaeloMessage = sendMessage;

