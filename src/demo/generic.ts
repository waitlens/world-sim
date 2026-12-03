import { between, bumpLastNumber, choose, chooseN, fresh, freshText, num, pickChoices, shortAction, type DemoCtx, type DemoOut } from './util';
import { FLAVORS } from './flavors';

interface GenericRule {
  match: RegExp;
  texts: string[];
  /** 对第 i 个数值属性的影响（自定义世界的属性名未知，只能按顺序挑） */
  delta: [number, number];
  log: string;
}

const GENERIC_RULES: GenericRule[] = [
  { match: /攻|打|战|杀|冲|反击|决斗|对抗/, texts: ['你选择了正面交锋。局面一度十分凶险，但你稳住了阵脚，在关键的一刻抓住了对手的破绽。尘埃落定，你喘着气，清点自己的得失。', '你没有退让。交锋来得又快又乱，你挨了几下，也还了几下；等一切平息，站着的人是你，只是代价比预想的要大。'], delta: [-8, 4], log: '经历了一场冲突' },
  { match: /调查|搜索|寻找|查|观察|环顾|探索|侦察|研究|了解/, texts: ['你放慢脚步，仔细留意周围的一切。有些细节起初毫不起眼，联系起来却指向了一个新的方向——你记下了它们。', '你把看到的、听到的一条条记下来，再倒回去核对。大多数线索是死胡同，但其中一条越想越不对劲——值得顺着查下去。'], delta: [1, 6], log: '发现了新的线索' },
  { match: /问|谈|聊|说服|交涉|打听|拜访|请求|交易|买|卖/, texts: ['你找到了能说得上话的人。一番交谈下来，对方的态度比预想的要复杂：有保留，也有试探，但终究透露了一些你需要知道的事。', '几句寒暄之后，话题终于转到了正事上。对方说得不多，眼神却躲闪了一下：有些事，显然比嘴上说的更要紧。'], delta: [1, 5], log: '与人交谈，获得消息' },
  { match: /休息|睡|吃|喝|疗伤|等待|冥想|整理/, texts: ['你决定先停下来休整。紧绷的神经慢慢放松，身体也恢复了几分力气。外面的世界并没有因此停下，但你现在更有把握面对它了。', '你给自己留了一段喘息的时间。睡了一觉，吃了点东西，再把手头的事重新理了一遍，脑子清楚多了。'], delta: [3, 9], log: '休整恢复' },
  { match: /学|练|修炼|训练|制作|建造|准备|计划/, texts: ['你把时间花在了准备上。过程枯燥，进展也不算快，但每一分投入都实实在在地变成了你的本钱。', '磨刀不误砍柴工。你一遍遍地练习和调整，直到那些原本生疏的步骤变得顺手——下次用上的时候，你会感谢今天的自己。'], delta: [2, 7], log: '有所积累' },
];

const GENERIC_AMBIENT = ['远处传来一阵骚动，很快又归于平静。', '天色渐渐变了，空气里有一种说不清的预感。', '有人在暗处注视着你，至少你这么觉得。', '一个意想不到的消息正在路上。', '你隐约觉得，事情并不像表面看起来那么简单。'];

const GENERIC_CHOICES = ['继续深入调查', '找人打听消息', '停下来休整', '主动出击', '制定下一步计划', '换个方向试试', '检查随身的物品', '回到之前去过的地方'];

const GENERIC_DEFAULT = [
  '事情按照你的意图推进了一步。结果谈不上完美，却也打开了新的局面——这个世界对你的举动做出了回应。',
  '你照自己的想法去做了。周围的反应有些出乎意料：有人侧目，有人让路，也有人开始重新打量你。',
  '这一步走得不算漂亮，但确实让局面动了起来。接下来会发生什么，取决于你怎么接。',
];

const LEADS = ['{who}你的行动：{a}。', '{who}你拿定了主意——{a}。', '「{a}」。{who}你没有再犹豫。', '{who}这一回，你选择了：{a}。'];
const FLAVOR_LEADS = ['你决定：{a}。', '你拿定了主意——{a}。', '「{a}」。你没有再犹豫。', '这一回，你选择的是：{a}。'];

/** 自定义世界 & 未知世界：完全通用的回合 */
function plain(ctx: DemoCtx): DemoOut {
  const { rng, action, state, world } = ctx;
  const numeric = world.stats.filter((d) => d.display !== 'text' && typeof state.stats[d.key] === 'number');
  const rule = GENERIC_RULES.find((r) => r.match.test(action));
  const inc: Record<string, number> = {};
  if (numeric.length) {
    const [lo, hi] = rule ? rule.delta : [-2, 4];
    for (const d of chooseN(rng, numeric, Math.min(2, numeric.length))) {
      const range = typeof d.max === 'number' && d.max <= 100 ? 1 : Math.max(1, Math.round(Math.abs(num(state, d.key)) / 40));
      const v = between(rng, lo, hi) * range;
      if (v) inc[d.key] = v;
    }
  }
  const who = typeof state.flags.姓名 === 'string' ? `${state.flags.姓名}，` : '';
  return {
    narrative: [freshText(ctx, LEADS, { who, a: shortAction(action, 40) }), fresh(ctx, rule ? rule.texts : GENERIC_DEFAULT), fresh(ctx, GENERIC_AMBIENT)].join('\n\n'),
    choices: pickChoices(ctx, GENERIC_CHOICES, 3),
    state: { inc, date: bumpLastNumber(state.date), log: rule ? rule.log : shortAction(action, 18) },
  };
}

export function demoGeneric(ctx: DemoCtx): DemoOut {
  const flavor = FLAVORS[ctx.world.id];
  if (!flavor) return plain(ctx);
  const { rng, action, state } = ctx;
  const inc: Record<string, number> = {};
  const add = (k: string, v: number) => (inc[k] = (inc[k] ?? 0) + v);
  const relationships: Record<string, number> = {};
  const paras: string[] = [];
  const rule = flavor.rules.find((r) => r.match.test(action));
  let log: string;
  if (rule) {
    paras.push(fresh(ctx, rule.texts));
    for (const [k, [lo, hi]] of Object.entries(rule.inc)) add(k, between(rng, lo, hi));
    if (rule.rel) relationships[rule.rel[0]] = rule.rel[1];
    log = rule.log;
  } else {
    paras.push(freshText(ctx, FLAVOR_LEADS, { a: shortAction(action, 40) }), fresh(ctx, flavor.idle));
    log = shortAction(action, 18);
  }
  for (const [k, v] of Object.entries(flavor.tick ?? {})) add(k, v);
  paras.push(fresh(ctx, flavor.ambient));

  const npc = choose(rng, flavor.npcs);
  const dialogue = [{ speaker: npc.name, text: fresh(ctx, npc.lines) }];

  let gameOver = false;
  const end = flavor.ending;
  if (end && num(state, end.stat) + (inc[end.stat] ?? 0) >= end.atLeast) {
    gameOver = true;
    paras.push(end.text);
    log = '故事迎来了结局';
  }
  return {
    narrative: paras.join('\n\n'),
    dialogue: gameOver ? [] : dialogue,
    choices: gameOver ? [] : pickChoices(ctx, flavor.choices, 4),
    state: { inc, relationships, date: bumpLastNumber(state.date), log },
    gameOver,
  };
}
