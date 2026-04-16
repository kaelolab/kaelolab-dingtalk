/**
 * KaeloLab DingTalk 消息发送模块
 */

import type { KaeloDingtalkConfig } from "../../types/index.ts";
import { getAccessToken, DINGTALK_API } from "../../utils/token.ts";
import { dingtalkHttp } from "../../utils/http-client.ts";

// ============ 类型定义 ============

interface SendMessageOptions {
  useMarkdown?: boolean;
  log?: any;
}

interface SendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

// ============ 消息发送 ============

/**
 * 发送文本消息
 */
export async function sendTextMessage(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  content: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { useMarkdown = true, log } = options;

  try {
    const token = await getAccessToken(config);

    const body = {
      msgtype: useMarkdown ? "markdown" : "text",
      markdown: useMarkdown
        ? {
            title: "消息",
            text: content,
          }
        : undefined,
      text: !useMarkdown
        ? {
            content: content,
          }
        : undefined,
    };

    const resp = await dingtalkHttp.post(sessionWebhook, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 消息发送失败：${err.message}`);
    return {
      ok: false,
      error: err.message,
    };
  }
}

/**
 * 发送图片消息
 */
export async function sendImageMessage(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  mediaId: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { log } = options;

  try {
    const token = await getAccessToken(config);

    const body = {
      msgtype: "picture",
      picture: {
        mediaId,
      },
    };

    const resp = await dingtalkHttp.post(sessionWebhook, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 图片消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 图片消息发送失败：${err.message}`);
    return {
      ok: false,
      error: err.message,
    };
  }
}

/**
 * 发送视频消息
 */
export async function sendVideoMessage(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  mediaId: string,
  duration: number,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { log } = options;

  try {
    const token = await getAccessToken(config);

    const body = {
      msgtype: "video",
      video: {
        mediaId,
        duration: String(duration),
      },
    };

    const resp = await dingtalkHttp.post(sessionWebhook, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 视频消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 视频消息发送失败：${err.message}`);
    return {
      ok: false,
      error: err.message,
    };
  }
}

/**
 * 发送音频消息
 */
export async function sendAudioMessage(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  mediaId: string,
  duration: number,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { log } = options;

  try {
    const token = await getAccessToken(config);

    const body = {
      msgtype: "voice",
      voice: {
        mediaId,
        duration: String(duration),
      },
    };

    const resp = await dingtalkHttp.post(sessionWebhook, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 音频消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 音频消息发送失败：${err.message}`);
    return {
      ok: false,
      error: err.message,
    };
  }
}

/**
 * 发送文件消息
 */
export async function sendFileMessage(
  config: KaeloDingtalkConfig,
  sessionWebhook: string,
  mediaId: string,
  fileName: string,
  options: SendMessageOptions = {}
): Promise<SendResult> {
  const { log } = options;

  try {
    const token = await getAccessToken(config);

    const body = {
      msgtype: "file",
      file: {
        mediaId,
        fileName,
      },
    };

    const resp = await dingtalkHttp.post(sessionWebhook, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 文件消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 文件消息发送失败：${err.message}`);
    return {
      ok: false,
      error: err.message,
    };
  }
}

// ============ 主动消息 ============

/**
 * 主动发送单聊消息
 */
export async function sendProactiveMessage(
  config: KaeloDingtalkConfig,
  target: { userId: string } | { userIds: string[] },
  content: string,
  options: SendMessageOptions & { msgType?: string; title?: string } = {}
): Promise<SendResult> {
  const { log, msgType = "text", title } = options;

  try {
    const token = await getAccessToken(config);

    const isBatch = "userIds" in target;
    const endpoint = isBatch
      ? `${DINGTALK_API}/v1.0/robot/oToMessages/batchSend`
      : `${DINGTALK_API}/v1.0/robot/oToMessages/send`;

    const body = isBatch
      ? {
          robotCode: config.clientId,
          userIds: (target as { userIds: string[] }).userIds,
          msgKey: msgType,
          msgParam: JSON.stringify(
            msgType === "markdown"
              ? { title: title || "消息", text: content }
              : { content }
          ),
        }
      : {
          robotCode: config.clientId,
          userId: (target as { userId: string }).userId,
          msgKey: msgType,
          msgParam: JSON.stringify(
            msgType === "markdown"
              ? { title: title || "消息", text: content }
              : { content }
          ),
        };

    const resp = await dingtalkHttp.post(endpoint, body, {
      headers: {
        "x-acs-dingtalk-access-token": token,
        "Content-Type": "application/json",
      },
    });

    log?.info?.(`[KaeloDingTalk] 主动消息发送成功`);

    return {
      ok: true,
      messageId: resp.data?.messageId || resp.data?.processQueryKeys?.[0],
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 主动消息发送失败：${err.message}`);
    return {
      ok: false,
      error: err.message,
    };
  }
}

// ============ 兼容导出 ============

export const sendMessage = sendTextMessage;

