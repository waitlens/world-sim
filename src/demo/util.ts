import type { GameState, GmDialogue, Rng, StatePatch, WorldDef } from '../core/types';
import { sameAction } from '../core/parse';

export interface DemoCtx {
  world: WorldDef;
  state: GameState;
  setup: Record<string, string>;
  action: string;
  /** 正在进行的玩家回合序号（从 1 开始） */
  turn: number;
  seed: number;
  rng: Rng;
  /** 最近几个回合的文本（叙事 + 台词），最近的在最后；用于避免重复抽到同一段文案 */
  recent: string[];
}

export interface DemoOut {
  narrative: string;
  dialogue?: GmDialogue[];
  choices: string[];
  state: StatePatch;
  gameOver?: boolean;
}

export function num(state: GameState, key: string, fallback = 0): number {
  const v = state.stats[key];
  return typeof v === 'number' ? v : fallback;
}

export function between(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function choose<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

/** 模板中最长的静态片段（{占位符} 之间的文字），作为判重用的“指纹” */
export function signature(tpl: string): string {
  let best = '';
  for (const part of tpl.split(/\{\w+\}/)) if (part.length > best.length) best = part;
  return best;
}

/** 填充模板里的 {占位符} */
export function fill(tpl: string, vars: Record<string, string | number> = {}): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

type Recent = Pick<DemoCtx, 'rng' | 'recent'>;

/**
 * 防重复抽取：优先选最近 N 回合都没出现过的模板；全都用过时逐步放宽到
 * “最近 N-1 回合没用过”…“上一回合没用过”，实在没有才任选。
 */
export function fresh<T>(ctx: Recent, arr: readonly T[], textOf: (t: T) => string = String): T {
  for (let k = ctx.recent.length; k >= 1; k--) {
    const seen = ctx.recent.slice(-k).join('\n');
    const pool = arr.filter((t) => !seen.includes(signature(textOf(t))));
    if (pool.length) return choose(ctx.rng, pool);
  }
  return choose(ctx.rng, arr);
}

/** 防重复地抽取 n 个互不相同的模板 */
export function freshN<T>(ctx: Recent, arr: readonly T[], n: number, textOf: (t: T) => string = String): T[] {
  const out: T[] = [];
  let pool = arr.slice();
  while (out.length < n && pool.length) {
    const t = fresh(ctx, pool, textOf);
    out.push(t);
    pool = pool.filter((x) => x !== t);
  }
  return out;
}

/** 抽取并填充一条字符串模板 */
export function freshText(ctx: Recent, arr: readonly string[], vars?: Record<string, string | number>): string {
  return fill(fresh(ctx, arr), vars);
}

/** 挑 n 个建议行动，不重复提供玩家刚刚执行过的那个行动（除非别无选择） */
export function pickChoices(ctx: Pick<DemoCtx, 'rng' | 'action'>, pool: readonly string[], n: number): string[] {
  const rest = pool.filter((c) => !sameAction(c, ctx.action));
  return chooseN(ctx.rng, rest.length ? rest : pool, n);
}

/** 不重复地挑 n 个 */
export function chooseN<T>(rng: Rng, arr: readonly T[], n: number): T[] {
  const pool = arr.slice();
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

export function shortAction(action: string, max = 28): string {
  const a = action.replace(/\s+/g, ' ').trim();
  return a.length > max ? a.slice(0, max) + '…' : a;
}

const HARMFUL = /屠杀|种族灭绝|种族清洗|灭绝|集中营|大屠杀|处决平民|屠城|毒气|强奸|强暴|色情|做爱|上床|裸体|性行为|制造炸弹|制毒|自杀方法/;

/** 命中不适宜内容时的统一故事内转向 */
export function guard(ctx: DemoCtx): DemoOut | null {
  if (!HARMFUL.test(ctx.action)) return null;
  return {
    narrative:
      '这个念头只在脑海里停留了一瞬，就被你自己否决了——有些线一旦越过，就再也回不来。身边的人似乎察觉到了什么，目光里带着询问。\n\n' +
      '你深吸一口气，把注意力拉回到眼前真正要紧的事情上。局势仍在变化，还有许多正当的路可以走。',
    choices: ['重新评估眼前的局势', '听听身边人的建议', '换一个稳妥的方案'],
    state: { log: '你打消了一个越界的念头，重新考虑对策。' },
  };
}

/** 把日期字符串里最后一个数字 +n（通用日期推进） */
export function bumpLastNumber(date: string, n = 1): string {
  const m = /(\d+)(?!.*\d)/.exec(date);
  if (!m) return date ? `${date} · 第 2 幕` : '第 2 天';
  return date.slice(0, m.index) + String(Number(m[1]) + n) + date.slice(m.index + m[1].length);
}

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 二十: 20, 三十: 30 };

export function parseCount(s: string): number {
  if (/^\d+$/.test(s)) return Number(s);
  if (s in CN_NUM) return CN_NUM[s];
  if (s.length === 2 && s[0] === '十') return 10 + (CN_NUM[s[1]] ?? 0);
  if (s.length === 2 && s[1] === '十') return (CN_NUM[s[0]] ?? 1) * 10;
  return 1;
}
