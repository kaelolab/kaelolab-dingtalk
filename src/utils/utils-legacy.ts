/**
 * KaeloLab DingTalk 工具函数模块
 */

import type { KaeloDingtalkConfig, ResolvedKaeloDingtalkAccount } from '../types/index.ts';

export type { SessionContext } from './session.ts';
export { buildSessionContext } from './session.ts';

export const DEFAULT_ACCOUNT_ID = '__default__';

export const NEW_SESSION_COMMANDS = ['/new', '/reset', '/clear', '新会话', '重新开始', '清空对话'];

export const KAELO_DINGTALK_API = 'https://api.dingtalk.com';
export const KAELO_DINGTALK_OAPI = 'https://oapi.dingtalk.com';

export function normalizeSlashCommand(text: string): string {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  if (NEW_SESSION_COMMANDS.some((cmd) => lower === cmd.toLowerCase())) {
    return '/new';
  }
  return text;
}

type CachedToken = {
  token: string;
  expiryMs: number;
};

const apiTokenCache = new Map<string, CachedToken>();
const oapiTokenCache = new Map<string, CachedToken>();

function cacheKey(config: KaeloDingtalkConfig): string {
  const clientId = String((config as any)?.clientId ?? '').trim();
  if (!clientId) {
    throw new Error('Invalid KaeloDingtalkConfig: clientId is required for token caching.');
  }
  return clientId;
}

export async function getAccessToken(config: KaeloDingtalkConfig): Promise<string> {
  const now = Date.now();
  const key = cacheKey(config);
  const cached = apiTokenCache.get(key);
  if (cached && cached.expiryMs > now + 60_000) {
    return cached.token;
  }

  const { dingtalkHttp } = await import('./http-client.ts');
  const response = await dingtalkHttp.post(`${KAELO_DINGTALK_API}/v1.0/oauth2/accessToken`, {
    appKey: config.clientId,
    appSecret: config.clientSecret,
  });

  const token = response.data.accessToken as string;
  const expireInSec = Number(response.data.expireIn ?? 0);
  apiTokenCache.set(key, { token, expiryMs: now + expireInSec * 1000 });
  return token;
}

export async function getOapiAccessToken(config: KaeloDingtalkConfig): Promise<string | null> {
  try {
    const now = Date.now();
    const key = cacheKey(config);
    const cached = oapiTokenCache.get(key);
    if (cached && cached.expiryMs > now + 60_000) {
      return cached.token;
    }

    const { dingtalkOapiHttp } = await import('./http-client.ts');
    const resp = await dingtalkOapiHttp.get(`${KAELO_DINGTALK_OAPI}/gettoken`, {
      params: { appkey: config.clientId, appsecret: config.clientSecret },
    });
    if (resp.data?.errcode === 0 && resp.data?.access_token) {
      const token = String(resp.data.access_token);
      const expiresInSec = Number(resp.data.expires_in ?? 7200);
      oapiTokenCache.set(key, { token, expiryMs: now + expiresInSec * 1000 });
      return token;
    }
    return null;
  } catch {
    return null;
  }
}

const MAX_UNION_ID_CACHE_SIZE = 1000;
const UNION_ID_CACHE_TTL = 24 * 60 * 60 * 1000;

interface UnionIdCacheEntry {
  unionId: string;
  timestamp: number;
}

const unionIdCache = new Map<string, UnionIdCacheEntry>();

export async function getUnionId(
  staffId: string,
  config: KaeloDingtalkConfig,
  log?: any,
): Promise<string | null> {
  const cached = unionIdCache.get(staffId);
  if (cached && Date.now() - cached.timestamp < UNION_ID_CACHE_TTL) {
    return cached.unionId;
  }

  try {
    const token = await getOapiAccessToken(config);
    if (!token) return null;
    const { dingtalkOapiHttp } = await import('./http-client.ts');
    const resp = await dingtalkOapiHttp.get(`${KAELO_DINGTALK_OAPI}/user/get`, {
      params: { access_token: token, userid: staffId },
      timeout: 10_000,
    });
    const unionId = resp.data?.unionid;
    if (unionId) {
      if (unionIdCache.size >= MAX_UNION_ID_CACHE_SIZE) {
        let oldestKey: string | null = null;
        let oldestTime = Date.now();
        for (const [key, entry] of unionIdCache.entries()) {
          if (entry.timestamp < oldestTime) {
            oldestTime = entry.timestamp;
            oldestKey = key;
          }
        }
        if (oldestKey) unionIdCache.delete(oldestKey);
      }
      unionIdCache.set(staffId, { unionId, timestamp: Date.now() });
      return unionId;
    }
    return null;
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] getUnionId 失败: ${err.message}`);
    return null;
  }
}

const processedMessages = new Map<string, number>();
const MESSAGE_DEDUP_TTL = 5 * 60 * 1000;
let cleanupTimer: NodeJS.Timeout | null = null;

export function cleanupProcessedMessages(): void {
  const now = Date.now();
  for (const [msgId, timestamp] of processedMessages.entries()) {
    if (now - timestamp > MESSAGE_DEDUP_TTL) {
      processedMessages.delete(msgId);
    }
  }
}

export function startMessageCleanup(): void {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(cleanupProcessedMessages, 5 * 60 * 1000);
}

export function stopMessageCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

export function isMessageProcessed(messageId: string): boolean {
  if (!messageId) return false;
  return processedMessages.has(messageId);
}

export function markMessageProcessed(messageId: string): void {
  if (!messageId) return;
  processedMessages.set(messageId, Date.now());
  if (processedMessages.size >= 100) {
    cleanupProcessedMessages();
  }
}

export function checkAndMarkKaeloDingtalkMessage(
  accountId: string,
  protocolMessageId: string | undefined,
  businessMsgId: string | undefined,
): boolean {
  const scopedProtocolId = protocolMessageId ? `${accountId}:${protocolMessageId}` : undefined;
  const scopedBusinessId = businessMsgId ? `${accountId}:${businessMsgId}` : undefined;

  const isProtocolDuplicate = scopedProtocolId ? isMessageProcessed(scopedProtocolId) : false;
  const isBusinessDuplicate = scopedBusinessId ? isMessageProcessed(scopedBusinessId) : false;

  if (isProtocolDuplicate || isBusinessDuplicate) return true;

  if (scopedProtocolId) markMessageProcessed(scopedProtocolId);
  if (scopedBusinessId) markMessageProcessed(scopedBusinessId);

  return false;
}

export function getKaeloDingtalkConfig(cfg: any): KaeloDingtalkConfig {
  return (cfg?.channels as any)?.['kaelolab-dingtalk'] || {};
}

export function isKaeloDingtalkConfigured(cfg: any): boolean {
  const config = getKaeloDingtalkConfig(cfg);
  return Boolean(config.clientId && config.clientSecret);
}

export function buildMediaSystemPrompt(): string {
  return `## KaeloLab DingTalk 图片和文件显示规则

你正在 KaeloLab DingTalk 中与用户对话。

### 一、图片显示
直接使用本地文件路径，系统会自动上传处理。

### 二、视频分享
视频标记格式：[DINGTALK_VIDEO]{"path":"<本地视频路径>"}[/DINGTALK_VIDEO]

### 三、音频分享
音频标记格式：[DINGTALK_AUDIO]{"path":"<本地音频路径>"}[/DINGTALK_AUDIO]

### 四、文件分享
文件标记格式：[DINGTALK_FILE]{"path":"<本地文件路径>","fileName":"<文件名>","fileType":"<扩展名>"}[/DINGTALK_FILE]`;
}

export async function addEmotionReply(config: KaeloDingtalkConfig, data: any, log?: any): Promise<void> {
  if (!data.msgId || !data.conversationId) return;
  try {
    const token = await getAccessToken(config);
    const { dingtalkHttp } = await import('./http-client.ts');
    await dingtalkHttp.post(`${KAELO_DINGTALK_API}/v1.0/robot/emotion/reply`, {
      robotCode: data.robotCode ?? config.clientId,
      openMsgId: data.msgId,
      openConversationId: data.conversationId,
      emotionType: 2,
      emotionName: '🤔思考中',
      textEmotion: {
        emotionId: '2659900',
        emotionName: '🤔思考中',
        text: '🤔思考中',
        backgroundId: 'im_bg_1',
      },
    }, {
      headers: { 'x-acs-dingtalk-access-token': token, 'Content-Type': 'application/json' },
      timeout: 5_000,
    });
    log?.info?.(`[KaeloDingTalk][Emotion] 贴表情成功`);
  } catch (err: any) {
    log?.warn?.(`[KaeloDingTalk][Emotion] 贴表情失败: ${err.message}`);
  }
}

export async function recallEmotionReply(config: KaeloDingtalkConfig, data: any, log?: any): Promise<void> {
  if (!data.msgId || !data.conversationId) return;
  try {
    const token = await getAccessToken(config);
    const { dingtalkHttp } = await import('./http-client.ts');
    await dingtalkHttp.post(`${KAELO_DINGTALK_API}/v1.0/robot/emotion/recall`, {
      robotCode: data.robotCode ?? config.clientId,
      openMsgId: data.msgId,
      openConversationId: data.conversationId,
      emotionType: 2,
      emotionName: '🤔思考中',
      textEmotion: {
        emotionId: '2659900',
        emotionName: '🤔思考中',
        text: '🤔思考中',
        backgroundId: 'im_bg_1',
      },
    }, {
      headers: { 'x-acs-dingtalk-access-token': token, 'Content-Type': 'application/json' },
      timeout: 5_000,
    });
    log?.info?.(`[KaeloDingTalk][Emotion] 撤回表情成功`);
  } catch (err: any) {
    log?.warn?.(`[KaeloDingTalk][Emotion] 撤回表情失败: ${err.message}`);
  }
}

