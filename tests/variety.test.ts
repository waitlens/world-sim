import { beforeEach, describe, expect, it } from 'vitest';
import { fill, fresh, freshN, pickChoices, signature } from '../src/demo/util';
import { parseGmResponse, sameAction } from '../src/core/parse';
import { commitTurn, createSession, playTurn } from '../src/core/session';
import { makeRng } from '../src/core/rng';
import { DEFAULT_SETTINGS, memoryStore, setStore } from '../src/core/storage';
import type { Session, Settings, Turn, WorldDef } from '../src/core/types';
import { BUILTIN_WORLDS } from '../src/worlds';
import { lifeWorld } from '../src/worlds/life';
import { ww2World } from '../src/worlds/ww2';
import { schoolWorld } from '../src/worlds/school';

const settings: Settings = { ...DEFAULT_SETTINGS, provider: 'demo', demoDelay: 0 };
beforeEach(() => setStore(memoryStore()));

type Picker = (last: Turn, i: number) => string;
const firstChoice: Picker = (last) => last.choices[0];
const cycle: Picker = (last, i) => last.choices[i % last.choices.length];
const always = (action: string): Picker => () => action;

async function play(world: WorldDef, setup: Record<string, string>, pick: Picker, turns = 20): Promise<Session> {
  let s = createSession(world, setup);
  for (let i = 0; i < turns && !s.gameOver; i++) s = await playTurn(s, world, settings, pick(s.turns[s.turns.length - 1], i) || '继续');
  return s;
}

/** 叙事的开头句 */
const opening = (t: Turn) => t.narrative.split(/[。！？\n]/)[0].trim();
/** 把叙事拆成有分量的片段（8 字以上），用于检测整句 / 分句级别的重复 */
const fragments = (t: Turn) => [...new Set(t.narrative.split(/[。！？；\n]+/).map((x) => x.trim()).filter((x) => x.length >= 8))];

/** 断言：相邻回合不重复开头句、不重复任何叙事片段、不重复 NPC 台词，且建议行动不含刚执行的行动 */
function expectVaried(s: Session, label: string) {
  const turns = s.turns.slice(1);
  expect(turns.length, `${label} 应至少进行 10 个回合`).toBeGreaterThanOrEqual(10);
  for (let i = 0; i < turns.length; i++) {
    const cur = turns[i];
    const where = `${label} 第 ${cur.index} 回合（行动：${cur.action}）`;
    expect(cur.choices.some((c) => sameAction(c, cur.action)), `${where} 的建议行动不应包含刚执行的行动`).toBe(false);
    if (i === 0) continue;
    const prev = turns[i - 1];
    expect(opening(cur), `${where} 的开头句与上一回合重复`).not.toBe(opening(prev));
    const seen = new Set(fragments(prev));
    expect(fragments(cur).filter((f) => seen.has(f)), `${where} 与上一回合有重复的叙事片段`).toEqual([]);
    const lines = new Set(prev.dialogue.map((d) => d.text));
    expect(cur.dialogue.map((d) => d.text).filter((x) => lines.has(x)), `${where} 与上一回合有重复的 NPC 台词`).toEqual([]);
  }
}

const distinct = (xs: string[]) => new Set(xs).size;

describe('演示主持人的文案多样性（20 回合）', () => {
  it('人生模拟：从出生起每回合点第一个建议', async () => {
    const s = await play(lifeWorld, { seed: 'variety-a' }, firstChoice);
    expectVaried(s, '人生/婴幼儿');
    const lines = s.turns.flatMap((t) => t.dialogue.map((d) => d.text));
    expect(lines.length).toBeGreaterThanOrEqual(6);
    expect(distinct(lines)).toBeGreaterThanOrEqual(5);
  });

  it('人生模拟：成年后连续 20 次输入同一个行动', async () => {
    for (const action of ['努力工作赚钱', '学习深造', '发呆']) {
      const s = await play(lifeWorld, { seed: 'variety-b', start: '18' }, always(action));
      expectVaried(s, `人生/重复「${action}」`);
      expect(distinct(s.turns.slice(1).map((t) => t.narrative))).toBe(s.turns.length - 1);
    }
  });

  it('人生模拟：连续「快进一年」与轮流点选建议', async () => {
    expectVaried(await play(lifeWorld, { seed: 'variety-c' }, always('快进一年')), '人生/快进');
    expectVaried(await play(lifeWorld, { seed: 'variety-d', start: '6' }, cycle), '人生/轮选');
    expectVaried(await play(lifeWorld, { seed: 'variety-e', start: '18' }, cycle), '人生/成年轮选');
  });

  it('二战：德国每回合点第一个建议（连续进攻）', async () => {
    const s = await play(ww2World, { nation: 'GER', seed: 'variety-a' }, firstChoice);
    expectVaried(s, '二战/连续进攻');
    const attacks = s.turns.filter((t) => t.action.startsWith('进攻'));
    expect(attacks.length).toBeGreaterThanOrEqual(8);
    // 进攻叙事的开头句不再千篇一律
    expect(distinct(attacks.map(opening))).toBeGreaterThanOrEqual(5);
    expect(distinct(attacks.flatMap((t) => t.dialogue.map((d) => d.text.replace(/[^，。：]*?(已|的|是|方向)/, ''))))).toBeGreaterThanOrEqual(4);
  });

  it('二战：连续 20 次下达同一道命令', async () => {
    for (const [nation, action] of [['USA', '扩大军工生产'], ['UK', '加固防线'], ['SOV', '展开外交斡旋'], ['GER', '进攻 苏联'], ['ITA', '进攻月球'], ['JAP', '静观其变']]) {
      const s = await play(ww2World, { nation, seed: 'variety-b' }, always(action));
      expectVaried(s, `二战/${nation} 重复「${action}」`);
    }
    const s = await play(ww2World, { nation: 'USA', seed: 'variety-b' }, always('扩大军工生产'));
    expect(distinct(s.turns.flatMap((t) => t.dialogue.map((d) => d.text)))).toBeGreaterThanOrEqual(8);
  });

  it('二战：各国轮流点选建议', async () => {
    for (const nation of ['GER', 'FRA', 'UK', 'SOV']) expectVaried(await play(ww2World, { nation, seed: 'variety-c' }, cycle, 20), `二战/${nation} 轮选`);
  });

  it('其余内置世界：轮流点选或重复同一行动时同样不连续重复', async () => {
    for (const world of BUILTIN_WORLDS.filter((w) => w.id !== 'life' && w.id !== 'ww2')) {
      const a = await play(world, { seed: 'variety-x' }, cycle);
      if (a.turns.length > 10) expectVaried(a, `${world.title}/轮选`);
      const b = await play(world, { seed: 'variety-y' }, firstChoice);
      if (b.turns.length > 10) expectVaried(b, `${world.title}/首选`);
    }
    expectVaried(await play(schoolWorld, {}, always('去图书馆复习功课')), '校园/重复学习');
    expectVaried(await play(schoolWorld, {}, always('向林知夏表白')), '校园/重复越界指令');
  });
});

describe('防重复工具', () => {
  const ctx = (recent: string[], seed = 1) => ({ rng: makeRng(seed), recent });

  it('signature 取模板中最长的静态片段；fill 填充占位符', () => {
    expect(signature('你的指令：{a}。')).toBe('你的指令：');
    expect(signature('{r}已在我们控制之下。')).toBe('已在我们控制之下。');
    expect(signature('没有占位符')).toBe('没有占位符');
    expect(fill('{p}进攻{r}，{x}', { p: '德国', r: '波兰' })).toBe('德国进攻波兰，{x}');
  });

  it('fresh 避开最近 N 回合用过的模板（含带占位符的模板）', () => {
    const pool = ['甲方案开始执行', '乙方案开始执行', '{r}的丙方案开始执行', '丁方案开始执行'];
    for (let seed = 0; seed < 50; seed++) {
      expect(fresh(ctx(['甲方案开始执行', '波兰的丙方案开始执行', '乙方案开始执行'], seed), pool)).toBe('丁方案开始执行');
    }
  });

  it('全部用过时逐步放宽：至少不与上一回合重复', () => {
    const pool = ['一号文案在此', '二号文案在此', '三号文案在此'];
    for (let seed = 0; seed < 50; seed++) {
      // 最近三回合依次用了 一、二、三：最久远的「一」被重新启用
      expect(fresh(ctx(['一号文案在此', '二号文案在此', '三号文案在此'], seed), pool)).toBe('一号文案在此');
      expect(fresh(ctx(['一号文案在此', '一号文案在此'], seed), ['一号文案在此', '二号文案在此'])).toBe('二号文案在此');
    }
    expect(fresh(ctx(['唯一的文案']), ['唯一的文案'])).toBe('唯一的文案');
    expect(pool).toContain(fresh(ctx([]), pool));
  });

  it('freshN 抽取互不相同的若干条，并优先未用过的', () => {
    const pool = ['事件其一发生了', '事件其二发生了', '事件其三发生了', '事件其四发生了', '事件其五发生了'];
    for (let seed = 0; seed < 30; seed++) {
      const got = freshN(ctx(['事件其一发生了；事件其二发生了'], seed), pool, 3);
      expect(new Set(got).size).toBe(3);
      expect(got).not.toContain('事件其一发生了');
      expect(got).not.toContain('事件其二发生了');
    }
    expect(freshN(ctx([]), pool, 9)).toHaveLength(5);
  });

  it('pickChoices 不重复提供刚执行的行动，除非别无选择', () => {
    const pool = ['进攻 丹麦', '扩大军工生产', '加固防线', '展开外交斡旋'];
    for (let seed = 0; seed < 30; seed++) {
      const got = pickChoices({ rng: makeRng(seed), action: ' 扩大军工生产。' }, pool, 3);
      expect(got).toHaveLength(3);
      expect(got).not.toContain('扩大军工生产');
    }
    expect(pickChoices({ rng: makeRng(1), action: '继续' }, ['继续'], 3)).toEqual(['继续']);
  });

  it('sameAction 忽略空白与标点', () => {
    expect(sameAction('进攻 波兰', '进攻波兰。')).toBe(true);
    expect(sameAction('进攻 波兰', '进攻 波兰东部')).toBe(false);
  });

  it('任何提供商的回复：落盘时去掉与刚执行行动相同的建议（除非只剩它）', () => {
    const s0 = createSession(schoolWorld);
    const reply = (choices: string[]) => parseGmResponse(JSON.stringify({ narrative: '铃声响了。', choices }));
    const s1 = commitTurn(s0, schoolWorld, '去图书馆', reply(['去图书馆', '去操场', '回家']));
    expect(s1.turns[1].choices).toEqual(['去操场', '回家']);
    const s2 = commitTurn(s0, schoolWorld, '继续', reply(['继续']));
    expect(s2.turns[1].choices).toEqual(['继续']);
  });
});
