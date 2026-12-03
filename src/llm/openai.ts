import type { Settings } from '../core/types';
import { LlmError, httpError, readSse, wrapNetworkError, type GenRequest } from './base';

const NAME = 'OpenAI 兼容接口';

export function openaiUrl(baseUrl: string): string {
  const base = (baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  return /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`;
}

export function openaiBody(settings: Settings, req: GenRequest, stream: boolean) {
  return {
    model: settings.openai.model.trim(),
    messages: [{ role: 'system', content: req.system }, ...req.messages.map((m) => ({ role: m.role, content: m.content }))],
    temperature: req.temperature,
    stream,
  };
}

function headers(settings: Settings): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = settings.openai.key.trim();
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

/** 解析一条 SSE data，返回增量文本；遇到 [DONE] 返回 null */
export function openaiDelta(data: string): string | null {
  if (data === '[DONE]') return null;
  try {
    const j = JSON.parse(data);
    if (j.error) throw new LlmError('server', `${NAME} 返回错误：${j.error.message ?? JSON.stringify(j.error).slice(0, 160)}`);
    const c = j.choices?.[0];
    const text = c?.delta?.content ?? c?.message?.content ?? '';
    return typeof text === 'string' ? text : '';
  } catch (e) {
    if (e instanceof LlmError) throw e;
    return '';
  }
}

export async function openaiStream(settings: Settings, req: GenRequest): Promise<string> {
  let res: Response;
  try {
    res = await fetch(openaiUrl(settings.openai.baseUrl), {
      method: 'POST',
      headers: headers(settings),
      body: JSON.stringify(openaiBody(settings, req, true)),
      signal: req.signal,
    });
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (!res.ok) throw await httpError(res, NAME);
  let full = '';
  let done = false;
  try {
    await readSse(res, (data) => {
      if (done) return;
      const delta = openaiDelta(data);
      if (delta === null) {
        done = true;
        return;
      }
      if (delta) {
        full += delta;
        req.onDelta?.(delta);
      }
    });
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (!full.trim()) throw new LlmError('empty', `${NAME} 返回了空内容`);
  return full;
}

export async function openaiOnce(settings: Settings, req: GenRequest): Promise<string> {
  let res: Response;
  try {
    res = await fetch(openaiUrl(settings.openai.baseUrl), {
      method: 'POST',
      headers: headers(settings),
      body: JSON.stringify(openaiBody(settings, req, false)),
      signal: req.signal,
    });
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (!res.ok) throw await httpError(res, NAME);
  let text = '';
  try {
    const j = await res.json();
    text = j.choices?.[0]?.message?.content ?? '';
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (typeof text !== 'string' || !text.trim()) throw new LlmError('empty', `${NAME} 返回了空内容`);
  req.onDelta?.(text);
  return text;
}
