/**
 * KaeloLab DingTalk WebSocket 连接层
 * 
 * 职责：
 * - 管理单个钉钉账号的 WebSocket 连接
 * - 实现应用层心跳检测
 * - 处理连接重连逻辑，带指数退避
 * - 消息去重
 */

import * as fs from "fs";
import type { ClawdbotConfig, RuntimeEnv } from "openclaw/plugin-sdk";
import type { ResolvedKaeloDingtalkAccount } from "../types/index.ts";
import { checkAndMarkKaeloDingtalkMessage } from "./state.ts";
import { createLoggerFromConfig } from "../utils/logger.ts";
import {
  HEARTBEAT_INTERVAL,
  TIMEOUT_THRESHOLD,
  BASE_BACKOFF_DELAY,
  MAX_BACKOFF_DELAY,
} from "../utils/constants.ts";

// ============ 类型定义 ============

export type KaeloDingtalkReactionCreatedEvent = {
  type: "reaction_created";
  channelId: string;
  messageId: string;
  userId: string;
  emoji: string;
};

export type MessageHandler = (params: {
  accountId: string;
  config: any;
  data: any;
  sessionWebhook: string;
  runtime?: RuntimeEnv;
  log?: any;
  cfg: ClawdbotConfig;
}) => Promise<void>;

export type OnStatusChange = (patch: Record<string, unknown>) => void;

export type MonitorKaeloDingtalkAccountOpts = {
  cfg: ClawdbotConfig;
  account: ResolvedKaeloDingtalkAccount;
  runtime?: RuntimeEnv;
  abortSignal?: AbortSignal;
  messageHandler: MessageHandler;
  onStatusChange?: OnStatusChange;
};

// ============ 监控账号 ============

export async function monitorSingleAccount(
  opts: MonitorKaeloDingtalkAccountOpts,
): Promise<void> {
  const { cfg, account, runtime, abortSignal, messageHandler, onStatusChange } = opts;
  const { accountId } = account;

  const clawdbotConfig = cfg;
  const log = runtime?.log;
  const logger = createLoggerFromConfig(account.config, `KaeloDingTalk:${accountId}`);

  // 验证凭据
  if (!account.clientId || !account.clientSecret) {
    throw new Error(
      `[KaeloDingTalk][${accountId}] Missing credentials: ` +
        `clientId=${account.clientId ? "present" : "MISSING"}, ` +
        `clientSecret=${account.clientSecret ? "present" : "MISSING"}.`
    );
  }

  const clientIdStr = String(account.clientId);
  const clientSecretStr = String(account.clientSecret);

  if (clientIdStr.length < 10 || clientSecretStr.length < 10) {
    throw new Error(
      `[KaeloDingTalk][${accountId}] Invalid credentials format.`
    );
  }

  // macOS LaunchAgent fd 修复
  if (process.platform === "darwin") {
    for (const stdioFd of [0, 1, 2]) {
      try {
        fs.fstatSync(stdioFd);
      } catch (fdError: any) {
        if (fdError.code === "EBADF") {
          logger.warn(`[LaunchAgent] 检测到 fd ${stdioFd} 无效，重定向到 /dev/null`);
          try {
            fs.openSync("/dev/null", stdioFd === 0 ? "r" : "w");
          } catch (openError: any) {
            logger.warn(`[LaunchAgent] 无法修复 fd ${stdioFd}: ${openError.message}`);
          }
        }
      }
    }
  }

  logger.info(`Starting KaeloLab DingTalk Stream client...`);
  logger.info(`WebSocket keepAlive: false (using application-layer heartbeat)`);

  // 动态导入 dingtalk-stream
  const dingtalkStreamModule = await import("dingtalk-stream") as any;
  const DWClient = dingtalkStreamModule.DWClient || dingtalkStreamModule.default?.DWClient;
  const TOPIC_ROBOT = dingtalkStreamModule.TOPIC_ROBOT;

  if (!DWClient) {
    throw new Error("Failed to import DWClient from dingtalk-stream module");
  }

  // 配置 DWClient
  const client = new DWClient({
    clientId: account.clientId,
    clientSecret: account.clientSecret,
    debug: account.config.debug,
    endpoint: account.config.endpoint || "https://api.dingtalk.com",
    autoReconnect: false,
    keepAlive: false,
  } as any);

  // socket 访问辅助函数（DWClient.socket 是私有属性）
  const getSocket = () => (client as any).socket;

  // ============ 连接状态管理 ============

  let lastSocketAvailableTime = Date.now();
  let connectionEstablishedTime = Date.now();
  let isReconnecting = false;
  let reconnectAttempts = 0;
  let keepAliveTimer: NodeJS.Timeout | null = null;
  let isStopped = false;
  let activeMessageProcessing = false;
  let messageProcessingKeepAliveTimer: NodeJS.Timeout | null = null;

  function markMessageProcessingStart() {
    activeMessageProcessing = true;
    lastSocketAvailableTime = Date.now();

    if (messageProcessingKeepAliveTimer) {
      clearInterval(messageProcessingKeepAliveTimer);
    }

    messageProcessingKeepAliveTimer = setInterval(() => {
      if (activeMessageProcessing) {
        lastSocketAvailableTime = Date.now();
        logger.debug(`消息处理中，更新 socket 可用时间`);
      }
    }, 30 * 1000);

    logger.debug(`消息处理开始，启动活跃标记定时器`);
  }

  function markMessageProcessingEnd() {
    activeMessageProcessing = false;

    if (messageProcessingKeepAliveTimer) {
      clearInterval(messageProcessingKeepAliveTimer);
      messageProcessingKeepAliveTimer = null;
    }

    lastSocketAvailableTime = Date.now();
    logger.debug(`消息处理结束，清理活跃标记定时器`);
  }

  function calculateBackoffDelay(attempt: number): number {
    const exponentialDelay = BASE_BACKOFF_DELAY * Math.pow(2, attempt);
    const jitter = Math.random() * 1000;
    return Math.min(exponentialDelay + jitter, MAX_BACKOFF_DELAY);
  }

  async function doReconnect(immediate = false) {
    if (isReconnecting || isStopped) {
      logger.debug(`正在重连中或已停止，跳过`);
      return;
    }

    isReconnecting = true;

    if (!immediate && reconnectAttempts > 0) {
      const delay = calculateBackoffDelay(reconnectAttempts);
      logger.info(`等待 ${Math.round(delay / 1000)} 秒后重连 (尝试 ${reconnectAttempts + 1})`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    try {
      if (getSocket()?.readyState === 1 || getSocket()?.readyState === 3) {
        await client.disconnect();
        logger.info(`已断开旧连接`);
      }

      await client.connect();

      const connectionEstablished = await new Promise<boolean>((resolve) => {
        const timeout = setTimeout(() => {
          resolve(false);
        }, 10_000);

        if (getSocket()?.readyState === 1) {
          clearTimeout(timeout);
          resolve(true);
          return;
        }

        const onOpen = () => {
          clearTimeout(timeout);
          getSocket()?.removeListener("open", onOpen);
          getSocket()?.removeListener("error", onError);
          resolve(true);
        };

        const onError = (err: any) => {
          clearTimeout(timeout);
          getSocket()?.removeListener("open", onOpen);
          getSocket()?.removeListener("error", onError);
          logger.warn(`连接建立失败: ${err.message}`);
          resolve(false);
        };

        getSocket()?.once("open", onOpen);
        getSocket()?.once("error", onError);
      });

      if (!connectionEstablished) {
        throw new Error(`连接建立超时或失败`);
      }

      lastSocketAvailableTime = Date.now();
      connectionEstablishedTime = Date.now();
      reconnectAttempts = 0;

      onStatusChange?.({ connected: true, lastConnectedAt: Date.now() });
      logger.info(`重连成功 (socket 状态=${getSocket()?.readyState})`);
    } catch (err: any) {
      reconnectAttempts++;
      logger.error(`重连失败：${err.message} (尝试 ${reconnectAttempts})`);
      throw err;
    } finally {
      isReconnecting = false;
    }
  }

  function setupPongListener() {
    getSocket()?.on("pong", () => {
      lastSocketAvailableTime = Date.now();
      logger.debug(`收到 PONG 响应`);
    });
  }

  function setupMessageListener() {
    getSocket()?.on("message", (data: any) => {
      try {
        const msg = JSON.parse(data);
        if (msg.type === "SYSTEM" && msg.headers?.topic === "disconnect") {
          if (!isStopped && !isReconnecting) {
            doReconnect(true).catch((err) => {
              logger.error(`重连失败：${err.message}`);
            });
          }
        }
      } catch {
        // 忽略解析错误
      }
    });
  }

  function setupCloseListener() {
    getSocket()?.on("close", (code, reason) => {
      logger.info(`WebSocket close: code=${code}, reason=${reason || "未知"}, isStopped=${isStopped}`);
      onStatusChange?.({ connected: false });

      if (isStopped) {
        return;
      }

      setTimeout(() => {
        doReconnect(true).catch((err) => {
          logger.error(`重连失败：${err.message}`);
        });
      }, 0);
    });
  }

  function startKeepAlive(): () => void {
    logger.debug(`启动 keepAlive 定时器，间隔=${HEARTBEAT_INTERVAL / 1000}秒`);

    keepAliveTimer = setInterval(async () => {
      if (isStopped) {
        if (keepAliveTimer) clearInterval(keepAliveTimer);
        return;
      }

      try {
        const elapsed = Date.now() - lastSocketAvailableTime;

        if (elapsed > TIMEOUT_THRESHOLD) {
          logger.info(`超时检测：已 ${Math.round(elapsed / 1000)} 秒未确认 socket 可用，触发重连...`);
          await doReconnect();
          return;
        }

        const socketState = getSocket()?.readyState;
        const timeSinceConnection = Date.now() - connectionEstablishedTime;
        logger.debug(
          `心跳检测：socket 状态=${socketState}, elapsed=${Math.round(elapsed / 1000)}s`
        );

        if (socketState !== 1) {
          if (timeSinceConnection < 15_000) {
            logger.debug(`连接建立中，跳过状态检查`);
            return;
          }

          logger.info(`心跳检测：socket 状态=${socketState}，触发重连...`);
          await doReconnect(true);
          return;
        }

        try {
          getSocket()?.ping();
          lastSocketAvailableTime = Date.now();
          logger.debug(`发送 PING 心跳成功`);
        } catch (err: any) {
          logger.warn(`发送 PING 失败：${err.message}`);
        }
      } catch (err: any) {
        logger.error(`keepAlive 检测失败：${err.message}`);
      }
    }, HEARTBEAT_INTERVAL);

    logger.debug(`keepAlive 定时器已启动`);

    return () => {
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      keepAliveTimer = null;
      logger.debug(`keepAlive 定时器已清理`);
    };
  }

  function stop() {
    isStopped = true;

    if (keepAliveTimer) clearInterval(keepAliveTimer);
    keepAliveTimer = null;

    if (messageProcessingKeepAliveTimer) {
      clearInterval(messageProcessingKeepAliveTimer);
      messageProcessingKeepAliveTimer = null;
    }

    if (getSocket()) {
      getSocket().removeAllListeners();
    }

    logger.debug(`Connection 已停止`);
  }

  setupPongListener();
  setupMessageListener();
  setupCloseListener();

  return new Promise<void>(async (resolve, reject) => {
    if (abortSignal) {
      const onAbort = async () => {
        logger.info(`Abort signal received, stopping...`);
        stop();
        try {
          if (getSocket() && getSocket().readyState === 1) {
            await client.disconnect();
          }
        } catch (err: any) {
          logger.warn(`断开连接时出错：${err.message}`);
        }
        resolve();
      };
      abortSignal.addEventListener("abort", onAbort, { once: true });
    }

    let receivedCount = 0;
    let processedCount = 0;
    let lastMessageTime = Date.now();

    const statsInterval = setInterval(() => {
      const now = Date.now();
      const timeSinceLastMessage = Math.round((now - lastMessageTime) / 1000);
      logger.info(
        `统计：收到=${receivedCount}, 处理=${processedCount}, ` +
          `丢失=${receivedCount - processedCount}, 距上次消息=${timeSinceLastMessage}s`
      );
    }, 60000);

    client.registerCallbackListener(TOPIC_ROBOT, async (res: any) => {
      receivedCount++;
      lastMessageTime = Date.now();

      onStatusChange?.({ lastInboundAt: Date.now() });

      const messageId = res.headers?.messageId;
      const timestamp = new Date().toISOString();

      logger.info(`\n========== 收到新消息 ==========`);
      logger.info(`时间：${timestamp}`);
      logger.info(`MessageId: ${messageId || "N/A"}`);
      logger.info(`Headers: ${JSON.stringify(res.headers || {})}`);
      logger.info(`Data 长度：${res.data?.length || 0} 字符`);

      // 立即确认回调
      if (messageId) {
        client.socketCallBackResponse(messageId, { success: true });
        logger.info(`已立即确认回调：messageId=${messageId}`);
      } else {
        logger.warn(`警告：消息没有 messageId`);
      }

      // 协议层去重
      if (messageId && checkAndMarkKaeloDingtalkMessage(accountId, messageId, undefined)) {
        processedCount++;
        logger.warn(`检测到重复消息（协议层），跳过处理：messageId=${messageId}`);
        logger.info(`========== 消息处理结束（重复） ==========\n`);
        return;
      }

      markMessageProcessingStart();

      try {
        let data;
        try {
          data = JSON.parse(res.data);
        } catch (parseError: any) {
          logger.error("Failed to parse response data as JSON:", {
            error: parseError instanceof Error ? parseError.message : String(parseError),
            rawData: typeof res.data === "string" ? res.data.substring(0, 500) : res.data,
          });
          throw new Error(`Invalid JSON response from DingTalk API.`);
        }

        logger.info(`\n----- 消息详情 -----`);
        logger.info(`消息类型：${data.msgtype || "unknown"}`);
        logger.info(
          `会话类型：${data.conversationType === "1" ? "DM (单聊)" : data.conversationType === "2" ? "Group (群聊)" : data.conversationType}`
        );
        logger.info(`发送者：${data.senderNick || "unknown"} (${data.senderStaffId || data.senderId || "unknown"})`);
        logger.info(`会话 ID: ${data.conversationId || "N/A"}`);
        logger.info(`消息 ID: ${data.msgId || "N/A"}`);
        logger.info(`----- 消息详情结束 -----\n`);

        logger.info(`开始处理消息...`);

        await messageHandler({
          accountId,
          config: account.config,
          data,
          sessionWebhook: data.sessionWebhook,
          runtime,
          log,
          cfg: clawdbotConfig,
        });

        processedCount++;
        logger.info(`消息处理完成 (${processedCount}/${receivedCount})`);
        logger.info(`========== 消息处理结束（成功） ==========\n`);
      } catch (error: any) {
        processedCount++;
        const errorMsg = `处理消息异常 (${processedCount}/${receivedCount}): ${error?.message || "未知错误"}`;
        logger.error(errorMsg);
        logger.error(`错误堆栈:\n${error?.stack || "无堆栈信息"}`);
        logger.info(`========== 消息处理结束（失败） ==========\n`);
      } finally {
        markMessageProcessingEnd();
      }
    });

    const cleanup = () => {
      clearInterval(statsInterval);
      stop();
    };

    try {
      await client.connect();
      logger.info(`Connected to KaeloLab DingTalk Stream successfully`);
      logger.info(`PID: ${process.pid}`);
      logger.info(`自定义 keepAlive: true (10 秒心跳), 指数退避重连`);

      onStatusChange?.({ connected: true, lastConnectedAt: Date.now() });

      const cleanupKeepAlive = startKeepAlive();

      const enhancedCleanup = () => {
        cleanupKeepAlive();
        clearInterval(statsInterval);
        stop();
      };

      process.once("exit", enhancedCleanup);
      process.once("SIGINT", enhancedCleanup);
      process.once("SIGTERM", enhancedCleanup);
    } catch (error: any) {
      cleanup();

      logger.info(`连接失败，错误详情：`);
      logger.info(`  - error.message: ${error.message}`);

      if (error.response?.status === 400 || error.message?.includes("400")) {
        reject(new Error(`[KaeloDingTalk][${accountId}] Bad Request (400)`));
        return;
      }

      if (error.response?.status === 401 || error.message?.includes("401")) {
        reject(new Error(`[KaeloDingTalk][${accountId}] Authentication failed (401)`));
        return;
      }

      reject(new Error(`[KaeloDingTalk][${accountId}] Failed to connect: ${error.message}`));
      return;
    }

    client.on("error", (err: Error) => {
      logger.error(`Connection error: ${err.message}`);
    });

    client.on("reconnect", () => {
      logger.info(`SDK reconnecting...`);
    });

    client.on("reconnected", () => {
      logger.info(`SDK reconnected successfully`);
    });
  });
}

export function resolveReactionSyntheticEvent(event: any): KaeloDingtalkReactionCreatedEvent | null {
  void event;
  return null;
}

