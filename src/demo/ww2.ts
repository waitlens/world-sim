import type { GmDialogue, MapRegion } from '../core/types';
import { addMonths } from '../worlds/life';
import { WW2_OWNERS, WW2_REGIONS } from '../worlds/ww2map';
import { sameAction } from '../core/parse';
import { between, fresh, freshText, num, pickChoices, shortAction, type DemoCtx, type DemoOut } from './util';
import { DEFENSE, HOMELAND, REGION_ALIASES, TARGETS, TIMELINE } from './ww2Data';
import { ACTION_RULES, ADVISOR_LINES, ATTACK_AFTER, ATTACK_FAIL_A, ATTACK_FAIL_B, ATTACK_OPEN, ATTACK_TACTIC, ATTACK_WIN, FAIL_LINES, IDLE_TEXTS, NO_TARGET, ORDER_LEADS, WIN_LINES, WW2_CHOICES } from './ww2Text';

const ATTACK = /进攻|攻击|攻打|入侵|攻占|占领|进军|突袭|闪击|登陆|进驻|吞并|夺取|反攻|出兵|开战|宣战/;

const ownerName = (id: string) => WW2_OWNERS.find((o) => o.id === id)?.name ?? id;
const regionById = (id: string) => WW2_REGIONS.find((r) => r.id === id);
const baseName = (name: string) => name.replace(/(西部|东部|南部|北部|中部|三国)$/, '');

/** 从玩家的指令里找出进攻目标（不含已属于玩家的地区） */
export function findTargets(action: string, provinces: Record<string, string>, player: string): MapRegion[] {
  const mine = (r: MapRegion) => (provinces[r.id] ?? r.owner) === player;
  const text = action.replace(/\s+/g, '');
  const exact = WW2_REGIONS.filter((r) => text.includes(r.name) && !mine(r));
  if (exact.length) return exact;
  const out: MapRegion[] = [];
  const push = (r?: MapRegion) => r && !mine(r) && !out.includes(r) && out.push(r);
  for (const r of WW2_REGIONS) if (text.includes(baseName(r.name)) && baseName(r.name).length >= 2) push(r);
  for (const [re, ids] of REGION_ALIASES) if (re.test(text)) ids.forEach((id) => push(regionById(id)));
  if (!out.length) {
    for (const o of WW2_OWNERS) {
      if (o.id === player || o.id === 'NEU' || !text.includes(o.name)) continue;
      WW2_REGIONS.filter((r) => (provinces[r.id] ?? r.owner) === o.id).forEach((r) => push(r));
    }
  }
  return out;
}

function addWar(flag: unknown, names: string[]): string {
  const cur = typeof flag === 'string' && flag ? flag.split('、') : [];
  for (const n of names) if (n && !cur.includes(n)) cur.push(n);
  return cur.join('、');
}

export function demoWw2(ctx: DemoCtx): DemoOut {
  const { state, rng, action } = ctx;
  const player = ctx.setup.nation || 'GER';
  const playerName = ownerName(player);
  const provinces = { ...(state.provinces ?? {}) };
  const date = addMonths(state.date, 1);
  const inc: Record<string, number> = {};
  const add = (k: string, v: number) => (inc[k] = (inc[k] ?? 0) + v);
  const patchProv: Record<string, string> = {};
  const flags: Record<string, string | boolean> = {};
  const paras: string[] = [];
  const logs: string[] = [];
  const dialogue: GmDialogue[] = [];

  if (ATTACK.test(action)) {
    const targets = findTargets(action, provinces, player);
    if (!targets.length) {
      paras.push(freshText(ctx, NO_TARGET, { a: shortAction(action) }));
      logs.push('进攻计划因目标不明而搁置');
      add('士气', -1);
    } else {
      const first = targets[0];
      const defender = provinces[first.id] ?? first.owner;
      const atk = num(state, '兵力') / 2 + (num(state, '士气') + num(state, '补给')) / 4 + rng() * 30;
      const def = (DEFENSE[defender] ?? 40) + rng() * 20;
      const vars = { p: playerName, r: first.name, d: defender === 'NEU' ? '当地' : ownerName(defender) };
      if (atk > def) {
        const taken = [first];
        const second = targets.find((t) => t !== first && (provinces[t.id] ?? t.owner) === defender);
        if (second && atk - def > 45 && defender === 'NEU') taken.push(second);
        for (const t of taken) {
          patchProv[t.id] = player;
          provinces[t.id] = player;
        }
        const names = taken.map((t) => t.name).join('与');
        paras.push(
          freshText(ctx, ATTACK_OPEN, vars) + fresh(ctx, ATTACK_TACTIC),
          freshText(ctx, ATTACK_WIN, { ...vars, names }) + fresh(ctx, ATTACK_AFTER),
        );
        add('兵力', -between(rng, 3, 8));
        add('补给', -between(rng, 5, 10));
        add('士气', between(rng, 2, 5));
        add('工业', taken.length * 2);
        add('外交', defender === 'NEU' ? -between(rng, 4, 8) : -2);
        logs.push(`${playerName}攻占${names}`);
        dialogue.push({ speaker: '前线指挥官', text: freshText(ctx, WIN_LINES, vars) });
      } else {
        paras.push(freshText(ctx, ATTACK_FAIL_A, vars), fresh(ctx, ATTACK_FAIL_B));
        add('兵力', -between(rng, 6, 12));
        add('士气', -between(rng, 3, 6));
        add('补给', -between(rng, 5, 9));
        logs.push(`进攻${first.name}受挫`);
        dialogue.push({ speaker: '总参谋长', text: fresh(ctx, FAIL_LINES) });
      }
      if (defender !== 'NEU') {
        const allies = player === 'GER' && defender === 'POL' ? ['波兰', '英国', '法国'] : [ownerName(defender)];
        const war = addWar(state.flags.交战, allies);
        if (war !== state.flags.交战) {
          flags.交战 = war;
          if (allies.length > 1) paras.push('消息传出，英国与法国相继向德国宣战。一场局部冲突，正在变成席卷欧洲的大战。');
        }
      }
    }
  } else {
    const rule = ACTION_RULES.find((r) => r.match.test(action));
    if (rule) {
      paras.push(freshText(ctx, ORDER_LEADS, { a: shortAction(action) }), fresh(ctx, rule.texts));
      for (const [k, [lo, hi]] of Object.entries(rule.inc)) add(k, between(rng, lo, hi));
      logs.push(rule.log);
    } else {
      paras.push(freshText(ctx, ORDER_LEADS, { a: shortAction(action) }), fresh(ctx, IDLE_TEXTS));
      add('补给', between(rng, 1, 3));
      logs.push('局势暂时平静');
    }
    dialogue.push({ speaker: '幕僚', text: fresh(ctx, ADVISOR_LINES) });
  }

  // 其他国家按“历史惯性”行动
  for (const ev of TIMELINE) {
    if (ev.date !== date || ev.actor === player) continue;
    const cur = provinces[ev.region];
    if (!ev.from.includes(cur) && cur !== player) continue;
    const actorHome = HOMELAND[ev.actor];
    if (actorHome && !actorHome.some((id) => provinces[id] === ev.actor)) continue;
    const region = regionById(ev.region)!;
    if (cur === player) {
      const hold = num(state, '兵力') / 2 + (num(state, '士气') + num(state, '补给')) / 4 + rng() * 20 > (DEFENSE[ev.actor] ?? 60) - 12;
      if (hold) {
        paras.push(`${ownerName(ev.actor)}军队向${region.name}发动了大规模进攻，但我军顶住了压力，战线得以稳住。`);
        add('兵力', -between(rng, 4, 8));
        add('士气', 3);
        logs.push(`守住${region.name}`);
        continue;
      }
      paras.push(`坏消息：${ownerName(ev.actor)}军队向${region.name}发动了猛烈进攻，我军防线被突破，${region.name}失守。`);
      add('兵力', -between(rng, 8, 14));
      add('士气', -between(rng, 5, 9));
      add('工业', -4);
    } else {
      paras.push(`【战报】${ev.text}`);
    }
    patchProv[ev.region] = ev.actor;
    provinces[ev.region] = ev.actor;
    logs.push(`${ownerName(ev.actor)}占领${region.name}`);
  }

  // 胜负判定
  const owned = WW2_REGIONS.filter((r) => provinces[r.id] === player).length;
  const home = HOMELAND[player];
  let gameOver = false;
  if (home && !home.some((id) => provinces[id] === player)) {
    gameOver = true;
    paras.push(`${playerName}的本土已全部沦陷。政府流亡海外，你的指挥到此为止——但历史会记得这段抵抗。`);
    logs.push(`${playerName}战败`);
  } else if (owned >= 30) {
    gameOver = true;
    paras.push(`地图上几乎已经涂满了${playerName}的颜色。再没有哪个对手能够挑战你的霸权——这场战争以你的全面胜利告终。`);
    logs.push(`${playerName}取得全面胜利`);
  }

  // 建议目标：只推荐中立 / 弱小邻国，或已经处于交战状态的对手，避免凭空建议与大国开战
  const atWar = String(flags.交战 ?? state.flags.交战 ?? '');
  const target = (TARGETS[player] ?? []).map(regionById).find((r) => {
    if (!r || provinces[r.id] === player || sameAction(`进攻 ${r.name}`, action)) return false;
    const o = provinces[r.id];
    return o === 'NEU' || o === 'POL' || atWar.includes(ownerName(o));
  });
  // 1 个进攻建议 + 3 个其他方向的建议；都不重复玩家刚刚下达的指令
  const lead = target ? `进攻 ${target.name}` : sameAction('巩固占领区', action) ? null : '巩固占领区';
  const choices = gameOver ? [] : [...(lead ? [lead] : []), ...pickChoices(ctx, WW2_CHOICES, lead ? 3 : 4)];

  return {
    narrative: paras.join('\n\n'),
    dialogue,
    choices,
    state: { inc, provinces: patchProv, flags, date, log: logs.join('；') || '战局推进' },
    gameOver,
  };
}
