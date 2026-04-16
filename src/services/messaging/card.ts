/**
 * KaeloLab DingTalk AI Card 流式响应模块
 */

import type { KaeloDingtalkConfig } from "../../types/index.ts";
import { DINGTALK_API, getAccessToken } from "../../utils/token.ts";
import { kaeloDingtalkHttp } from "../../utils/http-client.ts";
import { AI_CARD_TEMPLATE_ID, AICardStatus } from "../../utils/constants.ts";

// ============ 类型导出 ============

export interface AICardInstance {
  cardInstanceId: string;
  accessToken: string;
  tokenExpireTime: number;
  inputingStarted: boolean;
}

export type AICardTarget =
  | { type: "user"; userId: string }
  | { type: "group"; openConversationId: string };

// ============ Markdown 格式修正 ============

/**
 * 确保 Markdown 表格前有空行
 */
function ensureTableBlankLines(text: string): string {
  const lines = text.split("\n");
  const result: string[] = [];

  const tableDividerRegex = /^\s*\|?\s*:?-+:?\s*(\|?\s*:?-+:?\s*)+\|?\s*$/;
  const tableRowRegex = /^\s*\|?.*\|.*\|?\s*$/;

  const isDivider = (line: string) =>
    line &&
    typeof line === "string" &&
    line.includes("|") &&
    tableDividerRegex.test(line);

  for (let i = 0; i < lines.length; i++) {
    const currentLine = lines[i];
    const nextLine = lines[i + 1] ?? "";

    if (
      tableRowRegex.test(currentLine) &&
      isDivider(nextLine) &&
      i > 0 &&
      lines[i - 1].trim() !== "" &&
      !tableRowRegex.test(lines[i - 1])
    ) {
      result.push("");
    }

    result.push(currentLine);
  }
  return result.join("\n");
}

// ============ AI Card 创建 ============

/**
 * 构建卡片投放请求体
 */
export function buildDeliverBody(
  cardInstanceId: string,
  target: AICardTarget,
  robotCode: string,
): any {
  const base = { outTrackId: cardInstanceId, userIdType: 1 };

  if (target.type === "group") {
    return {
      ...base,
      openSpaceId: `dtv1.card//IM_GROUP.${target.openConversationId}`,
      imGroupOpenDeliverModel: {
        robotCode,
      },
    };
  }

  return {
    ...base,
    openSpaceId: `dtv1.card//IM_ROBOT.${target.userId}`,
    imRobotOpenDeliverModel: {
      spaceType: "IM_ROBOT",
      robotCode,
      extension: {
        dynamicSummary: "true",
      },
    },
  };
}

/**
 * 创建 AI Card
 */
export async function createAICardForTarget(
  config: KaeloDingtalkConfig,
  target: AICardTarget,
  log?: any,
): Promise<AICardInstance | null> {
  const targetDesc =
    target.type === "group"
      ? `群聊 ${target.openConversationId}`
      : `用户 ${target.userId}`;

  try {
    const token = await getAccessToken(config);
    const cardInstanceId = `card_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    log?.info?.(
      `[KaeloDingTalk][AICard] 开始创建卡片：${targetDesc}, outTrackId=${cardInstanceId}`
    );

    // 1. 创建卡片实例
    const createBody = {
      cardTemplateId: AI_CARD_TEMPLATE_ID,
      outTrackId: cardInstanceId,
      cardData: {
        cardParamMap: {
          config: JSON.stringify({ autoLayout: true }),
        },
      },
      callbackType: "STREAM",
      imGroupOpenSpaceModel: { supportForward: true },
      imRobotOpenSpaceModel: { supportForward: true },
    };

    const createResp = await kaeloDingtalkHttp.post(
      `${DINGTALK_API}/v1.0/card/instances`,
      createBody,
      {
        headers: {
          "x-acs-dingtalk-access-token": token,
          "Content-Type": "application/json",
        },
      }
    );

    log?.info?.(`[KaeloDingTalk][AICard] 卡片实例创建成功`);

    // 2. 投放卡片
    const deliverBody = buildDeliverBody(cardInstanceId, target, String(config.clientId));

    const deliverResp = await kaeloDingtalkHttp.post(
      `${DINGTALK_API}/v1.0/card/instances/deliver`,
      deliverBody,
      {
        headers: {
          "x-acs-dingtalk-access-token": token,
          "Content-Type": "application/json",
        },
      }
    );

    log?.info?.(`[KaeloDingTalk][AICard] 卡片投放成功`);

    return {
      cardInstanceId,
      accessToken: token,
      tokenExpireTime: Date.now() + 2 * 60 * 60 * 1000, // 2 小时
      inputingStarted: false,
    };
  } catch (err: any) {
    log?.error?.(
      `[KaeloDingTalk][AICard] 创建失败：${err.message}`
    );
    return null;
  }
}

/**
 * 流式更新 AI Card
 */
export async function streamAICard(
  card: AICardInstance,
  content: string,
  finished: boolean,
  config: KaeloDingtalkConfig,
  log?: any,
): Promise<void> {
  if (!card.cardInstanceId) return;

  try {
    const token = card.accessToken || (await getAccessToken(config));
    const status = finished ? AICardStatus.FINISHED : AICardStatus.INPUTING;

    // 处理 Markdown 表格
    const processedContent = ensureTableBlankLines(content);

    const updateBody = {
      outTrackId: card.cardInstanceId,
      cardData: {
        cardParamMap: {
          text: processedContent,
          status,
          config: JSON.stringify({ autoLayout: true }),
        },
      },
    };

    await kaeloDingtalkHttp.post(
      `${DINGTALK_API}/v1.0/card/instances`,
      updateBody,
      {
        headers: {
          "x-acs-dingtalk-access-token": token,
          "Content-Type": "application/json",
        },
      }
    );

    card.inputingStarted = true;
    log?.debug?.(`[KaeloDingTalk][AICard] 更新成功，status=${status}`);
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk][AICard] 更新失败：${err.message}`);
    throw err;
  }
}

/**
 * 完成 AI Card
 */
export async function finishAICard(
  card: AICardInstance,
  content: string,
  config: KaeloDingtalkConfig,
  log?: any,
): Promise<void> {
  await streamAICard(card, content, true, config, log);
  log?.info?.(`[KaeloDingTalk][AICard] 卡片完成`);
}

