/**
 * KaeloLab DingTalk HTTP 客户端配置
 */

import axios, { type AxiosInstance } from "axios";

/** 钉钉新版 API 专用 HTTP 客户端（30 秒超时） */
export const kaeloDingtalkHttp: AxiosInstance = axios.create({
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

/** 钉钉 OAPI 专用 HTTP 客户端（60 秒超时） */
export const kaeloDingtalkOapiHttp: AxiosInstance = axios.create({
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
  },
});

/** 文件上传专用 HTTP 客户端（120 秒超时） */
export const kaeloDingtalkUploadHttp: AxiosInstance = axios.create({
  timeout: 120000,
  maxContentLength: Infinity,
  maxBodyLength: Infinity,
});

// 兼容旧名称导出
export const dingtalkHttp = kaeloDingtalkHttp;
export const dingtalkOapiHttp = kaeloDingtalkOapiHttp;
export const dingtalkUploadHttp = kaeloDingtalkUploadHttp;

