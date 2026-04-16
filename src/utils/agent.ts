/**
 * KaeloLab DingTalk Agent 工具
 */

import * as path from "path";
import * as os from "os";

/**
 * 解析 Agent 工作空间目录
 */
export function resolveAgentWorkspaceDir(params: {
  cfg: any;
  agentId?: string;
}): string {
  const { cfg, agentId } = params;

  // 优先使用配置中的 workspace
  if (agentId && cfg.agents?.list) {
    const agent = cfg.agents.list.find((a: any) => a.id === agentId);
    if (agent?.workspace) {
      return expandPath(agent.workspace);
    }
  }

  // 使用默认工作空间
  const defaultWorkspace = cfg.workspace ?? path.join(os.homedir(), ".kaelo", "workspace");
  return expandPath(defaultWorkspace);
}

/**
 * 展开路径中的 ~ 和环境变量
 */
function expandPath(p: string): string {
  let expanded = p;

  // 展开 ~ 为 home 目录
  if (expanded.startsWith("~")) {
    expanded = path.join(os.homedir(), expanded.slice(1));
  }

  // 展开环境变量
  expanded = expanded.replace(/\$\{(\w+)\}/g, (_, name) => process.env[name] ?? "");
  expanded = expanded.replace(/\$(\w+)/g, (_, name) => process.env[name] ?? "");

  return path.resolve(expanded);
}

