/**
 * KaeloLab DingTalk 密钥输入 Schema
 */

import { z } from "zod";

/**
 * SecretInput 引用 Schema
 */
const SecretInputRefSchema = z.object({
  source: z.enum(["env", "file", "exec"]),
  provider: z.string().min(1),
  id: z.string().min(1),
});

/**
 * SecretInput Schema（字符串或引用）
 */
export function buildSecretInputSchema() {
  return z.union([
    z.string(),
    SecretInputRefSchema,
  ]);
}

/**
 * 检查是否已配置 SecretInput
 */
export function hasConfiguredSecretInput(value: unknown): boolean {
  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  if (value && typeof value === "object") {
    const ref = value as { source?: string; id?: string };
    if (ref.source === "env") {
      return typeof process.env[ref.id ?? ""] === "string" && 
             (process.env[ref.id ?? ""] ?? "").trim().length > 0;
    }
    return true;
  }

  return false;
}

