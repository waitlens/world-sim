import type { Settings } from '../core/types';
import { demoStream, type DemoInput } from '../demo';
import { LlmError, isAbort, type GenRequest } from './base';
import { geminiOnce, geminiStream } from './gemini';
import { openaiOnce, openaiStream } from './openai';

export { LlmError, isAbort } from './base';
export type { GenRequest } from './base';

export const PROVIDER_NAMES: Record<Settings['provider'], string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI 兼容',
  demo: '演示模式（离线）',
};

/** 当前设置是否缺少必要的密钥 */
export function missingKey(settings: Settings): boolean {
  if (settings.provider === 'gemini') return !settings.gemini.key.trim();
  if (settings.provider === 'openai') return !settings.openai.key.trim() && /api\.openai\.com/.test(settings.openai.baseUrl);
  return false;
}

function shouldFallback(e: unknown): boolean {
  if (isAbort(e)) return false;
  return e instanceof LlmError && (e.kind === 'network' || e.kind === 'server' || e.kind === 'empty');
}

/**
 * 生成一回合的 GM 回复（原始文本）。优先流式；流式失败（网络 / 服务端 / 空响应）时退回一次非流式请求。
 * demo：演示模式所需的上下文。
 */
export async function generate(settings: Settings, req: GenRequest, demo: DemoInput): Promise<string> {
  if (settings.provider === 'demo') {
    return demoStream(demo, { delay: settings.demoDelay, signal: req.signal, onDelta: (c) => req.onDelta?.(c) });
  }
  if (missingKey(settings)) throw new LlmError('config', '尚未填写 API 密钥。请打开设置填写密钥，或切换到演示模式。');
  if (settings.provider === 'openai' && !settings.openai.model.trim()) throw new LlmError('config', '尚未填写模型名称，请在设置中填写。');
  const stream = settings.provider === 'gemini' ? geminiStream : openaiStream;
  const once = settings.provider === 'gemini' ? geminiOnce : openaiOnce;
  let streamed = false;
  try {
    return await stream(settings, {
      ...req,
      onDelta: (c) => {
        streamed = true;
        req.onDelta?.(c);
      },
    });
  } catch (e) {
    // 已经输出过部分内容则不重试，避免界面上的文字倒退
    if (streamed || !shouldFallback(e)) throw e;
    return once(settings, req);
  }
}

/** 测试连接：发一个极小的请求，成功返回模型回复的片段 */
export async function testConnection(settings: Settings, signal?: AbortSignal): Promise<string> {
  if (settings.provider === 'demo') return '演示模式无需联网，随时可用。';
  if (missingKey(settings)) throw new LlmError('config', '请先填写 API 密钥。');
  const req: GenRequest = {
    system: '你是连接测试助手。',
    messages: [{ role: 'user', content: '请只回复两个字母：OK' }],
    temperature: 0,
    signal,
  };
  const text = settings.provider === 'gemini' ? await geminiOnce(settings, req, false) : await openaiOnce(settings, req);
  return text.trim().slice(0, 40);
}
