import { BIZ_ERAS, advanceQuarter } from '../worlds/business';
import { between, fresh, freshText, num, pickChoices, shortAction, type DemoCtx, type DemoOut } from './util';
import { AMBIENT, CASH_WARNINGS, CHOICES, IDLE_TEXTS, LEADS, PARTNER_LINES, RULES } from './businessText';

export function demoBusiness(ctx: DemoCtx): DemoOut {
  const { rng, action, state } = ctx;
  const date = advanceQuarter(state.date, 1);
  const year = Number(/(\d{4})/.exec(date)?.[1] ?? 1980);
  const quarter = Number(/Q(\d)/.exec(date)?.[1] ?? 1);
  const staff = num(state, '员工数', 1);
  const share = num(state, '市场份额');
  const cash0 = num(state, '现金');
  // 规模系数：随年代与员工数增长
  const scale = Math.max(1, Math.round((1 + staff / 4) * (1 + (year - 1980) * 0.35)));
  const inc: Record<string, number> = {};
  const add = (k: string, v: number) => (inc[k] = Math.round(((inc[k] ?? 0) + v) * 10) / 10);
  const paras: string[] = [];
  let log: string;

  const rule = RULES.find((r) => r.match.test(action));
  if (rule) {
    paras.push(freshText(ctx, LEADS, { date, a: shortAction(action) }), fresh(ctx, rule.texts));
    add('现金', (rule.cash[0] + rng() * (rule.cash[1] - rule.cash[0])) * scale);
    add('公司估值', (rule.value[0] + rng() * (rule.value[1] - rule.value[0])) * scale);
    for (const [k, [lo, hi]] of Object.entries(rule.inc)) add(k, between(rng, lo, hi));
    log = rule.log;
  } else {
    paras.push(freshText(ctx, LEADS, { date, a: shortAction(action) }), fresh(ctx, IDLE_TEXTS));
    add('声誉', 1);
    log = '平稳经营';
  }

  // 季度经营结算：营收 - 工资
  const revenue = (0.25 + share * 0.12 + rng() * 0.5) * scale;
  const wages = staff * 0.06 * (1 + (year - 1980) * 0.12);
  add('现金', revenue - wages);
  add('公司估值', revenue * 0.6);
  paras.push(fresh(ctx, AMBIENT));

  if (quarter === 1) {
    const era = BIZ_ERAS.find(([y]) => y === year);
    if (era) {
      paras.push(`【时代】${year} 年：${era[1]}`);
      add('风险', between(rng, 1, 4));
      add('公司估值', scale * 0.5);
    }
  }

  const cash = cash0 + (inc.现金 ?? 0);
  if (cash < 0) {
    paras.push(fresh(ctx, CASH_WARNINGS));
    add('风险', between(rng, 12, 18));
    add('声誉', -3);
  }
  const risk = num(state, '风险') + (inc.风险 ?? 0);
  let gameOver = false;
  if (risk >= 100) {
    gameOver = true;
    paras.push('资金链终于断了。法院的封条贴上了仓库大门，你站在门口看了很久。创业这条路，你走到了这里——但经验和教训，谁也封不走。');
    log = '公司破产清算';
  }

  return {
    narrative: paras.join('\n\n'),
    dialogue: gameOver ? [] : [{ speaker: '老周', text: fresh(ctx, PARTNER_LINES) }],
    choices: gameOver ? [] : pickChoices(ctx, CHOICES, 4),
    state: { inc, relationships: rule && rng() < 0.4 ? { 老周: between(rng, 1, 4) } : {}, date, log },
    gameOver,
  };
}
