/**
 * KaeloLab DingTalk 常量定义
 */

// ============ 会话命令 ============

/** 新会话触发命令 */
export const NEW_SESSION_COMMANDS = ["/new", "/reset", "/clear", "新会话", "重新开始", "清空对话"];

/** 媒体类消息类型集合 */
export const MEDIA_MSG_TYPES = new Set(["image", "voice", "file", "video"] as const);

// ============ 连接常量 ============

/** 心跳间隔（毫秒） */
export const HEARTBEAT_INTERVAL = 10 * 1000; // 10 秒

/** 超时阈值（毫秒） */
export const TIMEOUT_THRESHOLD = 20 * 1000; // 20 秒

/** 基础退避时间（毫秒） */
export const BASE_BACKOFF_DELAY = 1000; // 1 秒

/** 最大退避时间（毫秒） */
export const MAX_BACKOFF_DELAY = 30 * 1000; // 30 秒

// ============ 消息常量 ============

/** AI Card 模板 ID */
export const AI_CARD_TEMPLATE_ID = "02fcf2f4-5e02-4a85-b672-46d1f715543e.schema";

/** AI Card 状态 */
export const AICardStatus = {
  PROCESSING: "1",
  INPUTING: "2",
  FINISHED: "3",
  EXECUTING: "4",
  FAILED: "5",
} as const;

/** 队列繁忙时的确认短语 */
export const QUEUE_BUSY_ACK_PHRASES = [
  "🫡 任务已接收，处理中...",
  "⏳ 正在处理，请稍候...",
  "📝 收到请求，正在执行...",
];

// ============ 会话常量 ============

/** 会话队列 TTL */
export const SESSION_QUEUE_TTL = 5 * 60 * 1000; // 5 分钟

/** 会话过期时间 */
export const SESSION_EXPIRY_MS = 30 * 60 * 1000; // 30 分钟

/** 消息去重 TTL */
export const MESSAGE_DEDUP_TTL = 5 * 60 * 1000; // 5 分钟

// ============ 媒体常量 ============

/** 最大媒体文件大小（MB） */
export const MAX_MEDIA_SIZE_MB = 20;

/** 支持的图片格式 */
export const SUPPORTED_IMAGE_FORMATS = ["jpg", "jpeg", "png", "gif", "webp"];

/** 支持的视频格式 */
export const SUPPORTED_VIDEO_FORMATS = ["mp4"];

/** 支持的音频格式 */
export const SUPPORTED_AUDIO_FORMATS = ["mp3", "wav", "amr", "ogg"];

// ============ API 常量 ============

/** 探测成功 TTL */
export const PROBE_SUCCESS_TTL_MS = 10 * 60 * 1000; // 10 分钟

/** 探测错误 TTL */
export const PROBE_ERROR_TTL_MS = 60 * 1000; // 1 分钟

/** 探测请求超时 */
export const PROBE_REQUEST_TIMEOUT_MS = 10_000; // 10 秒

// ============ 缓存常量 ============

/** UnionId 缓存最大大小 */
export const MAX_UNION_ID_CACHE_SIZE = 1000;

/** UnionId 缓存 TTL */
export const UNION_ID_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 小时

/** Token 缓存提前刷新时间 */
export const TOKEN_REFRESH_ADVANCE_MS = 60_000; // 1 分钟

