/**
 * KaeloLab DingTalk Gateway Methods 注册
 */

import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { resolveKaeloDingtalkAccount } from "./config/accounts.ts";
import { KaeloDingtalkDocsClient } from "./docs.ts";
import { sendProactive } from "./services/messaging.ts";

// 类型定义
interface SendToUserParams {
  userId?: string;
  userIds?: string[];
  content: string;
  msgType?: string;
  title?: string;
  useAICard?: boolean;
  fallbackToNormal?: boolean;
  accountId?: string;
}

interface SendToGroupParams {
  openConversationId: string;
  content: string;
  msgType?: string;
  title?: string;
  useAICard?: boolean;
  fallbackToNormal?: boolean;
  accountId?: string;
}

interface DocsParams {
  spaceId?: string;
  docId?: string;
  nodeId?: string;
  title?: string;
  content?: string;
  keyword?: string;
  parentId?: string;
  operatorId?: string;
  accountId?: string;
}

/**
 * 注册所有 Gateway Methods
 */
export function registerGatewayMethods(api: OpenClawPluginApi) {
  const log = api.logger;

  // ============ 消息发送类 ============

  /**
   * 主动发送单聊消息
   */
  api.registerGatewayMethod("kaelolab-dingtalk.sendToUser", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as SendToUserParams;
      const { userId, userIds, content, msgType, title, useAICard, fallbackToNormal, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      const targetUserIds = userIds || (userId ? [userId] : []);
      if (targetUserIds.length === 0) {
        return respond(false, { error: "userId or userIds is required" });
      }

      if (!content) {
        return respond(false, { error: "content is required" });
      }

      const target = targetUserIds.length === 1
        ? { userId: targetUserIds[0] }
        : { userIds: targetUserIds };

      const result = await sendProactive(account.config, target, content, {
        title,
        log,
        useAICard: useAICard !== false,
        fallbackToNormal: fallbackToNormal !== false,
      });

      respond(result.ok, result);
    } catch (err: any) {
      log?.error?.(`[Gateway][sendToUser] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  /**
   * 主动发送群聊消息
   */
  api.registerGatewayMethod("kaelolab-dingtalk.sendToGroup", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as SendToGroupParams;
      const { openConversationId, content, msgType, title, useAICard, fallbackToNormal, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!openConversationId) {
        return respond(false, { error: "openConversationId is required" });
      }

      if (!content) {
        return respond(false, { error: "content is required" });
      }

      const result = await sendProactive(account.config, { openConversationId }, content, {
        title,
        log,
        useAICard: useAICard !== false,
        fallbackToNormal: fallbackToNormal !== false,
      });

      respond(result.ok, result);
    } catch (err: any) {
      log?.error?.(`[Gateway][sendToGroup] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  /**
   * 统一发送接口
   */
  api.registerGatewayMethod("kaelolab-dingtalk.send", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as { target?: string; content?: string; message?: string; msgType?: string; title?: string; useAICard?: boolean; fallbackToNormal?: boolean; accountId?: string };
      const { target, content, message, msgType, title, useAICard, fallbackToNormal, accountId } = p;
      const actualContent = content || message;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      log?.info?.(`[Gateway][send] 收到请求: target=${target}, contentLen=${actualContent?.length}`);

      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!target) {
        return respond(false, { error: "target is required (format: user:<userId> or group:<openConversationId>)" });
      }

      if (!actualContent) {
        return respond(false, { error: "content is required" });
      }

      const targetStr = String(target);
      let sendTarget: { userId: string } | { userIds: string[] } | { openConversationId: string };

      if (targetStr.startsWith("user:")) {
        sendTarget = { userId: targetStr.slice(5) };
      } else if (targetStr.startsWith("group:")) {
        sendTarget = { openConversationId: targetStr.slice(6) };
      } else {
        sendTarget = { userId: targetStr };
      }

      const result = await sendProactive(account.config, sendTarget, actualContent, {
        title,
        log,
        useAICard: useAICard !== false,
        fallbackToNormal: fallbackToNormal !== false,
      });

      respond(result.ok, result);
    } catch (err: any) {
      log?.error?.(`[Gateway][send] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  // ============ 文档操作类 ============

  api.registerGatewayMethod("kaelolab-dingtalk.docs.read", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as DocsParams;
      const { docId, operatorId, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });

      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!docId) {
        return respond(false, { error: "docId is required" });
      }

      const client = new KaeloDingtalkDocsClient(account.config, log);
      const content = await client.readDoc(docId, operatorId);

      if (content !== null) {
        respond(true, { content });
      } else {
        respond(false, { error: "Failed to read document" });
      }
    } catch (err: any) {
      log?.error?.(`[Gateway][docs.read] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  api.registerGatewayMethod("kaelolab-dingtalk.docs.create", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as DocsParams;
      const { spaceId, title, content, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });

      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!spaceId || !title) {
        return respond(false, { error: "spaceId and title are required" });
      }

      const client = new KaeloDingtalkDocsClient(account.config, log);
      const doc = await client.createDoc(spaceId, title, content);

      if (doc) {
        respond(true, doc);
      } else {
        respond(false, { error: "Failed to create document" });
      }
    } catch (err: any) {
      log?.error?.(`[Gateway][docs.create] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  api.registerGatewayMethod("kaelolab-dingtalk.docs.append", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as DocsParams;
      const { docId, content, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });

      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!docId || !content) {
        return respond(false, { error: "docId and content are required" });
      }

      const client = new KaeloDingtalkDocsClient(account.config, log);
      const ok = await client.appendToDoc(docId, content);

      respond(ok, ok ? { success: true } : { error: "Failed to append to document" });
    } catch (err: any) {
      log?.error?.(`[Gateway][docs.append] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  api.registerGatewayMethod("kaelolab-dingtalk.docs.search", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as DocsParams;
      const { keyword, spaceId, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });

      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!keyword) {
        return respond(false, { error: "keyword is required" });
      }

      const client = new KaeloDingtalkDocsClient(account.config, log);
      const docs = await client.searchDocs(keyword, spaceId);

      respond(true, { docs });
    } catch (err: any) {
      log?.error?.(`[Gateway][docs.search] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  api.registerGatewayMethod("kaelolab-dingtalk.docs.list", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const p = params as DocsParams;
      const { spaceId, parentId, accountId } = p;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });

      if (!account.config?.clientId) {
        return respond(false, { error: "KaeloLab DingTalk not configured" });
      }

      if (!spaceId) {
        return respond(false, { error: "spaceId is required" });
      }

      const client = new KaeloDingtalkDocsClient(account.config, log);
      const docs = await client.listDocs(spaceId, parentId);

      respond(true, { docs });
    } catch (err: any) {
      log?.error?.(`[Gateway][docs.list] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  // ============ 状态检查类 ============

  api.registerGatewayMethod("kaelolab-dingtalk.status", async ({ context, params, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const accountId = (params as any)?.accountId as string | undefined;
      const account = resolveKaeloDingtalkAccount({ cfg, accountId });
      const hasClientId = !!account.config?.clientId;
      const hasClientSecret = !!account.config?.clientSecret;

      respond(true, {
        configured: hasClientId && hasClientSecret,
        enabled: account.enabled,
        accountId: account.accountId,
        clientId: hasClientId ? String(account.config!.clientId).substring(0, 8) + "..." : undefined,
      });
    } catch (err: any) {
      log?.error?.(`[Gateway][status] 错误: ${err.message}`);
      respond(false, { error: err.message });
    }
  });

  api.registerGatewayMethod("kaelolab-dingtalk.probe", async ({ context, respond }) => {
    const { loadConfig } = await import("openclaw/plugin-sdk/config-runtime");
    const cfg = loadConfig();
    try {
      const account = resolveKaeloDingtalkAccount({ cfg });

      if (!account.config?.clientId || !account.config?.clientSecret) {
        return respond(false, { error: "Not configured" });
      }

      const { getAccessToken } = await import("./utils/token.ts");
      await getAccessToken(account.config);

      respond(true, { ok: true, details: { clientId: account.config.clientId } });
    } catch (err: any) {
      log?.error?.(`[Gateway][probe] 错误: ${err.message}`);
      respond(false, { ok: false, error: err.message });
    }
  });
}

