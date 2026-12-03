import type { ChatMessage } from '../core/types';

export interface GenRequest {
  system: string;
  messages: ChatMessage[];
  temperature: number;
  signal?: AbortSignal;
  onDelta?: (chunk: string) => void;
}

export type LlmErrorKind = 'config' | 'auth' | 'quota' | 'network' | 'server' | 'empty' | 'blocked' | 'abort' | 'request';

export class LlmError extends Error {
  kind: LlmErrorKind;
  status?: number;
  constructor(kind: LlmErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'LlmError';
    this.kind = kind;
    this.status = status;
  }
}

export function isAbort(e: unknown): boolean {
  return (e instanceof LlmError && e.kind === 'abort') || (typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AbortError');
}

/** 把 HTTP 错误响应转成带中文说明的 LlmError */
export async function httpError(res: Response, provider: string): Promise<LlmError> {
  let detail = '';
  try {
    const text = await res.text();
    try {
      const j = JSON.parse(text);
      const err = Array.isArray(j) ? j[0]?.error : j.error;
      detail = typeof err === 'string' ? err : (err?.message ?? '');
    } catch {
      detail = text.slice(0, 200);
    }
  } catch {
    /* 忽略 */
  }
  const tail = detail ? `（${detail.slice(0, 180)}）` : '';
  const s = res.status;
  if (s === 401 || s === 403 || (s === 400 && /api.?key|credential|unauthor/i.test(detail))) return new LlmError('auth', `${provider} 鉴权失败：API 密钥无效或没有权限${tail}`, s);
  if (s === 429) return new LlmError('quota', `${provider} 请求过于频繁或额度已用完，请稍后再试${tail}`, s);
  if (s === 404) return new LlmError('request', `${provider} 找不到该模型或接口地址，请检查模型名称与 Base URL${tail}`, s);
  if (s >= 500) return new LlmError('server', `${provider} 服务暂时不可用（HTTP ${s}）${tail}`, s);
  return new LlmError('request', `${provider} 请求被拒绝（HTTP ${s}）${tail}`, s);
}

export function wrapNetworkError(e: unknown, provider: string): LlmError {
  if (e instanceof LlmError) return e;
  if (isAbort(e)) return new LlmError('abort', '已停止生成');
  const msg = e instanceof Error ? e.message : String(e);
  return new LlmError('network', `无法连接到 ${provider}：${msg || '网络错误'}。请检查网络、代理或跨域设置。`);
}

/** 读取 SSE 流，对每个事件的 data 内容调用 onData */
export async function readSse(res: Response, onData: (data: string) => void): Promise<void> {
  if (!res.body) {
    // 某些环境不支持流式读取：退化为整体读取
    parseSseText(await res.text(), onData);
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? '';
    for (const line of lines) handleLine(line, onData);
  }
  buf += decoder.decode();
  if (buf) handleLine(buf, onData);
}

function handleLine(line: string, onData: (data: string) => void) {
  if (!line.startsWith('data:')) return;
  const data = line.slice(5).trim();
  if (data) onData(data);
}

export function parseSseText(text: string, onData: (data: string) => void) {
  for (const line of text.split(/\r?\n/)) handleLine(line, onData);
}
