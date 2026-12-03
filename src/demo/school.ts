import type { GmDialogue } from '../core/types';
import { SCHOOL_CAST, advanceSchoolDate } from '../worlds/school';
import { between, choose, fresh, freshText, pickChoices, shortAction, type DemoCtx, type DemoOut } from './util';
import { CHOICES, DEFAULT_TEXTS, EVENTS, LINES, ROMANCE, ROMANCE_REDIRECT, RULES, STRESS_TEXTS } from './schoolText';

export function demoSchool(ctx: DemoCtx): DemoOut {
  const { rng, action, state } = ctx;
  const date = advanceSchoolDate(state.date, 1);
  const inc: Record<string, number> = {};
  const add = (k: string, v: number) => (inc[k] = (inc[k] ?? 0) + v);
  const relationships: Record<string, number> = {};
  const paras: string[] = [];
  const dialogue: GmDialogue[] = [];
  let log: string;

  const named = SCHOOL_CAST.find((c) => action.includes(c.name) || action.includes(c.name.slice(1)));
  if (ROMANCE.test(action)) {
    paras.push(...fresh(ctx, ROMANCE_REDIRECT, (pair) => pair[0]));
    add('人缘', between(rng, 2, 4));
    add('压力', -between(rng, 1, 3));
    if (named) relationships[named.name] = 2;
    log = '把朦胧的心事放在心底，和朋友们一起度过了一周';
  } else {
    const rule = RULES.find((r) => r.match.test(action));
    if (rule) {
      paras.push(fresh(ctx, rule.texts));
      for (const [k, [lo, hi]] of Object.entries(rule.inc)) add(k, between(rng, lo, hi));
      const who = named?.name ?? rule.who;
      if (who && rule.rel) {
        relationships[who] = rule.rel;
        dialogue.push({ speaker: who, text: fresh(ctx, LINES[who]) });
      }
      log = rule.log;
    } else {
      paras.push(freshText(ctx, DEFAULT_TEXTS, { a: shortAction(action) }));
      add('人缘', between(rng, 0, 2));
      add('学业', between(rng, 0, 2));
      log = `${shortAction(action, 14)}`;
      if (named) {
        relationships[named.name] = 3;
        dialogue.push({ speaker: named.name, text: fresh(ctx, LINES[named.name]) });
      }
    }
  }

  for (const [re, text, effect] of EVENTS) {
    if (re.test(date)) {
      paras.push(text);
      for (const [k, v] of Object.entries(effect)) add(k, v);
    }
  }
  if ((state.stats.压力 as number) + (inc.压力 ?? 0) >= 85) {
    paras.push(fresh(ctx, STRESS_TEXTS));
    add('学业', -2);
    add('体能', -2);
  }
  if (!dialogue.length || rng() < 0.4) {
    const extra = choose(rng, SCHOOL_CAST.filter((c) => !dialogue.some((d) => d.speaker === c.name)));
    dialogue.push({ speaker: extra.name, text: fresh(ctx, LINES[extra.name]) });
  }

  return {
    narrative: paras.join('\n\n'),
    dialogue,
    choices: pickChoices(ctx, CHOICES, 4),
    state: { inc, relationships, date, log },
  };
}
