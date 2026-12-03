import type { Settings } from '../core/types';
import { LlmError, httpError, readSse, wrapNetworkError, type GenRequest } from './base';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const NAME = 'Gemini';

export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

/** 把「Gemini 4 Argon」「models/gemini-4-neon」这类写法规范成接口要的模型 ID */
export function normalizeGeminiModel(raw: string): string {
  const s = raw.trim().replace(/^models\//i, '').toLowerCase().replace(/[\s_]+/g, '-');
  return s || 'gemini-3.8-flash';
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}
interface GeminiChunk {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

export function geminiBody(req: GenRequest, json: boolean) {
  return {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: {
      temperature: req.temperature,
      ...(json ? { responseMimeType: 'application/json' } : {}),
    },
  };
}

/** 从一个响应块里取出文本（跳过思考内容） */
export function geminiChunkText(chunk: GeminiChunk): string {
  if (chunk.error?.message) throw new LlmError('server', `${NAME} 返回错误：${chunk.error.message}`);
  if (chunk.promptFeedback?.blockReason) throw new LlmError('blocked', `${NAME} 拒绝了这次请求（${chunk.promptFeedback.blockReason}）。请换一种说法再试。`);
  const parts = chunk.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');
}

function headers(settings: Settings) {
  return { 'Content-Type': 'application/json', 'x-goog-api-key': settings.gemini.key.trim() };
}

function modelPath(settings: Settings) {
  return `${BASE}/${encodeURIComponent(normalizeGeminiModel(settings.gemini.model))}`;
}

export async function geminiStream(settings: Settings, req: GenRequest): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${modelPath(settings)}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: headers(settings),
      body: JSON.stringify(geminiBody(req, false)),
      signal: req.signal,
    });
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (!res.ok) throw await httpError(res, NAME);
  let full = '';
  let finish = '';
  try {
    await readSse(res, (data) => {
      let chunk: GeminiChunk;
      try {
        chunk = JSON.parse(data);
      } catch {
        return;
      }
      const text = geminiChunkText(chunk);
      finish = chunk.candidates?.[0]?.finishReason ?? finish;
      if (text) {
        full += text;
        req.onDelta?.(text);
      }
    });
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (!full.trim()) {
    if (/SAFETY|PROHIBITED|BLOCK/i.test(finish)) throw new LlmError('blocked', `${NAME} 因安全策略没有返回内容，请换一种说法再试。`);
    throw new LlmError('empty', `${NAME} 返回了空内容${finish ? `（${finish}）` : ''}`);
  }
  return full;
}

export async function geminiOnce(settings: Settings, req: GenRequest, json = true): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${modelPath(settings)}:generateContent`, {
      method: 'POST',
      headers: headers(settings),
      body: JSON.stringify(geminiBody(req, json)),
      signal: req.signal,
    });
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  if (!res.ok) throw await httpError(res, NAME);
  let data: GeminiChunk;
  try {
    data = await res.json();
  } catch (e) {
    throw wrapNetworkError(e, NAME);
  }
  const text = geminiChunkText(data);
  if (!text.trim()) throw new LlmError('empty', `${NAME} 返回了空内容`);
  req.onDelta?.(text);
  return text;
}
