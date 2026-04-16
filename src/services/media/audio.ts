/**
 * KaeloLab DingTalk 音频处理
 */

import type { KaeloDingtalkConfig } from "../../types/index.ts";
import {
  uploadMedia,
  fileExists,
  getFileExtension,
  isFileSizeExceeded,
  getAudioDuration,
} from "./common.ts";
import { SUPPORTED_AUDIO_FORMATS, MAX_MEDIA_SIZE_MB } from "../../utils/constants.ts";
import type { AICardTarget } from "../messaging/card.ts";

/**
 * 处理音频标记
 */
export async function processAudioMarkers(
  text: string,
  sessionWebhook: string,
  config: KaeloDingtalkConfig,
  oapiToken: string,
  log?: any,
  useProactiveApi: boolean = false,
  target?: AICardTarget
): Promise<string> {
  const audioRegex = /\[DINGTALK_AUDIO\]\{"path":"([^"]+)"\}\[\/DINGTALK_AUDIO\]/g;
  let result = text;
  let match;

  while ((match = audioRegex.exec(text)) !== null) {
    const [fullMatch, audioPath] = match;

    try {
      // 检查文件是否存在
      if (!fileExists(audioPath)) {
        log?.error?.(`[KaeloDingTalk] 音频文件不存在：${audioPath}`);
        result = result.replace(fullMatch, `⚠️ 音频文件不存在：${audioPath}`);
        continue;
      }

      // 检查文件格式
      const ext = getFileExtension(audioPath);
      if (!SUPPORTED_AUDIO_FORMATS.includes(ext as any)) {
        log?.error?.(
          `[KaeloDingTalk] 不支持的音频格式：${ext}，支持：${SUPPORTED_AUDIO_FORMATS.join(", ")}`
        );
        result = result.replace(
          fullMatch,
          `⚠️ 不支持的音频格式：${ext}`
        );
        continue;
      }

      // 检查文件大小
      const maxMb = config.mediaMaxMb ?? MAX_MEDIA_SIZE_MB;
      if (isFileSizeExceeded(audioPath, maxMb)) {
        log?.error?.(`[KaeloDingTalk] 音频文件超过大小限制：${maxMb}MB`);
        result = result.replace(
          fullMatch,
          `⚠️ 音频文件超过大小限制（${maxMb}MB）`
        );
        continue;
      }

      // 上传音频
      const uploadResult = await uploadMedia(config, audioPath, "voice", log);
      if (!uploadResult) {
        result = result.replace(fullMatch, `⚠️ 音频上传失败`);
        continue;
      }

      // 获取音频时长
      const duration = await getAudioDuration(audioPath, log);

      // 音频已上传，移除标记
      result = result.replace(fullMatch, "");
      log?.info?.(`[KaeloDingTalk] 音频处理完成：${audioPath}`);
    } catch (err: any) {
      log?.error?.(`[KaeloDingTalk] 音频处理失败：${err.message}`);
      result = result.replace(fullMatch, `⚠️ 音频处理失败：${err.message}`);
    }
  }

  return result;
}

