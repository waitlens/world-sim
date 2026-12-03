import type { GameState, WorldDef } from '../core/types';
import { hashSeed, makeRng } from '../core/rng';
import { guard, type DemoCtx, type DemoOut } from './util';
import { demoLife } from './life';
import { demoWw2 } from './ww2';
import { demoSchool } from './school';
import { demoBusiness } from './business';
import { demoGeneric } from './generic';

export interface DemoInput {
  world: WorldDef;
  state: GameState;
  setup: Record<string, string>;
  action: string;
  turn: number;
  seed: number;
  /** 最近几个回合的文本（叙事 + 台词），用于防重复 */
  recent?: string[];
}

const SCRIPTS: Record<string, (ctx: DemoCtx) => DemoOut> = {
  life: demoLife,
  ww2: demoWw2,
  school: demoSchool,
  business: demoBusiness,
};

/** 演示模式主持人：给定同样的种子、回合与行动，输出完全确定 */
export function demoRespond(input: DemoInput): DemoOut {
  const rng = makeRng(hashSeed(input.seed, input.turn, input.action));
  const ctx: DemoCtx = { ...input, rng, recent: input.recent ?? [] };
  const blocked = guard(ctx);
  if (blocked) return blocked;
  const script = SCRIPTS[input.world.id] ?? demoGeneric;
  return script(ctx);
}

/** 序列化为协议 JSON（与真实模型的输出格式一致，偶尔带代码围栏以覆盖解析路径） */
export function demoJson(input: DemoInput): string {
  const out = demoRespond(input);
  const obj = {
    narrative: out.narrative,
    dialogue: out.dialogue ?? [],
    choices: out.choices,
    state: out.state,
    gameOver: !!out.gameOver,
  };
  const json = JSON.stringify(obj);
  return input.turn % 3 === 0 ? '```json\n' + json + '\n```' : json;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** 模拟流式输出：按小块吐出文本，delay 为 0 时一次性给出 */
export async function demoStream(input: DemoInput, opts: { delay: number; signal?: AbortSignal; onDelta: (chunk: string) => void }): Promise<string> {
  const text = demoJson(input);
  if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (opts.delay <= 0) {
    opts.onDelta(text);
    await Promise.resolve();
    return text;
  }
  await sleep(Math.min(400, opts.delay * 8), opts.signal);
  const size = 6;
  for (let i = 0; i < text.length; i += size) {
    opts.onDelta(text.slice(i, i + size));
    await sleep(opts.delay, opts.signal);
  }
  return text;
}
