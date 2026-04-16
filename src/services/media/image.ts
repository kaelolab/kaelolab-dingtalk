/**
 * KaeloLab DingTalk 图片处理
 */

import type { KaeloDingtalkConfig } from "../../types/index.ts";
import { uploadMedia, fileExists, getFileExtension, isFileSizeExceeded } from "./common.ts";
import { SUPPORTED_IMAGE_FORMATS, MAX_MEDIA_SIZE_MB } from "../../utils/constants.ts";

/**
 * 处理图片文件
 */
export async function processImage(
  imagePath: string,
  config: KaeloDingtalkConfig,
  oapiToken: string,
  log?: any
): Promise<{ mediaId: string } | null> {
  // 检查文件是否存在
  if (!fileExists(imagePath)) {
    log?.error?.(`[KaeloDingTalk] 图片文件不存在：${imagePath}`);
    return null;
  }

  // 检查文件格式
  const ext = getFileExtension(imagePath);
  if (!SUPPORTED_IMAGE_FORMATS.includes(ext as any)) {
    log?.error?.(
      `[KaeloDingTalk] 不支持的图片格式：${ext}，支持：${SUPPORTED_IMAGE_FORMATS.join(", ")}`
    );
    return null;
  }

  // 检查文件大小
  const maxMb = config.mediaMaxMb ?? MAX_MEDIA_SIZE_MB;
  if (isFileSizeExceeded(imagePath, maxMb)) {
    log?.error?.(`[KaeloDingTalk] 图片文件超过大小限制：${maxMb}MB`);
    return null;
  }

  // 上传图片
  return uploadMedia(config, imagePath, "image", log);
}

/**
 * 处理本地图片路径（Markdown 格式）
 */
export async function processLocalImages(
  text: string,
  oapiToken: string,
  log?: any
): Promise<string> {
  // 匹配 Markdown 图片语法 ![alt](path)
  const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
  let result = text;
  let match;

  while ((match = imageRegex.exec(text)) !== null) {
    const [fullMatch, alt, imagePath] = match;

    // 检查是否是本地路径
    if (
      imagePath.startsWith("file://") ||
      imagePath.startsWith("/") ||
      imagePath.startsWith("./") ||
      imagePath.startsWith("../") ||
      /^[A-Za-z]:/.test(imagePath)
    ) {
      const localPath = imagePath.replace(/^file:\/\//, "");

      // 这里只做标记，实际上传在后续处理
      log?.debug?.(`[KaeloDingTalk] 检测到本地图片：${localPath}`);
    }
  }

  return result;
}

