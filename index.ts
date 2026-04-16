/**
 * KaeloLab DingTalk
 * 
 * 钉钉企业内部机器人插件，使用 Stream 模式连接，支持 AI Card 流式响应。
 * 
 * @author Kaelo Team
 * @version 2.0.6
 */

import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { kaeloPlugin } from "./src/channel.ts";
import { setKaeloRuntime } from "./src/runtime.ts";
import { registerGatewayMethods } from "./src/gateway-methods.ts";

export default function register(api: OpenClawPluginApi) {
  // 设置运行时
  setKaeloRuntime(api.runtime);
  
  // 注册 Channel 插件
  api.registerChannel({ plugin: kaeloPlugin });
  
  // 注册 Gateway Methods
  registerGatewayMethods(api);
}

