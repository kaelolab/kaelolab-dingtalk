/**
 * KaeloLab DingTalk 媒体通用处理
 */

import * as fs from "fs";
import * as path from "path";
import type { KaeloDingtalkConfig } from "../../types/index.ts";
import { getOapiAccessToken } from "../../utils/token.ts";
import { kaeloDingtalkOapiHttp } from "../../utils/http-client.ts";

// ============ 常量 ============

export const FILE_MARKER_PATTERN = /\[DINGTALK_FILE\]\{[^}]+\}\[\/DINGTALK_FILE\]/g;
export const VIDEO_MARKER_PATTERN = /\[DINGTALK_VIDEO\]\{[^}]+\}\[\/DINGTALK_VIDEO\]/g;
export const AUDIO_MARKER_PATTERN = /\[DINGTALK_AUDIO\]\{[^}]+\}\[\/DINGTALK_AUDIO\]/g;

// ============ 媒体上传 ============

/**
 * 上传媒体文件到钉钉
 */
export async function uploadMedia(
  config: KaeloDingtalkConfig,
  filePath: string,
  type: "image" | "voice" | "video" | "file",
  log?: any
): Promise<{ mediaId: string } | null> {
  try {
    const token = await getOapiAccessToken(config);
    if (!token) {
      throw new Error("Failed to get OAPI access token");
    }

    const formData = new FormData();
    const fileBuffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);

    formData.append("media", new Blob([fileBuffer]), fileName);
    formData.append("type", type);

    const resp = await kaeloDingtalkOapiHttp.post(
      `https://oapi.dingtalk.com/media/upload?access_token=${token}`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );

    if (resp.data?.errcode === 0 && resp.data?.media_id) {
      log?.info?.(`[KaeloDingTalk] 媒体上传成功：${fileName}`);
      return { mediaId: resp.data.media_id };
    }

    throw new Error(resp.data?.errmsg || "Upload failed");
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 媒体上传失败：${err.message}`);
    return null;
  }
}

/**
 * 获取视频封面
 */
export async function getVideoCover(
  videoPath: string,
  log?: any
): Promise<Buffer | null> {
  try {
    // 简化实现：返回第一帧
    // 实际应用中可使用 ffmpeg 等工具
    log?.debug?.(`[KaeloDingTalk] 获取视频封面：${videoPath}`);
    return null;
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 获取视频封面失败：${err.message}`);
    return null;
  }
}

/**
 * 获取视频时长
 */
export async function getVideoDuration(
  videoPath: string,
  log?: any
): Promise<number> {
  try {
    // 简化实现：返回默认时长
    // 实际应用中可使用 ffprobe 等工具
    log?.debug?.(`[KaeloDingTalk] 获取视频时长：${videoPath}`);
    return 0;
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 获取视频时长失败：${err.message}`);
    return 0;
  }
}

/**
 * 获取音频时长
 */
export async function getAudioDuration(
  audioPath: string,
  log?: any
): Promise<number> {
  try {
    // 简化实现：返回默认时长
    log?.debug?.(`[KaeloDingTalk] 获取音频时长：${audioPath}`);
    return 0;
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 获取音频时长失败：${err.message}`);
    return 0;
  }
}

// ============ 文件路径处理 ============

/**
 * 检查文件是否存在
 */
export function fileExists(filePath: string): boolean {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

/**
 * 获取文件大小
 */
export function getFileSize(filePath: string): number {
  try {
    const stats = fs.statSync(filePath);
    return stats.size;
  } catch {
    return 0;
  }
}

/**
 * 获取文件扩展名
 */
export function getFileExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase().slice(1);
}

/**
 * 检查文件大小是否超过限制
 */
export function isFileSizeExceeded(filePath: string, maxMb: number): boolean {
  const sizeBytes = getFileSize(filePath);
  const sizeMb = sizeBytes / (1024 * 1024);
  return sizeMb > maxMb;
}

