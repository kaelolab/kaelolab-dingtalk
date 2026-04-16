/**
 * KaeloLab DingTalk 运行时状态管理
 */

// ============ 消息去重状态 ============

/** 消息去重缓存 */
const processedMessages = new Map<string, number>();

/** 消息去重缓存过期时间 */
const MESSAGE_DEDUP_TTL = 5 * 60 * 1000; // 5 分钟

/** 定时清理器 */
let cleanupTimer: NodeJS.Timeout | null = null;

/**
 * 清理过期的消息去重缓存
 */
export function cleanupProcessedMessages(): void {
  const now = Date.now();
  for (const [msgId, timestamp] of processedMessages.entries()) {
    if (now - timestamp > MESSAGE_DEDUP_TTL) {
      processedMessages.delete(msgId);
    }
  }
}

/**
 * 启动定时清理机制
 */
export function startMessageCleanup(): void {
  if (cleanupTimer) return;

  cleanupTimer = setInterval(() => {
    cleanupProcessedMessages();
  }, 5 * 60 * 1000);
}

/**
 * 停止定时清理机制
 */
export function stopMessageCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

/**
 * 检查消息是否已处理过（去重）
 */
export function isMessageProcessed(messageId: string): boolean {
  if (!messageId) return false;
  return processedMessages.has(messageId);
}

/**
 * 标记消息为已处理
 */
export function markMessageProcessed(messageId: string): void {
  if (!messageId) return;
  processedMessages.set(messageId, Date.now());
  if (processedMessages.size >= 100) {
    cleanupProcessedMessages();
  }
}

/**
 * 对钉钉 Stream 消息做双层去重检查
 */
export function checkAndMarkKaeloDingtalkMessage(
  accountId: string,
  protocolMessageId: string | undefined,
  businessMsgId: string | undefined,
): boolean {
  const scopedProtocolId = protocolMessageId ? `${accountId}:${protocolMessageId}` : undefined;
  const scopedBusinessId = businessMsgId ? `${accountId}:${businessMsgId}` : undefined;

  const isProtocolDuplicate = scopedProtocolId ? isMessageProcessed(scopedProtocolId) : false;
  const isBusinessDuplicate = scopedBusinessId ? isMessageProcessed(scopedBusinessId) : false;

  if (isProtocolDuplicate || isBusinessDuplicate) {
    return true;
  }

  if (scopedProtocolId) markMessageProcessed(scopedProtocolId);
  if (scopedBusinessId) markMessageProcessed(scopedBusinessId);

  return false;
}

// 兼容旧名称
export const checkAndMarkDingtalkMessage = checkAndMarkKaeloDingtalkMessage;

// ============ 监控状态 ============

const monitorStates = new Map<string, { running: boolean; abortController?: AbortController }>();

/**
 * 停止监控状态
 */
export function stopKaeloDingtalkMonitorState(accountId?: string): void {
  if (accountId) {
    const state = monitorStates.get(accountId);
    if (state) {
      state.running = false;
      state.abortController?.abort();
      monitorStates.delete(accountId);
    }
  } else {
    // 停止所有
    for (const [id, state] of monitorStates.entries()) {
      state.running = false;
      state.abortController?.abort();
      monitorStates.delete(id);
    }
  }
}

export const stopDingtalkMonitorState = stopKaeloDingtalkMonitorState;

// ============ Webhook 限流状态 ============

const webhookRateLimitState = new Map<string, number>();

export function isWebhookRateLimitedForTest(key: string): boolean {
  const lastTime = webhookRateLimitState.get(key) ?? 0;
  return Date.now() - lastTime < 1000; // 1 秒内限流
}

export function getDingtalkWebhookRateLimitStateSizeForTest(): number {
  return webhookRateLimitState.size;
}

export function clearDingtalkWebhookRateLimitStateForTest(): void {
  webhookRateLimitState.clear();
}

