/**
 * KaeloLab DingTalk 运行时 API 访问
 */

import type { RuntimeEnv } from "openclaw/plugin-sdk";

let kaeloRuntime: RuntimeEnv | null = null;

/**
 * 设置运行时
 */
export function setKaeloRuntime(runtime: RuntimeEnv): void {
  kaeloRuntime = runtime;
}

/**
 * 获取运行时
 */
export function getKaeloRuntime(): RuntimeEnv {
  if (!kaeloRuntime) {
    throw new Error("Kaelo runtime not initialized. Call setKaeloRuntime first.");
  }
  return kaeloRuntime;
}

/**
 * 获取钉钉运行时（兼容旧名称）
 */
export function getDingtalkRuntime(): RuntimeEnv {
  return getKaeloRuntime();
}

