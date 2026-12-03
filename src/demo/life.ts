import type { GmDialogue } from '../core/types';
import { hashSeed } from '../core/rng';
import { addMonths, parseYm } from '../worlds/life';
import { sameAction } from '../core/parse';
import { between, choose, fresh, freshN, freshText, num, parseCount, pickChoices, shortAction, type DemoCtx, type DemoOut } from './util';
import { CAT_RULES, CHOICES, EPITAPHS, INFANT_CANNOT, MONTH_LEADS, PARENT_LINES, SKIP_JOINTS, SKIP_LEADS, STAGE_NAME, YEAR_HIGHLIGHTS, stageOf, type LifeCat, type LifeStage } from './lifeText';
import { INFANT_LINES, LINES } from './lifeLines';

const CAT_ORDER: LifeCat[] = ['romance', 'social', 'work', 'exercise', 'play', 'study'];

function categorize(action: string): LifeCat {
  for (const cat of CAT_ORDER) {
    const rule = CAT_RULES.find((r) => r[0] === cat);
    if (rule && rule[1].test(action)) return cat;
  }
  return 'other';
}

/** 解析“快进 N 年 / N 个月 / 半年”，返回要推进的月数 */
export function parseSkipMonths(action: string): number {
  if (!/快进|跳过|时间飞逝|过了/.test(action)) return 1;
  if (/半年/.test(action)) return 6;
  const y = /(\d+|[一二两三四五六七八九十]{1,2})\s*年/.exec(action);
  if (y) return Math.min(20, Math.max(1, parseCount(y[1]))) * 12;
  const m = /(\d+|[一二两三四五六七八九十]{1,2})\s*个?月/.exec(action);
  if (m) return Math.min(240, Math.max(1, parseCount(m[1])));
  return 12;
}

export function lifespanOf(seed: number): number {
  return 62 + (hashSeed(seed, 'lifespan') % 34);
}

function merge(into: Record<string, number>, inc: Record<string, number>, scale = 1) {
  for (const [k, v] of Object.entries(inc)) into[k] = (into[k] ?? 0) + v * scale;
}

const MILESTONES: [number, string][] = [
  [6, '你背上书包，第一次走进了学堂。'],
  [13, '你告别了小学，成了一名中学生。'],
  [18, '你成年了。从此以后，人生的方向盘握在你自己手里。'],
  [30, '三十而立。你开始明白，有些事急不来。'],
  [45, '人到中年，肩上的担子和眼角的细纹一起多了起来。'],
  [60, '你到了该歇一歇的年纪。'],
  [80, '八十大寿那天，满屋子都是来祝寿的人。'],
];

export function demoLife(ctx: DemoCtx): DemoOut {
  const { state, rng, action } = ctx;
  const birthYear = Number(state.flags._birthYear) || 1980;
  const birthMonth = Number(state.flags._birthMonth) || 1;
  const name = String(state.flags.姓名 ?? '你');
  const age0 = num(state, '年龄');
  const lifespan = lifespanOf(ctx.seed);
  const months = parseSkipMonths(action);

  let date = addMonths(state.date, months);
  let ym = parseYm(date)!;
  let age = Math.floor((ym.y * 12 + ym.m - (birthYear * 12 + birthMonth)) / 12);
  if (age < age0) age = age0;
  const inc: Record<string, number> = {};
  const paras: string[] = [];
  const stage: LifeStage = stageOf(age0);

  if (months >= 12) {
    // 快进：逐年结算
    const years = Math.round(months / 12);
    for (let i = 0; i < years; i++) {
      const a = age0 + i;
      if (a < 6) merge(inc, { 健康: 1, 快乐: 1, 智力: 1 });
      else if (a < 18) merge(inc, { 智力: between(rng, 1, 3), 健康: 1, 外貌: 1 });
      else if (a < 60) {
        const income = Math.round((150 + (num(state, '智力') + (inc.智力 ?? 0)) * 4 + num(state, '声望') * 6) * 12 * (0.45 + rng() * 0.9) - 2600);
        merge(inc, { 金钱: income, 声望: rng() < 0.5 ? 1 : 0, 健康: a >= 40 ? -1 : 0, 外貌: a >= 35 ? -1 : 0 });
      } else merge(inc, { 健康: -between(rng, 2, 4), 金钱: -between(rng, 200, 900), 外貌: -1, 快乐: rng() < 0.5 ? 1 : -1 });
    }
    const hl = freshN(ctx, YEAR_HIGHLIGHTS[stageOf(age0 + Math.floor(years / 2))], Math.min(3, years + 1));
    paras.push(`${freshText(ctx, SKIP_LEADS, { n: years === 1 ? '一年' : ` ${years} 年` })}${fresh(ctx, SKIP_JOINTS)}${hl.join('；')}。`);
  } else if (stage === 'infant') {
    const t = fresh(ctx, INFANT_LINES, (x) => x.text);
    merge(inc, t.inc);
    const babyish = /咿呀|探索|继续|父母|故事|玩|爬|睡|吃|哭|笑|抱|站|走|抓|摆弄/.test(action);
    paras.push(babyish ? '' : freshText(ctx, INFANT_CANNOT, { a: shortAction(action), who: age0 < 1 ? '襁褓里的婴儿' : `${age0} 岁的小不点` }), t.text);
  } else {
    const cat = categorize(action);
    const pool = LINES[cat][stage] ?? LINES.other[stage] ?? LINES.other.adult!;
    const t = fresh(ctx, pool, (x) => x.text);
    merge(inc, t.inc);
    paras.push(freshText(ctx, MONTH_LEADS, { y: ym.y, m: ym.m, a: shortAction(action) }), t.text);
    if (age > age0 && age >= 50) merge(inc, { 健康: -between(rng, 1, age >= 70 ? 4 : 2) });
  }

  for (const [a, text] of MILESTONES) if (age0 < a && age >= a && a < lifespan) paras.push(text);
  if (age > age0 && months < 12) paras.push(`这个月你过了 ${age} 岁生日。`);

  // 结局判定：寿终正寝或健康归零
  const health = num(state, '健康') + (inc.健康 ?? 0);
  if (age >= lifespan || health <= 0) {
    if (age >= lifespan) {
      age = lifespan;
      date = `${birthYear + lifespan}年${birthMonth}月`;
      ym = parseYm(date)!;
    }
    const money = Math.round(num(state, '金钱') + (inc.金钱 ?? 0));
    const fame = num(state, '声望') + (inc.声望 ?? 0);
    const how = health <= 0 && age < lifespan ? '积劳成疾，终究没能熬过这一关' : '在一个安静的清晨，于睡梦中离去';
    paras.push(
      `${ym.y} 年，${name}${how}，享年 ${age} 岁。`,
      `【讣告】${name}（${birthYear}—${ym.y}），${String(state.flags.出生地 ?? '').replace('·', '')}人。一生${fame >= 60 ? '声名远播' : fame >= 25 ? '颇受乡邻敬重' : '平凡而踏实'}，${money > 20000 ? '留下了一份可观的家业' : money > 0 ? '留下了些许积蓄' : '身后没有留下多少钱财'}。亲友们说，${choose(rng, ['他们会记得那双总是带笑的眼睛', '这个家从此少了一盏灯', '故事讲到这里，该换人接着讲了'])}。`,
      `【墓志铭】${choose(rng, EPITAPHS)}`,
    );
    inc.健康 = -num(state, '健康');
    return {
      narrative: paras.filter(Boolean).join('\n\n'),
      choices: [],
      state: { set: { 年龄: age }, inc: roundInc(inc), date, log: `${name}去世，享年 ${age} 岁。` },
      gameOver: true,
    };
  }

  const nextStage = stageOf(age);
  const dialogue: GmDialogue[] = [];
  const parent = Object.entries(state.relationships).find(([, r]) => r.note === '母亲' || r.note === '父亲');
  if (parent && age < 30 && rng() < 0.6) {
    dialogue.push({ speaker: parent[0], text: fresh(ctx, PARENT_LINES[nextStage === 'infant' ? 'young' : nextStage === 'adult' ? 'grown' : 'school']) });
  }
  // 建议行动：3 个日常行动 + 1 个快进，均不重复玩家刚刚执行的那个行动
  const pool = CHOICES[nextStage];
  const skips = pool.filter((c) => c.startsWith('快进'));
  const choices = [...pickChoices(ctx, pool.filter((c) => !c.startsWith('快进')), 3), skips.find((c) => !sameAction(c, action)) ?? skips[0]];
  const relationships: Record<string, number> = {};
  if (parent && /父母|家人|探望|回家/.test(action)) relationships[parent[0]] = 3;

  return {
    narrative: paras.filter(Boolean).join('\n\n'),
    dialogue,
    choices,
    state: {
      set: age !== age0 ? { 年龄: age } : {},
      inc: roundInc(inc),
      relationships,
      date,
      log: months >= 12 ? `快进到 ${age} 岁（${STAGE_NAME[nextStage]}）。` : `${age} 岁：${shortAction(action, 16)}。`,
    },
  };
}

function roundInc(inc: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(inc)) if (v) out[k] = Math.round(v);
  return out;
}
