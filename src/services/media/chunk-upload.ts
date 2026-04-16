/**
 * KaeloLab DingTalk 分片上传
 */

import * as fs from "fs";
import type { KaeloDingtalkConfig } from "../../types/index.ts";
import { getOapiAccessToken } from "../../utils/token.ts";
import { kaeloDingtalkOapiHttp } from "../../utils/http-client.ts";

/** 分片大小：4MB */
const CHUNK_SIZE = 4 * 1024 * 1024;

interface ChunkUploadResult {
  mediaId: string;
}

/**
 * 分片上传大文件
 */
export async function chunkUploadFile(
  config: KaeloDingtalkConfig,
  filePath: string,
  type: "image" | "voice" | "video" | "file",
  log?: any
): Promise<ChunkUploadResult | null> {
  try {
    const token = await getOapiAccessToken(config);
    if (!token) {
      throw new Error("Failed to get OAPI access token");
    }

    const stats = fs.statSync(filePath);
    const fileSize = stats.size;
    const fileName = filePath.split("/").pop() || "file";
    const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);

    log?.info?.(
      `[KaeloDingTalk] 开始分片上传：${fileName}, 大小=${(fileSize / 1024 / 1024).toFixed(2)}MB, 分片数=${totalChunks}`
    );

    // 1. 初始化上传
    const initResp = await kaeloDingtalkOapiHttp.post(
      `https://oapi.dingtalk.com/file/upload/init?access_token=${token}`,
      {
        type,
        size: fileSize,
        name: fileName,
      }
    );

    if (initResp.data?.errcode !== 0) {
      throw new Error(initResp.data?.errmsg || "Init upload failed");
    }

    const uploadId = initResp.data.uploadId;
    const storageDriver = initResp.data.storageDriver;
    const storageDriverConfig = initResp.data.storageDriverConfig;

    // 2. 上传分片
    const fileHandle = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(CHUNK_SIZE);

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      const bytesRead = fs.readSync(fileHandle, buffer, 0, CHUNK_SIZE, chunkIndex * CHUNK_SIZE);
      const chunk = buffer.slice(0, bytesRead);

      // 上传分片
      const formData = new FormData();
      formData.append("chunk", new Blob([chunk]), `${fileName}.${chunkIndex}`);
      formData.append("chunkIndex", String(chunkIndex));
      formData.append("uploadId", uploadId);

      await kaeloDingtalkOapiHttp.post(
        `https://oapi.dingtalk.com/file/upload/chunk?access_token=${token}`,
        formData
      );

      log?.debug?.(`[KaeloDingTalk] 分片 ${chunkIndex + 1}/${totalChunks} 上传完成`);
    }

    fs.closeSync(fileHandle);

    // 3. 完成上传
    const completeResp = await kaeloDingtalkOapiHttp.post(
      `https://oapi.dingtalk.com/file/upload/complete?access_token=${token}`,
      {
        uploadId,
        storageDriver,
        storageDriverConfig,
      }
    );

    if (completeResp.data?.errcode !== 0) {
      throw new Error(completeResp.data?.errmsg || "Complete upload failed");
    }

    log?.info?.(`[KaeloDingTalk] 分片上传完成：${fileName}`);

    return {
      mediaId: completeResp.data.mediaId,
    };
  } catch (err: any) {
    log?.error?.(`[KaeloDingTalk] 分片上传失败：${err.message}`);
    return null;
  }
}

/**
 * 检查是否需要分片上传
 */
export function needsChunkUpload(fileSize: number): boolean {
  return fileSize > CHUNK_SIZE;
}

