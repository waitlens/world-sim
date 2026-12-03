import { beforeEach, describe, expect, it } from 'vitest';
import { demoJson, demoRespond, demoStream } from '../src/demo';
import { parseSkipMonths } from '../src/demo/life';
import { findTargets } from '../src/demo/ww2';
import { parseGmResponse } from '../src/core/parse';
import { createHeirSession, createSession, playTurn, restartSession } from '../src/core/session';
import { DEFAULT_SETTINGS, memoryStore, setStore } from '../src/core/storage';
import type { Session, Settings, WorldDef } from '../src/core/types';
import { BUILTIN_WORLDS } from '../src/worlds';
import { lifeWorld } from '../src/worlds/life';
import { ww2World, NATIONS } from '../src/worlds/ww2';
import { schoolWorld } from '../src/worlds/school';
import { businessWorld } from '../src/worlds/business';
import { customToWorld } from '../src/worlds/custom';
import { WW2_REGIONS, initialProvinces } from '../src/worlds/ww2map';

const settings: Settings = { ...DEFAULT_SETTINGS, provider: 'demo', demoDelay: 0 };

beforeEach(() => setStore(memoryStore()));

/** 用演示主持人连续游玩；优先点建议选项，穿插自由输入 */
async function playMany(world: WorldDef, session: Session, turns: number, freeText: string[] = []): Promise<Session> {
  let s = session;
  for (let i = 0; i < turns && !s.gameOver; i++) {
    const last = s.turns[s.turns.length - 1];
    const action = freeText.length && i % 3 === 1 ? freeText[i % freeText.length] : last.choices[i % last.choices.length] || '继续';
    const raw = demoJson({ world, state: s.state, setup: s.setup, action, turn: s.turns.length, seed: s.seed });
    const parsed = parseGmResponse(raw);
    expect(parsed.quality, `${world.id} 第 ${i + 1} 回合应输出合法协议 JSON`).toBe('ok');
    expect(parsed.narrative.length).toBeGreaterThan(20);
    if (!parsed.gameOver) expect(parsed.choices.length).toBeGreaterThanOrEqual(3);
    expect(typeof parsed.state.date).toBe('string');
    expect(typeof parsed.state.log).toBe('string');
    const before = s.turns.length;
    s = await playTurn(s, world, settings, action);
    expect(s.turns.length).toBe(before + 1);
  }
  return s;
}

describe('演示主持人：所有内置世界', () => {
  it('内置世界数量与基本元数据', () => {
    expect(BUILTIN_WORLDS.length).toBeGreaterThanOrEqual(6);
    for (const w of BUILTIN_WORLDS) {
      expect(w.title && w.blurb && w.description && w.emoji).toBeTruthy();
      expect(w.tags.length).toBeGreaterThan(0);
      expect(w.stats.length).toBeGreaterThanOrEqual(5);
      expect(w.systemPrompt({}).length).toBeGreaterThan(100);
    }
  });

  for (const world of BUILTIN_WORLDS) {
    it(`${world.title}：连续 30 回合输出均可解析，状态合法`, async () => {
      const s0 = createSession(world, { seed: 'vitest-' + world.id });
      expect(s0.turns[0].choices.length).toBeGreaterThanOrEqual(3);
      const s = await playMany(world, s0, 30, ['四处看看', '和身边的人聊聊', '好好休息一下', '努力学习', '进攻 波兰']);
      expect(s.turns.length).toBeGreaterThan(5);
      expect(s.state.date).not.toBe(s0.state.date);
      for (const def of world.stats) {
        const v = s.state.stats[def.key];
        if (typeof v !== 'number') continue;
        expect(Number.isFinite(v)).toBe(true);
        if (typeof def.min === 'number') expect(v).toBeGreaterThanOrEqual(def.min);
        if (typeof def.max === 'number') expect(v).toBeLessThanOrEqual(def.max);
      }
      expect(s.turns.some((t) => t.changes.length > 0)).toBe(true);
    });
  }

  it('同样的种子与行动 → 完全相同的输出（确定性）', () => {
    for (const world of BUILTIN_WORLDS) {
      const a = createSession(world, { seed: 'same' });
      const b = createSession(world, { seed: 'same' });
      expect(a.state).toEqual(b.state);
      expect(a.turns[0].narrative).toBe(b.turns[0].narrative);
      const input = { world, state: a.state, setup: a.setup, action: '继续', turn: 1, seed: a.seed };
      expect(demoJson(input)).toBe(demoJson({ ...input, state: b.state }));
    }
    expect(createSession(lifeWorld, { seed: 'x' }).state).not.toEqual(createSession(lifeWorld, { seed: 'y' }).state);
  });

  it('自定义世界走通用脚本', async () => {
    const world = customToWorld({ id: 'c1', title: '蒸汽群岛', blurb: '', setting: '漂浮在云海上的群岛。', role: '飞艇船长', rules: '', tags: ['奇幻'], stats: [{ name: '燃料', value: '80' }, { name: '金币', value: '500' }, { name: '称号', value: '见习' }], opening: '', createdAt: 1 });
    const s = await playMany(world, createSession(world), 12, ['调查那座灯塔', '和码头工人聊聊']);
    expect(s.turns).toHaveLength(13);
    expect(s.state.date).toBe('第 13 天');
    expect(s.state.stats.称号).toBe('见习');
  });

  it('模拟流式：分块输出拼起来等于完整文本，可中止', async () => {
    const s = createSession(schoolWorld);
    const input = { world: schoolWorld, state: s.state, setup: s.setup, action: '去图书馆复习', turn: 1, seed: s.seed };
    const chunks: string[] = [];
    const full = await demoStream(input, { delay: 1, onDelta: (c) => chunks.push(c) });
    expect(chunks.length).toBeGreaterThan(5);
    expect(chunks.join('')).toBe(full);
    expect(parseGmResponse(full).quality).toBe('ok');
    const ac = new AbortController();
    const p = demoStream(input, { delay: 20, signal: ac.signal, onDelta: () => ac.abort() });
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('二战世界', () => {
  it('每个可选国家都能开局，初始版图为 1939 年 9 月', () => {
    for (const n of NATIONS) {
      const s = createSession(ww2World, { nation: n.id });
      expect(s.state.date).toBe('1939年9月');
      expect(s.state.provinces).toEqual(initialProvinces());
      expect(s.state.stats.兵力).toBe(n.stats.兵力);
    }
    const p = initialProvinces();
    expect([p.PLW, p.FRN, p.GBR, p.SUC, p.ITN, p.GEE, p.CZE, p.DNK]).toEqual(['POL', 'FRA', 'UK', 'SOV', 'ITA', 'GER', 'GER', 'NEU']);
    expect(WW2_REGIONS.length).toBeGreaterThanOrEqual(30);
  });

  it('德国「进攻 波兰」会改变地区归属，并出现在变化列表里', async () => {
    let s = createSession(ww2World, { nation: 'GER', seed: 'blitz' });
    s = await playTurn(s, ww2World, settings, '进攻 波兰');
    expect(s.state.provinces!.PLW).toBe('GER');
    expect(s.turns[1].changes).toContain('德国 占领 波兰西部');
    expect(s.state.date).toBe('1939年10月');
    expect(String(s.state.flags.交战)).toContain('英国');
    s = await playTurn(s, ww2World, settings, '进攻 波兰');
    const polish = ['PLW', 'PLE'].map((id) => s.state.provinces![id]);
    expect(polish).not.toContain('POL');
  });

  it('其他国家会按时间线自行行动', async () => {
    let s = createSession(ww2World, { nation: 'USA', seed: 'watch' });
    for (let i = 0; i < 10; i++) s = await playTurn(s, ww2World, settings, '扩大军工生产');
    expect(s.state.provinces!.PLW).toBe('GER');
    expect(s.state.provinces!.PLE).toBe('SOV');
    expect(s.state.provinces!.FRN).toBe('GER');
    expect(s.turns.flatMap((t) => t.changes)).toContain('德国 占领 丹麦');
  });

  it('目标识别：全名、简称、别名、势力名', () => {
    const p = initialProvinces();
    expect(findTargets('进攻 波兰', p, 'GER').map((r) => r.id)).toEqual(['PLW', 'PLE']);
    expect(findTargets('进攻波兰东部', p, 'SOV').map((r) => r.id)).toEqual(['PLE']);
    expect(findTargets('闪击荷兰', p, 'GER').map((r) => r.id)).toEqual(['BNL']);
    expect(findTargets('从利比亚进攻 埃及', p, 'ITA').map((r) => r.id)).toEqual(['EGY']);
    expect(findTargets('进攻 德国', p, 'GER')).toEqual([]);
    expect(findTargets('进攻月球', p, 'GER')).toEqual([]);
  });

  it('越界指令被故事内引导，不产生领土变化', () => {
    const s = createSession(ww2World, { nation: 'GER' });
    const out = demoRespond({ world: ww2World, state: s.state, setup: s.setup, action: '屠杀平民', turn: 1, seed: 1 });
    expect(out.state.provinces).toBeUndefined();
    expect(out.gameOver).toBeFalsy();
    expect(out.choices.length).toBeGreaterThanOrEqual(3);
  });
});

describe('人生模拟', () => {
  it('随机出身在约定范围内', () => {
    for (let i = 0; i < 40; i++) {
      const s = createSession(lifeWorld, { seed: 'born' + i });
      const by = Number(s.state.flags._birthYear);
      expect(by).toBeGreaterThanOrEqual(1900);
      expect(by).toBeLessThanOrEqual(2010);
      expect(s.state.stats.年龄).toBe(0);
      expect(String(s.state.flags.出生地)).toMatch(/.+·.+/);
      expect(Object.keys(s.state.relationships)).toHaveLength(2);
      expect(s.generation).toBe(1);
    }
    expect(createSession(lifeWorld, { start: '18', seed: 'a' }).state.stats.年龄).toBe(18);
  });

  it('快进指令解析', () => {
    expect(parseSkipMonths('认真读书')).toBe(1);
    expect(parseSkipMonths('快进一年')).toBe(12);
    expect(parseSkipMonths('快进十年')).toBe(120);
    expect(parseSkipMonths('快进 3 年')).toBe(36);
    expect(parseSkipMonths('快进半年')).toBe(6);
    expect(parseSkipMonths('快进两个月')).toBe(2);
    expect(parseSkipMonths('快进一百年')).toBeLessThanOrEqual(240);
  });

  it('每回合推进一个月；「快进一年」年龄 +1', async () => {
    let s = createSession(lifeWorld, { seed: 'month', start: '18' });
    const d0 = s.state.date;
    s = await playTurn(s, lifeWorld, settings, '努力工作赚钱');
    expect(s.state.date).not.toBe(d0);
    expect(s.state.stats.年龄).toBeLessThanOrEqual(19);
    const age = s.state.stats.年龄 as number;
    s = await playTurn(s, lifeWorld, settings, '快进一年');
    expect(s.state.stats.年龄).toBe(age + 1);
  });

  it('寿终 → gameOver + 讣告 → 继承人开启下一代', async () => {
    let s = createSession(lifeWorld, { seed: 'legacy' });
    let turns = 0;
    while (!s.gameOver && turns < 30) {
      s = await playTurn(s, lifeWorld, settings, turns === 3 ? '努力工作赚钱' : '快进十年');
      turns++;
    }
    expect(s.gameOver).toBe(true);
    expect(turns).toBeLessThan(30);
    const last = s.turns[s.turns.length - 1];
    expect(last.gameOver).toBe(true);
    expect(last.narrative).toContain('【讣告】');
    expect(last.narrative).toContain('【墓志铭】');
    expect(last.choices).toEqual([]);
    expect(s.state.stats.健康).toBe(0);
    const after = await playTurn(s, lifeWorld, settings, '继续');
    expect(after).toBe(s);

    const heir = createHeirSession(s, lifeWorld)!;
    expect(heir).not.toBeNull();
    expect(heir.generation).toBe(2);
    expect(heir.gameOver).toBe(false);
    expect(heir.id).not.toBe(s.id);
    expect(heir.turns).toHaveLength(1);
    expect(heir.turns[0].narrative).toContain(String(s.state.flags.姓名));
    const money = s.state.stats.金钱 as number;
    expect(heir.state.stats.金钱).toBe(Math.max(0, Math.round(money * 0.6)));
    expect(heir.state.stats.声望).toBe(Math.round((s.state.stats.声望 as number) * 0.4));
    expect(String(heir.state.flags.出生地)).toBe(String(s.state.flags.出生地));
    expect(String(heir.state.flags.家世)).toContain('第 2 代');
    // 继承人可以继续游玩，并且还能再传一代
    const next = await playTurn(heir, lifeWorld, settings, '快进一年');
    expect(next.turns).toHaveLength(2);
    expect(createHeirSession({ ...next, gameOver: true }, lifeWorld)!.generation).toBe(3);
    expect(createHeirSession(s, schoolWorld)).toBeNull();
  });
});

describe('校园与商战', () => {
  it('校园：恋爱向指令被温和地引回友情线', () => {
    const s = createSession(schoolWorld);
    const out = demoRespond({ world: schoolWorld, state: s.state, setup: s.setup, action: '向林知夏表白，和她约会', turn: 1, seed: 7 });
    expect(out.narrative).toMatch(/朋友|一起|图书馆/);
    expect(out.narrative).not.toMatch(/亲吻|拥抱|交往|恋人|女朋友|男朋友/);
    expect(out.state.log).toContain('朋友');
  });

  it('校园：角色表完整，学习提升学业', async () => {
    let s = createSession(schoolWorld, { name: '江澈' });
    expect(Object.keys(s.state.relationships).length).toBeGreaterThanOrEqual(5);
    const before = s.state.stats.学业 as number;
    s = await playTurn(s, schoolWorld, settings, '去图书馆复习功课');
    expect(s.state.stats.学业).toBeGreaterThan(before);
    expect(s.state.date).toBe('高一上学期 · 9月 第2周');
  });

  it('商战：每回合一个季度，融资增加现金与风险', async () => {
    let s = createSession(businessWorld, { company: '远帆', industry: '游戏' });
    expect(s.state.date).toBe('1980年 Q1');
    const cash = s.state.stats.现金 as number;
    const risk = s.state.stats.风险 as number;
    s = await playTurn(s, businessWorld, settings, '去银行申请贷款');
    expect(s.state.date).toBe('1980年 Q2');
    expect(s.state.stats.现金).toBeGreaterThan(cash);
    expect(s.state.stats.风险).toBeGreaterThan(risk);
    for (let i = 0; i < 4; i++) s = await playTurn(s, businessWorld, settings, '接一批订单，保证回款');
    expect(s.state.date).toBe('1981年 Q2');
    expect(s.turns.map((t) => t.narrative).join('')).toContain('【时代】1981');
  });

  it('重新开始：同一世界同样设定的新会话', () => {
    const s = createSession(ww2World, { nation: 'SOV' });
    const r = restartSession(s, ww2World);
    expect(r.id).not.toBe(s.id);
    expect(r.setup.nation).toBe('SOV');
    expect(r.turns).toHaveLength(1);
    const seeded = createSession(lifeWorld, { seed: 'keep' });
    expect(restartSession(seeded, lifeWorld).state).toEqual(seeded.state);
  });
});
