/**
 * KaeloLab DingTalk 媒体服务导出
 */

export * from "./common.ts";
export * from "./image.ts";
export * from "./video.ts";
export * from "./audio.ts";
export * from "./file.ts";
export * from "./chunk-upload.ts";

// 导入所有函数
import { uploadMedia } from "./common.ts";
import { processLocalImages } from "./image.ts";
import { processVideoMarkers } from "./video.ts";
import { processAudioMarkers } from "./audio.ts";
import { uploadAndReplaceFileMarkers } from "./file.ts";
import type { KaeloDingtalkConfig } from "../../types/index.ts";
import type { AICardTarget } from "../messaging/card.ts";

/**
 * 处理裸露的媒体路径
 */
export async function processRawMediaPaths(
  text: string,
  config: KaeloDingtalkConfig,
  oapiToken: string,
  log?: any,
  target?: AICardTarget
): Promise<string> {
  let result = text;

  // 处理 Markdown 图片语法中的本地路径
  result = await processLocalImages(result, oapiToken, log);

  // 这里可以添加更多裸露路径的处理逻辑

  return result;
}

// 兼容旧名称
export const processLocalImagesLegacy = processLocalImages;

