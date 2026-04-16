/**
 * KaeloLab DingTalk 消息服务导出
 */

export * from "./send.ts";
export * from "./card.ts";

// 兼容旧实现的导出
export {
  sendMessage,
  sendProactive,
  sendToUser,
  sendToGroup,
} from "../messaging.ts";

// 别名导出
export const sendTextToKaeloDingTalk = async (...args: Parameters<typeof import("../messaging.ts").sendMessage>) => {
  const { sendMessage } = await import("../messaging.ts");
  return sendMessage(...args);
};

export const sendMediaToKaeloDingTalk = async (...args: any[]) => {
  // 简化实现
  return { ok: false, error: "sendMediaToKaeloDingTalk not implemented" };
};

