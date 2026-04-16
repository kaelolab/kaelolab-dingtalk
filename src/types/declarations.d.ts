/**
 * KaeloLab DingTalk 类型声明文件
 */

// 扩展 dingtalk-stream 的 DWClient 类型
declare module "dingtalk-stream" {
  export interface DWClient {
    socket?: {
      readyState: number;
      on(event: string, listener: (...args: any[]) => void): void;
      once(event: string, listener: (...args: any[]) => void): void;
      removeListener(event: string, listener: (...args: any[]) => void): void;
      removeAllListeners(): void;
      ping(): void;
    };
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    registerCallbackListener(topic: string, callback: (res: any) => Promise<void>): void;
    socketCallBackResponse(messageId: string, response: any): void;
    on(event: string, listener: (...args: any[]) => void): void;
  }

  export const TOPIC_ROBOT: string;
}

// pdf-parse 模块声明
declare module "pdf-parse" {
  interface PDFParseResult {
    numpages: number;
    numrender: number;
    info: any;
    metadata: any;
    text: string;
    version: string;
  }

  function pdfParse(dataBuffer: Buffer, options?: any): Promise<PDFParseResult>;
  export default pdfParse;
}

// OpenClaw Plugin SDK 类型声明
declare module "openclaw/plugin-sdk" {
  export interface ClawdbotConfig {
    [key: string]: any;
  }

  export interface RuntimeEnv {
    log?: (...args: any[]) => void;
    error?: (...args: any[]) => void;
    warn?: (...args: any[]) => void;
    debug?: (...args: any[]) => void;
    info?: (...args: any[]) => void;
    [key: string]: any;
  }

  export interface OpenClawPluginApi {
    logger: RuntimeEnv;
    registerGatewayMethod(name: string, handler: (params: any) => Promise<void>): void;
    [key: string]: any;
  }

  export interface ChannelPlugin<T = any> {
    id: string;
    meta?: {
      id: string;
      label: string;
      selectionLabel: string;
      docsPath?: string;
      docsLabel?: string;
      blurb?: string;
      aliases?: string[];
      order?: number;
    };
    configSchema?: any;
    resolveAccount?: (params: { cfg: ClawdbotConfig; accountId?: string }) => T;
    listAccountIds?: (cfg: ClawdbotConfig) => string[];
    resolveDefaultAccountId?: (cfg: ClawdbotConfig) => string;
    onboardingAdapter?: any;
    startProvider?: (params: {
      cfg: ClawdbotConfig;
      account: T;
      runtime?: RuntimeEnv;
      abortSignal?: AbortSignal;
      onStatusChange?: (patch: Record<string, unknown>) => void;
    }) => Promise<void>;
    [key: string]: any;
  }

  export interface SecretInput {
    source?: string;
    id?: string;
    [key: string]: any;
  }

  export interface WizardPrompter {
    prompt: (questions: any) => Promise<any>;
    [key: string]: any;
  }

  export interface OpenClawConfig {
    defaultAgent?: string;
    agents?: {
      list?: Array<{
        id: string;
        name?: string;
        [key: string]: any;
      }>;
    };
    channels?: {
      [channelId: string]: any;
    };
    [key: string]: any;
  }
}

