import type { ChatMessage, Session, Turn, WorldDef } from './types';
import { composeSystemPrompt } from './prompt';

export interface ContextOptions {
  /** 原样发送的最近回合数 */
  historyLimit: number;
  /** 未折叠回合超过 historyLimit + foldEvery 时触发折叠 */
  foldEvery: number;
  /** 未折叠历史的字符预算，超出也会触发折叠 */
  charBudget: number;
  /** 摘要的最大字符数 */
  summaryMax: number;
}

export const DEFAULT_CONTEXT: ContextOptions = {
  historyLimit: 8,
  foldEvery: 10,
  charBudget: 12000,
  summaryMax: 2400,
};

function turnChars(t: Turn): number {
  return t.action.length + t.narrative.length + t.dialogue.reduce((n, d) => n + d.text.length + d.speaker.length, 0);
}

/** 把一个回合压缩成一行摘要 */
export function turnDigest(t: Turn): string {
  const body = t.log && t.log.trim() ? t.log.trim() : t.narrative.replace(/\s+/g, ' ').slice(0, 48) + (t.narrative.length > 48 ? '…' : '');
  return t.index === 0 ? `开场：${body}` : `第${t.index}回合：${body}`;
}

/**
 * 需要时把较早的回合折叠进滚动摘要（本地拼接 log 行，对所有提供商都可靠）。
 * 纯函数：返回新的 summary 与 foldedUpTo。
 */
export function foldSummary(
  session: Pick<Session, 'turns' | 'summary' | 'foldedUpTo'>,
  opts: ContextOptions = DEFAULT_CONTEXT,
): { summary: string; foldedUpTo: number; folded: boolean } {
  const { turns } = session;
  const unfolded = turns.length - session.foldedUpTo;
  const chars = turns.slice(session.foldedUpTo).reduce((n, t) => n + turnChars(t), 0);
  const overCount = unfolded >= opts.historyLimit + opts.foldEvery;
  const overChars = chars > opts.charBudget && unfolded > opts.historyLimit;
  if (!overCount && !overChars) return { summary: session.summary, foldedUpTo: session.foldedUpTo, folded: false };

  const target = Math.max(session.foldedUpTo, turns.length - opts.historyLimit);
  const lines = turns.slice(session.foldedUpTo, target).map(turnDigest);
  let summary = [session.summary, ...lines].filter(Boolean).join('\n');
  if (summary.length > opts.summaryMax) {
    // 丢弃最早的若干行，保留最近的
    const kept: string[] = [];
    let len = 0;
    for (const line of summary.split('\n').reverse()) {
      if (len + line.length + 1 > opts.summaryMax - 12) break;
      kept.unshift(line);
      len += line.length + 1;
    }
    summary = ['（更早的经历从略）', ...kept].join('\n');
  }
  return { summary, foldedUpTo: target, folded: true };
}

function compactState(session: Session, world: WorldDef): string {
  const { state } = session;
  const rel: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(state.relationships)) rel[k] = v.note ? `${v.value}（${v.note}）` : v.value;
  const obj: Record<string, unknown> = { 日期: state.date, 属性: state.stats };
  if (Object.keys(rel).length) obj.关系 = rel;
  if (Object.keys(state.flags).length) obj.标记 = state.flags;
  if (state.provinces && world.map) {
    const byOwner: Record<string, string[]> = {};
    for (const r of world.map.regions) {
      const o = state.provinces[r.id] ?? r.owner;
      (byOwner[o] ||= []).push(r.id);
    }
    obj.地区归属 = byOwner;
  }
  return JSON.stringify(obj);
}

function mapLegend(world: WorldDef): string {
  if (!world.map) return '';
  const owners = world.map.owners.map((o) => `${o.id}=${o.name}`).join('，');
  const regions = world.map.regions.map((r) => `${r.id}=${r.name}`).join('，');
  return `\n\n【地图】势力 ID：${owners}。\n地区 ID：${regions}。\n领土变化请写入 state.provinces，例如 {"PLW": "GER"}。`;
}

function assistantContent(t: Turn): string {
  const obj: Record<string, unknown> = { narrative: t.narrative };
  if (t.dialogue.length) obj.dialogue = t.dialogue;
  obj.choices = t.choices;
  if (t.log) obj.state = { log: t.log };
  if (t.gameOver) obj.gameOver = true;
  return JSON.stringify(obj);
}

export interface BuiltContext {
  system: string;
  messages: ChatMessage[];
}

/**
 * 构造发送给模型的上下文：系统提示 + 最近 N 回合原文 +（在最后一条用户消息里）当前状态、前情提要与玩家行动。
 * 消息严格 user / assistant 交替，且以 user 开头（Gemini 的要求）。
 */
export function buildContext(world: WorldDef, session: Session, action: string, opts: ContextOptions = DEFAULT_CONTEXT): BuiltContext {
  const system = composeSystemPrompt(world.systemPrompt(session.setup)) + mapLegend(world);
  const start = Math.max(session.foldedUpTo, session.turns.length - opts.historyLimit, 0);
  const recent = session.turns.slice(start);
  const messages: ChatMessage[] = [];
  for (const t of recent) {
    messages.push({ role: 'user', content: t.index === 0 ? '【游戏开始】请给出开场。' : `【玩家行动】${t.action}` });
    messages.push({ role: 'assistant', content: assistantContent(t) });
  }
  const omitted = start - session.foldedUpTo;
  const summaryParts = [session.summary];
  if (omitted > 0) summaryParts.push(...session.turns.slice(session.foldedUpTo, start).map(turnDigest));
  const summary = summaryParts.filter(Boolean).join('\n');
  const tail = [
    `【当前状态】${compactState(session, world)}`,
    summary ? `【前情提要】\n${summary}` : '',
    `【回合】第 ${session.turns.length} 回合${world.turnUnit ? `（每回合约${world.turnUnit}）` : ''}`,
    `【玩家行动】${action}`,
    '请严格按输出协议只回复一个 JSON 对象。',
  ]
    .filter(Boolean)
    .join('\n\n');
  messages.push({ role: 'user', content: tail });
  return { system, messages };
}
