import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTEXT, buildContext, foldSummary } from '../src/core/context';
import { commitTurn, createSession, undoTurn, MAX_UNDO } from '../src/core/session';
import { parseGmResponse } from '../src/core/parse';
import type { Session } from '../src/core/types';
import { ww2World } from '../src/worlds/ww2';
import { schoolWorld } from '../src/worlds/school';

function play(session: Session, n: number, world = schoolWorld, textLen = 60): Session {
  let s = session;
  for (let i = 0; i < n; i++) {
    const k = s.turns.length;
    s = commitTurn(s, world, `行动${k}`, parseGmResponse(JSON.stringify({ narrative: `叙事${k}` + '。'.repeat(textLen), choices: ['继续'], state: { inc: { 学业: 1 }, log: `摘要${k}` } })));
  }
  return s;
}

describe('buildContext', () => {
  it('包含系统提示（世界设定 + 协议 + 安全规则）与当前状态', () => {
    const s = createSession(schoolWorld, { name: '江澈' });
    const ctx = buildContext(schoolWorld, s, '和同桌打招呼');
    expect(ctx.system).toContain('青藤高中');
    expect(ctx.system).toContain('【输出协议】');
    expect(ctx.system).toContain('【内容安全】');
    expect(ctx.system).toContain('未成年');
    const last = ctx.messages[ctx.messages.length - 1];
    expect(last.role).toBe('user');
    expect(last.content).toContain('【当前状态】');
    expect(last.content).toContain('"学业":55');
    expect(last.content).toContain('【玩家行动】和同桌打招呼');
  });

  it('消息以 user 开头并严格交替', () => {
    const s = play(createSession(schoolWorld), 5);
    const { messages } = buildContext(schoolWorld, s, '下一步');
    expect(messages[0].role).toBe('user');
    messages.forEach((m, i) => expect(m.role).toBe(i % 2 === 0 ? 'user' : 'assistant'));
    expect(messages).toHaveLength(6 * 2 + 1);
  });

  it('历史条数有上限：最多发送最近 N 回合', () => {
    const s = play(createSession(schoolWorld), 40);
    const { messages } = buildContext(schoolWorld, s, '下一步');
    expect(messages.length).toBeLessThanOrEqual(DEFAULT_CONTEXT.historyLimit * 2 + 1);
    const text = messages.map((m) => m.content).join('\n');
    expect(text).toContain('叙事40');
    expect(text).not.toContain('叙事20。');
    // 较早的回合以摘要形式出现
    expect(messages[messages.length - 1].content).toContain('【前情提要】');
    expect(messages[messages.length - 1].content).toContain('摘要20');
  });

  it('上下文总长度不随回合数无限增长', () => {
    const a = buildContext(schoolWorld, play(createSession(schoolWorld), 250, schoolWorld, 300), 'x');
    const b = buildContext(schoolWorld, play(createSession(schoolWorld), 600, schoolWorld, 300), 'x');
    const len = (c: typeof a) => c.messages.reduce((n, m) => n + m.content.length, 0);
    expect(len(b)).toBeLessThan(len(a) * 1.25);
    expect(len(b)).toBeLessThan(DEFAULT_CONTEXT.charBudget + DEFAULT_CONTEXT.summaryMax + 4000);
  });

  it('地图世界附带地区与势力 ID 说明，以及当前归属', () => {
    const s = createSession(ww2World, { nation: 'GER' });
    const ctx = buildContext(ww2World, s, '进攻 波兰');
    expect(ctx.system).toContain('PLW=波兰西部');
    expect(ctx.system).toContain('GER=德国');
    expect(ctx.messages[ctx.messages.length - 1].content).toContain('地区归属');
  });
});

describe('foldSummary', () => {
  it('回合较少时不折叠', () => {
    const s = play(createSession(schoolWorld), 6);
    expect(s.foldedUpTo).toBe(0);
    expect(s.summary).toBe('');
  });

  it('未折叠回合达到 N + K 时，把较早的回合折叠为 log 行', () => {
    const { historyLimit, foldEvery } = DEFAULT_CONTEXT;
    const s = play(createSession(schoolWorld), historyLimit + foldEvery - 1);
    expect(s.turns.length).toBe(historyLimit + foldEvery);
    expect(s.foldedUpTo).toBe(foldEvery);
    expect(s.summary.split('\n')).toHaveLength(foldEvery);
    expect(s.summary).toContain('开场：');
    expect(s.summary).toContain('第3回合：摘要3');
    expect(s.summary).not.toContain(`摘要${foldEvery}`);
  });

  it('超出字符预算时提前折叠', () => {
    const s = play(createSession(schoolWorld), 10, schoolWorld, 2000);
    expect(s.foldedUpTo).toBeGreaterThan(0);
    expect(s.turns.length - s.foldedUpTo).toBe(DEFAULT_CONTEXT.historyLimit);
  });

  it('摘要长度有上限，保留最近的内容', () => {
    const s = play(createSession(schoolWorld), 400);
    expect(s.summary.length).toBeLessThanOrEqual(DEFAULT_CONTEXT.summaryMax);
    expect(s.summary).toContain('（更早的经历从略）');
    expect(s.summary).toContain(`摘要${s.foldedUpTo - 1}`);
    expect(s.summary).not.toContain('第3回合：');
  });

  it('没有 log 时用叙事开头代替', () => {
    const r = foldSummary({ turns: Array.from({ length: 20 }, (_, i) => ({ index: i, action: 'a', narrative: `很长的叙事内容${i}`, dialogue: [], choices: [], changes: [] })), summary: '', foldedUpTo: 0 });
    expect(r.folded).toBe(true);
    expect(r.summary).toContain('第1回合：很长的叙事内容1');
  });
});

describe('撤销', () => {
  it('恢复上一回合的状态、历史与摘要', () => {
    const s0 = createSession(schoolWorld);
    const s1 = play(s0, 1);
    const s2 = play(s1, 1);
    expect(s2.state.stats.学业).toBe(57);
    const back = undoTurn(s2);
    expect(back.turns).toHaveLength(2);
    expect(back.state).toEqual(s1.state);
    expect(undoTurn(undoTurn(back)).turns).toHaveLength(1);
    expect(undoTurn(s0)).toBe(s0);
  });

  it('至少保留最近 10 个快照，且撤销能还原折叠前的摘要', () => {
    const s = play(createSession(schoolWorld), 30);
    expect(s.undo.length).toBe(MAX_UNDO);
    expect(MAX_UNDO).toBeGreaterThanOrEqual(10);
    let back = s;
    for (let i = 0; i < MAX_UNDO; i++) back = undoTurn(back);
    expect(back.turns).toHaveLength(31 - MAX_UNDO);
    expect(back.undo).toHaveLength(0);
    expect(back.foldedUpTo).toBeLessThanOrEqual(back.turns.length);
  });
});
