/**
 * KaeloLab DingTalk Access Token 管理
 */

import type { KaeloDingtalkConfig } from "../types/index.ts";
import { kaeloDingtalkHttp, kaeloDingtalkOapiHttp } from "./http-client.ts";

// ============ 常量 ============

export const KAELO_DINGTALK_API = "https://api.dingtalk.com";
export const KAELO_DINGTALK_OAPI = "https://oapi.dingtalk.com";

// 兼容旧名称
export const DINGTALK_API = KAELO_DINGTALK_API;
export const DINGTALK_OAPI = KAELO_DINGTALK_OAPI;

// ============ Token 缓存 ============

type CachedToken = {
  token: string;
  expiryMs: number;
};

const apiTokenCache = new Map<string, CachedToken>();
const oapiTokenCache = new Map<string, CachedToken>();

function cacheKey(config: KaeloDingtalkConfig): string {
  const clientId = String((config as any)?.clientId ?? "").trim();
  
  if (!clientId) {
    throw new Error(
      "Invalid KaeloDingtalkConfig: clientId is required for token caching. " +
      "Please ensure your configuration includes a valid clientId."
    );
  }
  
  return clientId;
}

/**
 * 获取钉钉 Access Token（新版 API）
 */
export async function getAccessToken(config: KaeloDingtalkConfig): Promise<string> {
  const now = Date.now();
  const key = cacheKey(config);
  const cached = apiTokenCache.get(key);
  
  if (cached && cached.expiryMs > now + 60_000) {
    return cached.token;
  }

  const response = await kaeloDingtalkHttp.post(`${KAELO_DINGTALK_API}/v1.0/oauth2/accessToken`, {
    appKey: config.clientId,
    appSecret: config.clientSecret,
  });

  const token = response.data.accessToken as string;
  const expireInSec = Number(response.data.expireIn ?? 0);
  
  apiTokenCache.set(key, {
    token,
    expiryMs: now + expireInSec * 1000,
  });
  
  return token;
}

/**
 * 获取钉钉 OAPI Access Token（旧版 API）
 */
export async function getOapiAccessToken(config: KaeloDingtalkConfig): Promise<string | null> {
  try {
    const now = Date.now();
    const key = cacheKey(config);
    const cached = oapiTokenCache.get(key);
    
    if (cached && cached.expiryMs > now + 60_000) {
      return cached.token;
    }

    const resp = await kaeloDingtalkOapiHttp.get(`${KAELO_DINGTALK_OAPI}/gettoken`, {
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

/**
 * 清除 Token 缓存（用于测试）
 */
export function clearTokenCache(): void {
  apiTokenCache.clear();
  oapiTokenCache.clear();
}

