/**
 * KaeloLab DingTalk 日志工具
 */

/**
 * 创建日志记录器
 */
export function createLogger(debug: boolean = false, prefix: string = "KaeloDingTalk") {
  const formatMessage = (level: string, ...args: any[]): string => {
    const timestamp = new Date().toISOString();
    const formattedArgs = args.map(arg => {
      if (typeof arg === "object") {
        try {
          return JSON.stringify(arg, null, 2);
        } catch {
          return String(arg);
        }
      }
      return String(arg);
    });
    return `[${timestamp}][${prefix}][${level}] ${formattedArgs.join(" ")}`;
  };

  return {
    info: (...args: any[]) => {
      console.log(formatMessage("INFO", ...args));
    },
    error: (...args: any[]) => {
      console.error(formatMessage("ERROR", ...args));
    },
    warn: (...args: any[]) => {
      console.warn(formatMessage("WARN", ...args));
    },
    debug: (...args: any[]) => {
      if (debug) {
        console.log(formatMessage("DEBUG", ...args));
      }
    },
  };
}

/**
 * 从配置创建日志记录器
 */
export function createLoggerFromConfig(config: { debug?: boolean } = {}, prefix: string = "KaeloDingTalk") {
  return createLogger(config.debug ?? false, prefix);
}

