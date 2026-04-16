/**
 * KaeloLab DingTalk 视频处理
 */

import type { KaeloDingtalkConfig } from "../../types/index.ts";
import {
  uploadMedia,
  fileExists,
  getFileExtension,
  isFileSizeExceeded,
  getVideoDuration,
} from "./common.ts";
import { SUPPORTED_VIDEO_FORMATS, MAX_MEDIA_SIZE_MB } from "../../utils/constants.ts";
import type { AICardTarget } from "../messaging/card.ts";

/**
 * 处理视频标记
 */
export async function processVideoMarkers(
  text: string,
  sessionWebhook: string,
  config: KaeloDingtalkConfig,
  oapiToken: string,
  log?: any,
  useProactiveApi: boolean = false,
  target?: AICardTarget
): Promise<string> {
  const videoRegex = /\[DINGTALK_VIDEO\]\{"path":"([^"]+)"\}\[\/DINGTALK_VIDEO\]/g;
  let result = text;
  let match;

  while ((match = videoRegex.exec(text)) !== null) {
    const [fullMatch, videoPath] = match;

    try {
      // 检查文件是否存在
      if (!fileExists(videoPath)) {
        log?.error?.(`[KaeloDingTalk] 视频文件不存在：${videoPath}`);
        result = result.replace(fullMatch, `⚠️ 视频文件不存在：${videoPath}`);
        continue;
      }

      // 检查文件格式
      const ext = getFileExtension(videoPath);
      if (!SUPPORTED_VIDEO_FORMATS.includes(ext as any)) {
        log?.error?.(
          `[KaeloDingTalk] 不支持的视频格式：${ext}，支持：${SUPPORTED_VIDEO_FORMATS.join(", ")}`
        );
        result = result.replace(
          fullMatch,
          `⚠️ 不支持的视频格式：${ext}`
        );
        continue;
      }

      // 检查文件大小
      const maxMb = config.mediaMaxMb ?? MAX_MEDIA_SIZE_MB;
      if (isFileSizeExceeded(videoPath, maxMb)) {
        log?.error?.(`[KaeloDingTalk] 视频文件超过大小限制：${maxMb}MB`);
        result = result.replace(
          fullMatch,
          `⚠️ 视频文件超过大小限制（${maxMb}MB）`
        );
        continue;
      }

      // 上传视频
      const uploadResult = await uploadMedia(config, videoPath, "video", log);
      if (!uploadResult) {
        result = result.replace(fullMatch, `⚠️ 视频上传失败`);
        continue;
      }

      // 获取视频时长
      const duration = await getVideoDuration(videoPath, log);

      // 视频已上传，移除标记
      result = result.replace(fullMatch, "");
      log?.info?.(`[KaeloDingTalk] 视频处理完成：${videoPath}`);
    } catch (err: any) {
      log?.error?.(`[KaeloDingTalk] 视频处理失败：${err.message}`);
      result = result.replace(fullMatch, `⚠️ 视频处理失败：${err.message}`);
    }
  }

  return result;
}

