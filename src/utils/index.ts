/**
 * KaeloLab DingTalk 工具模块导出
 */

export * from "./logger.ts";
export * from "./token.ts";
export * from "./http-client.ts";
export * from "./session.ts";
export * from "./async.ts";

// 从 constants.ts 导出（排除与 session.ts 冲突的）
export {
  HEARTBEAT_INTERVAL,
  TIMEOUT_THRESHOLD,
  BASE_BACKOFF_DELAY,
  MAX_BACKOFF_DELAY,
  AI_CARD_TEMPLATE_ID,
  AICardStatus,
  QUEUE_BUSY_ACK_PHRASES,
  SESSION_QUEUE_TTL,
  SESSION_EXPIRY_MS,
  MESSAGE_DEDUP_TTL,
  MAX_MEDIA_SIZE_MB,
  SUPPORTED_IMAGE_FORMATS,
  SUPPORTED_VIDEO_FORMATS,
  SUPPORTED_AUDIO_FORMATS,
  PROBE_SUCCESS_TTL_MS,
  PROBE_ERROR_TTL_MS,
  PROBE_REQUEST_TIMEOUT_MS,
  MAX_UNION_ID_CACHE_SIZE,
  UNION_ID_CACHE_TTL,
  TOKEN_REFRESH_ADVANCE_MS,
  MEDIA_MSG_TYPES,
} from "./constants.ts";

// 从 utils-legacy.ts 导出（排除与 session.ts 冲突的）
export {
  DEFAULT_ACCOUNT_ID,
  KAELO_DINGTALK_API,
  KAELO_DINGTALK_OAPI,
  buildSessionContext,
} from "./utils-legacy.ts";
export type { SessionContext } from "./utils-legacy.ts";

// 导出常量
export { DINGTALK_API, DINGTALK_OAPI } from "./token.ts";
export { getOapiAccessToken, clearTokenCache } from "./token.ts";
export { dingtalkHttp, dingtalkOapiHttp, dingtalkUploadHttp, kaeloDingtalkHttp, kaeloDingtalkOapiHttp, kaeloDingtalkUploadHttp } from "./http-client.ts";

