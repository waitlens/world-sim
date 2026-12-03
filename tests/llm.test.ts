import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LlmError, generate, missingKey, testConnection } from '../src/llm';
import { geminiBody } from '../src/llm/gemini';
import { openaiUrl } from '../src/llm/openai';
import { parseSseText } from '../src/llm/base';
import { playTurn, createSession } from '../src/core/session';
import { DEFAULT_SETTINGS, memoryStore, setStore } from '../src/core/storage';
import type { Settings } from '../src/core/types';
import { schoolWorld } from '../src/worlds/school';

const gemini: Settings = { ...DEFAULT_SETTINGS, provider: 'gemini', gemini: { key: 'k-test', model: 'gemini-3.8-flash' } };
const openai: Settings = { ...DEFAULT_SETTINGS, provider: 'openai', openai: { baseUrl: 'https://llm.example/v1/', key: 'sk-test', model: 'my-model' } };

const REPLY = JSON.stringify({ narrative: '铃声响了。', dialogue: [{ speaker: '周屿', text: '走，打球去！' }], choices: ['去', '不去', '再想想'], state: { inc: { 体能: 3 }, date: '高一上学期 · 9月 第2周', log: '被邀请打球' }, gameOver: false });

/** 把若干字符串片段包装成一个流式 Response（故意在任意字节处切块） */
function streamResponse(text: string, chunkBytes = 7, status = 200): Response {
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkBytes) controller.enqueue(bytes.slice(i, i + chunkBytes));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } });
}

function split(text: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += n) out.push(text.slice(i, i + n));
  return out;
}

const geminiSse = (text: string) =>
  split(text, 9)
    .map((part) => `data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: part }] } }] })}\r\n\r\n`)
    .join('');
const openaiSse = (text: string) =>
  split(text, 9)
    .map((part) => `data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`)
    .join('') + 'data: [DONE]\n\n';

const req = () => ({ system: 'SYS', messages: [{ role: 'user' as const, content: '你好' }], temperature: 0.7 });
const demo = () => {
  const s = createSession(schoolWorld);
  return { world: schoolWorld, state: s.state, setup: s.setup, action: 'x', turn: 1, seed: 1 };
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  setStore(memoryStore());
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('Gemini', () => {
  it('流式请求：正确的地址、请求头与请求体，并拼出完整文本', async () => {
    fetchMock.mockResolvedValueOnce(streamResponse(geminiSse(REPLY)));
    const deltas: string[] = [];
    const out = await generate(gemini, { ...req(), onDelta: (c) => deltas.push(c) }, demo());
    expect(out).toBe(REPLY);
    expect(deltas.join('')).toBe(REPLY);
    expect(deltas.length).toBeGreaterThan(3);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse');
    expect(init.method).toBe('POST');
    expect(init.headers['x-goog-api-key']).toBe('k-test');
    expect(url).not.toContain('k-test');
    const body = JSON.parse(init.body);
    expect(body.systemInstruction.parts[0].text).toBe('SYS');
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: '你好' }] }]);
    expect(body.generationConfig.temperature).toBe(0.7);
  });

  it('assistant 角色映射为 model；非流式回退时要求 JSON', () => {
    const r = { system: 's', temperature: 1, messages: [{ role: 'user' as const, content: 'a' }, { role: 'assistant' as const, content: 'b' }] };
    expect(geminiBody(r, false).contents.map((c) => c.role)).toEqual(['user', 'model']);
    expect(geminiBody(r, false).generationConfig).toEqual({ temperature: 1 });
    expect(geminiBody(r, true).generationConfig).toEqual({ temperature: 1, responseMimeType: 'application/json' });
  });

  it('跳过思考内容（thought parts）', async () => {
    const sse = `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: '让我想想', thought: true }, { text: '正文' }] } }] })}\n\n`;
    fetchMock.mockResolvedValueOnce(streamResponse(sse));
    expect(await generate(gemini, req(), demo())).toBe('正文');
  });

  it('401 / 429 给出中文错误且不重试', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'API key not valid' } }), { status: 400 }));
    await expect(generate(gemini, req(), demo())).rejects.toMatchObject({ kind: 'auth', status: 400 });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'quota exceeded' } }), { status: 429 }));
    const err = await generate(gemini, req(), demo()).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect(err.kind).toBe('quota');
    expect(err.message).toContain('额度');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('流式网络失败时回退到非流式请求', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY }] } }] }), { status: 200 }));
    const deltas: string[] = [];
    expect(await generate(gemini, { ...req(), onDelta: (c) => deltas.push(c) }, demo())).toBe(REPLY);
    expect(fetchMock.mock.calls[1][0]).toContain(':generateContent');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).generationConfig.responseMimeType).toBe('application/json');
    expect(deltas).toEqual([REPLY]);
  });

  it('两次都失败时抛出网络错误', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(generate(gemini, req(), demo())).rejects.toMatchObject({ kind: 'network' });
  });

  it('被安全策略拦截时给出说明', async () => {
    fetchMock.mockResolvedValueOnce(streamResponse(`data: ${JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } })}\n\n`));
    await expect(generate(gemini, req(), demo())).rejects.toMatchObject({ kind: 'blocked' });
  });

  it('中止请求：抛出 abort 且不回退', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new DOMException('Aborted', 'AbortError')));
    await expect(generate(gemini, req(), demo())).rejects.toMatchObject({ kind: 'abort' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('没有密钥时直接报配置错误，不发请求', async () => {
    const noKey = { ...gemini, gemini: { ...gemini.gemini, key: '  ' } };
    expect(missingKey(noKey)).toBe(true);
    await expect(generate(noKey, req(), demo())).rejects.toMatchObject({ kind: 'config' });
    await expect(testConnection(noKey)).rejects.toMatchObject({ kind: 'config' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('OpenAI 兼容', () => {
  it('流式请求：/chat/completions、Bearer 鉴权、stream: true、处理 [DONE]', async () => {
    fetchMock.mockResolvedValueOnce(streamResponse(openaiSse(REPLY) + 'data: {"choices":[{"delta":{"content":"不应出现"}}]}\n\n'));
    const out = await generate(openai, req(), demo());
    expect(out).toBe(REPLY);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://llm.example/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: 'my-model', stream: true, temperature: 0.7 });
    expect(body.messages).toEqual([
      { role: 'system', content: 'SYS' },
      { role: 'user', content: '你好' },
    ]);
  });

  it('Base URL 规范化', () => {
    expect(openaiUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/chat/completions');
    expect(openaiUrl('http://localhost:11434/v1///')).toBe('http://localhost:11434/v1/chat/completions');
    expect(openaiUrl('https://x.dev/v1/chat/completions')).toBe('https://x.dev/v1/chat/completions');
    expect(openaiUrl('')).toBe('https://api.openai.com/v1/chat/completions');
  });

  it('流式返回空内容时回退到非流式', async () => {
    fetchMock.mockResolvedValueOnce(streamResponse('data: [DONE]\n\n'));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: REPLY } }] }), { status: 200 }));
    expect(await generate(openai, req(), demo())).toBe(REPLY);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).stream).toBe(false);
  });

  it('401 报鉴权错误', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Incorrect API key' } }), { status: 401 }));
    await expect(generate(openai, req(), demo())).rejects.toMatchObject({ kind: 'auth', status: 401 });
  });

  it('自建服务（非官方地址）允许不填密钥', () => {
    expect(missingKey({ ...openai, openai: { ...openai.openai, key: '' } })).toBe(false);
    expect(missingKey({ ...openai, openai: { baseUrl: 'https://api.openai.com/v1', key: '', model: 'm' } })).toBe(true);
  });

  it('测试连接返回模型回复片段', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: ' OK ' } }] }), { status: 200 }));
    expect(await testConnection(openai)).toBe('OK');
    expect(await testConnection({ ...DEFAULT_SETTINGS, provider: 'demo' })).toContain('演示模式');
  });
});

describe('端到端：真实提供商的一个回合', () => {
  it('流式回复经解析后落到会话上，流式过程中能提取叙事', async () => {
    fetchMock.mockResolvedValueOnce(streamResponse(geminiSse('```json\n' + REPLY + '\n```'), 5));
    const s0 = createSession(schoolWorld, { name: '江澈' });
    const partial: string[] = [];
    const s1 = await playTurn(s0, schoolWorld, gemini, '和周屿聊天', { onDelta: (_c, full) => partial.push(full) });
    expect(s1.turns).toHaveLength(2);
    expect(s1.turns[1].narrative).toBe('铃声响了。');
    expect(s1.turns[1].dialogue[0].speaker).toBe('周屿');
    expect(s1.turns[1].changes).toEqual(['体能 +3']);
    expect(s1.state.stats.体能).toBe(53);
    expect(s1.state.date).toBe('高一上学期 · 9月 第2周');
    expect(partial.length).toBeGreaterThan(3);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.systemInstruction.parts[0].text).toContain('青藤高中');
    expect(sent.contents[sent.contents.length - 1].parts[0].text).toContain('【玩家行动】和周屿聊天');
  });

  it('请求失败时会话保持不变', async () => {
    fetchMock.mockResolvedValue(new Response('{"error":{"message":"nope"}}', { status: 401 }));
    const s0 = createSession(schoolWorld);
    await expect(playTurn(s0, schoolWorld, gemini, '行动')).rejects.toBeInstanceOf(LlmError);
    expect(s0.turns).toHaveLength(1);
  });

  it('SSE 文本解析忽略注释与空行', () => {
    const got: string[] = [];
    parseSseText(': keep-alive\n\nevent: x\ndata: {"a":1}\n\ndata:\ndata: [DONE]\n', (d) => got.push(d));
    expect(got).toEqual(['{"a":1}', '[DONE]']);
  });
});
