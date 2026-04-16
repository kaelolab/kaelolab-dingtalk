/**
 * KaeloLab DingTalk 回复分发器
 */

interface ClawdbotConfig {
  [key: string]: any;
}

interface RuntimeEnv {
  log?: (...args: any[]) => void;
  error?: (...args: any[]) => void;
  warn?: (...args: any[]) => void;
  debug?: (...args: any[]) => void;
  info?: (...args: any[]) => void;
  [key: string]: any;
}

interface ReplyPayload {
  text?: string;
  [key: string]: any;
}

const channelRuntimeModule = await import("openclaw/plugin-sdk/channel-runtime") as any;

const {
  createReplyPrefixOptions,
  createTypingCallbacks,
  logTypingFailure,
} = channelRuntimeModule;

import { createLoggerFromConfig } from "./utils/logger.ts";
import { resolveKaeloDingtalkAccount } from "./config/accounts.ts";
import { getKaeloRuntime } from "./runtime.ts";
import type { KaeloDingtalkConfig } from "./types/index.ts";
import {
  createAICardForTarget,
  finishAICard,
  streamAICard,
  type AICardInstance,
  type AICardTarget,
} from "./services/messaging/card.ts";
import { sendKaeloMessage } from "./services/messaging.ts";
import { getOapiAccessToken } from "./utils/token.ts";
import {
  processLocalImages,
  processVideoMarkers,
  processAudioMarkers,
  uploadAndReplaceFileMarkers,
} from "./services/media/index.ts";


export type CreateKaeloDingtalkReplyDispatcherParams = {
  cfg: ClawdbotConfig;
  agentId: string;
  runtime: RuntimeEnv;
  conversationId: string;
  senderId: string;
  isDirect: boolean;
  accountId?: string;
  messageCreateTimeMs?: number;
  sessionWebhook: string;
  asyncMode?: boolean;
  preCreatedCard?: AICardInstance;
};

export function createKaeloDingtalkReplyDispatcher(params: CreateKaeloDingtalkReplyDispatcherParams) {
  const core = getKaeloRuntime();
  const {
    cfg,
    agentId,
    conversationId,
    senderId,
    isDirect,
    accountId,
    sessionWebhook,
    asyncMode = false,
    preCreatedCard,
  } = params;

  const account = resolveKaeloDingtalkAccount({ cfg, accountId });
  const { onModelSelected, ...prefixOptions } = createReplyPrefixOptions({
    cfg,
    agentId,
    channel: "kaelolab-dingtalk",
    accountId,
  });

  const log = createLoggerFromConfig(account.config, `KaeloDingTalk:${accountId}`);

  let currentCardTarget: AICardTarget | null = null;
  let accumulatedText = "";
  const deliveredFinalTexts = new Set<string>();
  let asyncModeFullResponse = "";
  let lastUpdateTime = 0;
  const updateInterval = 500;
  const deliveredErrorTypes = new Set<string>();
  let lastErrorTime = 0;
  const ERROR_COOLDOWN = 60000;

  const sendFallbackErrorMessage = async (
    errorType: 'mediaProcess' | 'sendMessage' | 'unknown',
    originalError?: string,
    forceSend: boolean = false
  ) => {
    const now = Date.now();
    const errorKey = `${errorType}:${conversationId}:${senderId}`;
    
    if (!forceSend && deliveredErrorTypes.has(errorKey)) {
      log.debug(`[KaeloDingTalk][Fallback] 跳过重复错误消息：${errorType}`);
      return;
    }
    
    if (!forceSend && now - lastErrorTime < ERROR_COOLDOWN) {
      log.debug(`[KaeloDingTalk][Fallback] 冷却时间内，跳过错误消息`);
      return;
    }

    const errorMessages = {
      mediaProcess: '⚠️ 媒体文件处理失败，已发送文字回复',
      sendMessage: '⚠️ 消息发送失败，请稍后重试',
      unknown: '⚠️ 抱歉，处理您的请求时出错，请稍后重试',
    };
    
    const errorMessage = errorMessages[errorType];
    log.warn(`[KaeloDingTalk][Fallback] ${errorMessage}, error: ${originalError}`);
    
    try {
      await sendKaeloMessage(
        account.config as KaeloDingtalkConfig,
        sessionWebhook,
        errorMessage,
        { useMarkdown: false, log: params.runtime.log }
      );
      deliveredErrorTypes.add(errorKey);
      lastErrorTime = now;
      log.info(`[KaeloDingTalk][Fallback] ✅ 错误消息发送成功`);
    } catch (fallbackErr: any) {
      log.error(`[KaeloDingTalk][Fallback] ❌ 错误消息发送失败：${fallbackErr.message}`);
    }
  };

  const typingCallbacks = createTypingCallbacks({
    start: async () => {},
    stop: async () => {},
    onStartError: (err: any) =>
      logTypingFailure({
        log: (message: any) => params.runtime.log?.(message),
        channel: "kaelolab-dingtalk",
        action: "start",
        error: err,
      }),
    onStopError: (err: any) =>
      logTypingFailure({
        log: (message: any) => params.runtime.log?.(message),
        channel: "kaelolab-dingtalk",
        action: "stop",
        error: err,
      }),
  });

  const textChunkLimit = core.channel.text.resolveTextChunkLimit(
    cfg,
    "kaelolab-dingtalk",
    accountId,
    { fallbackLimit: 4000 }
  );
  const chunkMode = core.channel.text.resolveChunkMode(cfg, "kaelolab-dingtalk");

  const streamingEnabled = (account.config as any)?.streaming !== false;
  let cardCreationPromise: Promise<void> | null = null;

  const startStreaming = (): Promise<void> => {
    if (cardCreationPromise) return cardCreationPromise;
    if (currentCardTarget) return Promise.resolve();

    cardCreationPromise = (async () => {
      if (asyncMode) {
        log.info(`[KaeloDingTalk][startStreaming] 异步模式，跳过 AI Card 创建`);
        return;
      }
      if (!streamingEnabled) {
        log.info(`[KaeloDingTalk][startStreaming] 流式功能被禁用，跳过 AI Card 创建`);
        return;
      }

      if (preCreatedCard) {
        log.info(`[KaeloDingTalk][startStreaming] 复用预创建 AI Card，cardInstanceId=${preCreatedCard.cardInstanceId}`);
        currentCardTarget = preCreatedCard as any;
        accumulatedText = "";
        return;
      }

      log.info(`[KaeloDingTalk][startStreaming] 开始创建 AI Card...`);

      try {
        const target: AICardTarget = isDirect
          ? { type: 'user', userId: senderId }
          : { type: 'group', openConversationId: conversationId };

        const card = await createAICardForTarget(account.config as KaeloDingtalkConfig, target, log);
        currentCardTarget = card as any;
        accumulatedText = "";

        if (card) {
          log.info(`[KaeloDingTalk][startStreaming] ✅ AI Card 创建成功`);
        } else {
          log.warn(`[KaeloDingTalk][startStreaming] AI Card 创建返回 null，静默降级到普通消息模式`);
        }
      } catch (error: any) {
        log.error(`[KaeloDingTalk][startStreaming] ❌ AI Card 创建失败：${error?.message || String(error)}`);
        currentCardTarget = null;
      } finally {
        cardCreationPromise = null;
      }
    })();

    return cardCreationPromise;
  };

  const closeStreaming: () => Promise<void> = async () => {
    const cardSnapshot = currentCardTarget;
    if (!cardSnapshot) {
      log.info(`[KaeloDingTalk][closeStreaming] 无 AI Card，跳过关闭`);
      return;
    }
    currentCardTarget = null;

    log.info(`[KaeloDingTalk][closeStreaming] 开始关闭 AI Card...`);

    try {
      let finalText = accumulatedText;
      
      if (!finalText.trim()) {
        finalText = '✅ 任务执行完成（无文本输出）';
      }
      
      const oapiToken = await getOapiAccessToken(account.config as KaeloDingtalkConfig);
      const target: AICardTarget = isDirect
        ? { type: 'user', userId: senderId }
        : { type: 'group', openConversationId: conversationId };
      
      if (oapiToken) {
        finalText = await processLocalImages(finalText, oapiToken, log);
        finalText = await processVideoMarkers(finalText, '', account.config as KaeloDingtalkConfig, oapiToken, log, true, target);
        finalText = await processAudioMarkers(finalText, '', account.config as KaeloDingtalkConfig, oapiToken, log, true, target);
        finalText = await uploadAndReplaceFileMarkers(finalText, '', account.config as KaeloDingtalkConfig, oapiToken, log, true, target);
        
        const { processRawMediaPaths } = await import('./services/media');
        finalText = await processRawMediaPaths(finalText, account.config as KaeloDingtalkConfig, oapiToken, log, target);
      }

      await finishAICard(cardSnapshot as any, finalText, account.config as KaeloDingtalkConfig, log);
      log.info(`[KaeloDingTalk][closeStreaming] ✅ AI Card 关闭成功`);
    } catch (error: any) {
      log.error(`[KaeloDingTalk][closeStreaming] ❌ AI Card 关闭失败：${error?.message || String(error)}`);
      await sendFallbackErrorMessage('mediaProcess', error?.message || String(error));
      
      if (accumulatedText.trim()) {
        try {
          await sendKaeloMessage(account.config as KaeloDingtalkConfig, sessionWebhook, accumulatedText, {
            useMarkdown: true,
            log: params.runtime.log,
          });
        } catch (sendErr: any) {
          log.error(`[KaeloDingTalk][closeStreaming] ❌ 降级发送失败：${sendErr.message}`);
        }
      }
    } finally {
      accumulatedText = "";
    }
  };

  const { dispatcher, replyOptions, markDispatchIdle } =
    core.channel.reply.createReplyDispatcherWithTyping({
      ...prefixOptions,
      humanDelay: core.channel.reply.resolveHumanDelayConfig(cfg, agentId),
      onReplyStart: () => {
        deliveredFinalTexts.clear();
        if (streamingEnabled) {
          void startStreaming();
        }
        typingCallbacks.onActive?.();
      },
      deliver: async (payload, info) => {
        let text = payload.text ?? "";
        const hasText = Boolean(text.trim());
        const skipTextForDuplicateFinal = info?.kind === "final" && hasText && deliveredFinalTexts.has(text);
        
        if (info?.kind === "final" && !hasText) {
          text = '✅ 任务执行完成（无文本输出）';
        }
        
        const shouldDeliverText = Boolean(text.trim()) && !skipTextForDuplicateFinal;

        if (!shouldDeliverText) return;

        if (asyncMode) {
          asyncModeFullResponse = text;
          return;
        }

        if (info?.kind === "block") {
          if (!streamingEnabled) return;
          await startStreaming();
          if (currentCardTarget) {
            const now = Date.now();
            if (now - lastUpdateTime >= updateInterval) {
              try {
                await streamAICard(currentCardTarget as any, text, false, account.config as KaeloDingtalkConfig, log);
                lastUpdateTime = now;
              } catch (streamErr: any) {
                log.error(`[KaeloDingTalk][deliver] ❌ block 更新 AI Card 失败：${streamErr.message}`);
              }
            }
          }
          return;
        }

        if (info?.kind === "final" && streamingEnabled) {
          await startStreaming();
          if (currentCardTarget) {
            accumulatedText = text;
            await closeStreaming();
            deliveredFinalTexts.add(text);
            return;
          }
        }

        if (info?.kind === "final") {
          try {
            for (const chunk of core.channel.text.chunkTextWithMode(text, textChunkLimit, chunkMode)) {
              await sendKaeloMessage(account.config as KaeloDingtalkConfig, sessionWebhook, chunk, {
                useMarkdown: true,
                log: params.runtime.log,
              });
            }
            deliveredFinalTexts.add(text);
          } catch (error: any) {
            log.error(`[KaeloDingTalk][deliver] ❌ 非流式发送失败：${error.message}`);
            await sendFallbackErrorMessage('sendMessage', error.message);
          }
        }
      },
      onError: async (error, info) => {
        log.error(`[KaeloDingTalk][onError] ${info.kind} reply failed: ${String(error)}`);
        await closeStreaming();
        typingCallbacks.onIdle?.();
      },
      onIdle: async () => {
        typingCallbacks.onIdle?.();
        await closeStreaming();
      },
      onCleanup: () => {
        typingCallbacks.onCleanup?.();
      },
    });

  return {
    dispatcher,
    replyOptions: {
      ...replyOptions,
      onModelSelected,
      ...(streamingEnabled && {
        onPartialReply: async (payload: ReplyPayload) => {
          if (!payload.text) return;
          
          if (asyncMode) {
            asyncModeFullResponse = payload.text;
            return;
          }
          
          await startStreaming();
          
          if (currentCardTarget) {
            accumulatedText = payload.text;
            
            const now = Date.now();
            if (now - lastUpdateTime >= updateInterval) {
              const { FILE_MARKER_PATTERN, VIDEO_MARKER_PATTERN, AUDIO_MARKER_PATTERN } = await import('./services/media/common.ts');
              const displayContent = accumulatedText
                .replace(FILE_MARKER_PATTERN, '')
                .replace(VIDEO_MARKER_PATTERN, '')
                .replace(AUDIO_MARKER_PATTERN, '')
                .trim();
              
              try {
                await streamAICard(currentCardTarget as any, displayContent, false, account.config as KaeloDingtalkConfig, log);
                lastUpdateTime = now;
              } catch (err: any) {
                const errorCode = err.response?.data?.code;
                if (err.response?.status === 403 && typeof errorCode === 'string' && errorCode.includes('QpsLimit')) {
                  lastUpdateTime = now;
                  log.warn(`[KaeloDingTalk][AICard] QPS 限流，跳过本次更新`);
                } else {
                  log.error(`[KaeloDingTalk][onPartialReply] ❌ AI Card 更新失败：${err.message}`);
                  await sendFallbackErrorMessage('sendMessage', err.message);
                }
              }
            }
          }
        },
      }),
    },
    markDispatchIdle,
    getAsyncModeResponse: () => asyncModeFullResponse,
  };
}

