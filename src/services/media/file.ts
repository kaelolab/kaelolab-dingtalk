/**
 * KaeloLab DingTalk 文件处理
 */

import type { KaeloDingtalkConfig } from "../../types/index.ts";
import {
  uploadMedia,
  fileExists,
  getFileExtension,
  isFileSizeExceeded,
} from "./common.ts";
import { MAX_MEDIA_SIZE_MB } from "../../utils/constants.ts";
import type { AICardTarget } from "../messaging/card.ts";

/**
 * 处理文件标记
 */
export async function uploadAndReplaceFileMarkers(
  text: string,
  sessionWebhook: string,
  config: KaeloDingtalkConfig,
  oapiToken: string,
  log?: any,
  useProactiveApi: boolean = false,
  target?: AICardTarget
): Promise<string> {
  const fileRegex =
    /\[DINGTALK_FILE\]\{"path":"([^"]+)","fileName":"([^"]+)","fileType":"([^"]+)"\}\[\/DINGTALK_FILE\]/g;
  let result = text;
  let match;

  while ((match = fileRegex.exec(text)) !== null) {
    const [fullMatch, filePath, fileName, fileType] = match;

    try {
      // 检查文件是否存在
      if (!fileExists(filePath)) {
        log?.error?.(`[KaeloDingTalk] 文件不存在：${filePath}`);
        result = result.replace(fullMatch, `⚠️ 文件不存在：${fileName}`);
        continue;
      }

      // 检查文件大小
      const maxMb = config.mediaMaxMb ?? MAX_MEDIA_SIZE_MB;
      if (isFileSizeExceeded(filePath, maxMb)) {
        log?.error?.(`[KaeloDingTalk] 文件超过大小限制：${maxMb}MB`);
        result = result.replace(
          fullMatch,
          `⚠️ 文件超过大小限制（${maxMb}MB）`
        );
        continue;
      }

      // 上传文件
      const uploadResult = await uploadMedia(config, filePath, "file", log);
      if (!uploadResult) {
        result = result.replace(fullMatch, `⚠️ 文件上传失败`);
        continue;
      }

      // 文件已上传，移除标记
      result = result.replace(fullMatch, "");
      log?.info?.(`[KaeloDingTalk] 文件处理完成：${fileName}`);
    } catch (err: any) {
      log?.error?.(`[KaeloDingTalk] 文件处理失败：${err.message}`);
      result = result.replace(fullMatch, `⚠️ 文件处理失败：${err.message}`);
    }
  }

  return result;
}

