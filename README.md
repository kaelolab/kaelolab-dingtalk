# kaelolab

钉钉企业内部机器人 OpenClaw Gateway 插件，使用 Stream 模式连接，支持 AI Card 流式响应。

## 功能特性

- ✅ AI Card 流式响应（打字机效果）
- ✅ 多轮对话会话管理
- ✅ 多账号支持和多 Agent 路由
- ✅ 富媒体消息处理（图片/视频/音频/文件）
- ✅ 钉钉文档 API 集成
- ✅ 主动消息推送能力
- ✅ 消息去重机制
- ✅ 心跳检测和自动重连

## 安装

```bash
openclaw plugins install @kaelolab/kaelolab-dingtalk
```

或通过本地源码安装：

```bash
git clone https://github.com/kaelolab/kaelolab-dingtalk.git
cd kaelolab-dingtalk
npm install
openclaw plugins install -l .
```

## 配置

编辑 OpenClaw 配置文件（`~/.openclaw/openclaw.json`）：

```json
{
  "channels": {
    "kaelolab": {
      "enabled": true,
      "clientId": "your_client_id",
      "clientSecret": "your_client_secret"
    }
  }
}
```

## 使用

1. 在钉钉开放平台创建企业内部应用
2. 获取 Client ID 和 Client Secret
3. 配置到 OpenClaw
4. 重启 OpenClaw Gateway

```bash
openclaw gateway restart
```

## 项目结构

```
kaelolab/
├── index.ts              # 插件入口
├── src/
│   ├── channel.ts        # Channel 插件定义
│   ├── connection.ts     # WebSocket 连接管理
│   ├── message-handler.ts # 消息处理
│   ├── services/         # 消息服务
│   ├── utils/            # 工具函数
│   └── types/            # 类型定义
├── kaelolab.plugin.json  # 插件配置
├── package.json          # 依赖配置
└── tsconfig.json         # TypeScript 配置
```

## 许可证

MIT License

