/**
 * KaeloLab DingTalk 文档 API 客户端
 */

import type { KaeloDingtalkConfig } from './types/index.ts';
import { getAccessToken, KAELO_DINGTALK_API } from './utils/index.ts';
import { dingtalkHttp } from './utils/http-client.ts';

export interface DocInfo {
  docId: string;
  title: string;
  docType: string;
  creatorId?: string;
  updatedAt?: string;
}

interface DocBlock {
  blockId: string;
  blockType: string;
  text?: string;
  children?: DocBlock[];
}

export class KaeloDingtalkDocsClient {
  private config: KaeloDingtalkConfig;
  private log?: any;

  constructor(config: KaeloDingtalkConfig, log?: any) {
    this.config = config;
    this.log = log;
  }

  private async getHeaders(): Promise<Record<string, string>> {
    const token = await getAccessToken(this.config);
    return {
      'x-acs-dingtalk-access-token': token,
      'Content-Type': 'application/json',
    };
  }

  async getDocInfo(spaceId: string, docId: string): Promise<DocInfo | null> {
    try {
      const headers = await this.getHeaders();
      this.log?.info?.(`[KaeloDingTalk][Docs] 获取文档信息: spaceId=${spaceId}, docId=${docId}`);

      const resp = await dingtalkHttp.get(
        `${KAELO_DINGTALK_API}/v1.0/doc/spaces/${spaceId}/docs/${docId}`,
        { headers, timeout: 10_000 },
      );

      const data = resp.data;
      return {
        docId: data.docId || docId,
        title: data.title || '',
        docType: data.docType || 'unknown',
        creatorId: data.creatorId,
        updatedAt: data.updatedAt,
      };
    } catch (err: any) {
      this.log?.error?.(`[KaeloDingTalk][Docs] 获取文档信息失败: ${err.message}`);
      return null;
    }
  }

  async readDoc(nodeId: string, operatorId?: string): Promise<string | null> {
    try {
      const headers = await this.getHeaders();
      if (!operatorId) {
        this.log?.error?.('[KaeloDingTalk][Docs] readDoc 需要 operatorId');
        return null;
      }

      const resp = await dingtalkHttp.get(
        `${KAELO_DINGTALK_API}/v2.0/wiki/nodes/${nodeId}/content`,
        { headers, params: { operatorId }, timeout: 30_000 },
      );

      const node = resp.data?.node || resp.data;
      const name = node.name || '未知文档';
      const category = node.category || 'unknown';
      const url = node.url || '';
      const workspaceId = node.workspaceId || '';

      return [
        `文档名: ${name}`,
        `类型: ${category}`,
        `URL: ${url}`,
        `工作区: ${workspaceId}`,
      ].join('\n');
    } catch (err: any) {
      this.log?.error?.(`[KaeloDingTalk][Docs] 读取节点失败: ${err.message}`);
      return null;
    }
  }

  private extractTextFromBlocks(blocks: DocBlock[]): string[] {
    const result: string[] = [];
    for (const block of blocks) {
      if (block.text) result.push(block.text);
      if (block.children && block.children.length > 0) {
        result.push(...this.extractTextFromBlocks(block.children));
      }
    }
    return result;
  }

  async appendToDoc(docId: string, content: string, index: number = -1): Promise<boolean> {
    try {
      const headers = await this.getHeaders();
      const body = {
        blockType: 'PARAGRAPH',
        body: { text: content },
        index,
      };

      await dingtalkHttp.post(
        `${KAELO_DINGTALK_API}/v1.0/doc/documents/${docId}/blocks/root/children`,
        body,
        { headers, timeout: 10_000 },
      );

      return true;
    } catch (err: any) {
      this.log?.error?.(`[KaeloDingTalk][Docs] 追加内容失败: ${err.message}`);
      return false;
    }
  }

  async createDoc(spaceId: string, title: string, content?: string): Promise<DocInfo | null> {
    try {
      const headers = await this.getHeaders();
      const body: any = {
        spaceId,
        parentDentryId: '',
        name: title,
        docType: 'alidoc',
      };

      const resp = await dingtalkHttp.post(
        `${KAELO_DINGTALK_API}/v1.0/doc/spaces/${spaceId}/docs`,
        body,
        { headers, timeout: 10_000 },
      );

      const data = resp.data;
      const docInfo: DocInfo = {
        docId: data.docId || data.dentryUuid || '',
        title: title,
        docType: data.docType || 'alidoc',
      };

      if (content && docInfo.docId) {
        await this.appendToDoc(docInfo.docId, content);
      }

      return docInfo;
    } catch (err: any) {
      this.log?.error?.(`[KaeloDingTalk][Docs] 创建文档失败: ${err.message}`);
      return null;
    }
  }

  async searchDocs(keyword: string, spaceId?: string): Promise<DocInfo[]> {
    try {
      const headers = await this.getHeaders();
      const body: any = { keyword, maxResults: 20 };
      if (spaceId) body.spaceId = spaceId;

      const resp = await dingtalkHttp.post(
        `${KAELO_DINGTALK_API}/v1.0/doc/docs/search`,
        body,
        { headers, timeout: 10_000 },
      );

      const items = resp.data?.items || [];
      return items.map((item: any) => ({
        docId: item.docId || item.dentryUuid || '',
        title: item.name || item.title || '',
        docType: item.docType || 'unknown',
        creatorId: item.creatorId,
        updatedAt: item.updatedAt,
      }));
    } catch (err: any) {
      this.log?.error?.(`[KaeloDingTalk][Docs] 搜索文档失败: ${err.message}`);
      return [];
    }
  }

  async listDocs(spaceId: string, parentId?: string): Promise<DocInfo[]> {
    try {
      const headers = await this.getHeaders();
      const params: any = { maxResults: 50 };
      if (parentId) params.parentDentryId = parentId;

      const resp = await dingtalkHttp.get(
        `${KAELO_DINGTALK_API}/v1.0/doc/spaces/${spaceId}/dentries`,
        { headers, params, timeout: 10_000 },
      );

      const items = resp.data?.items || [];
      return items.map((item: any) => ({
        docId: item.dentryUuid || item.docId || '',
        title: item.name || '',
        docType: item.docType || item.dentryType || 'unknown',
        creatorId: item.creatorId,
        updatedAt: item.updatedAt,
      }));
    } catch (err: any) {
      this.log?.error?.(`[KaeloDingTalk][Docs] 列出文档失败: ${err.message}`);
      return [];
    }
  }
}

