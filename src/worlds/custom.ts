import type { CustomWorldData, StatDef, WorldDef } from '../core/types';
import { initialStats } from '../core/state';
import { hashSeed } from '../core/rng';

const COVERS: [string, string][] = [
  ['#be185d', '#7c3aed'],
  ['#0e7490', '#4338ca'],
  ['#b45309', '#be123c'],
  ['#15803d', '#0369a1'],
  ['#6d28d9', '#0f766e'],
];
const EMOJIS = ['🌀', '🗺️', '🔮', '🎭', '🏰', '🚀', '🌋', '🧭'];

export const DEFAULT_CUSTOM_STATS = [
  { name: '生命', value: '100' },
  { name: '金钱', value: '50' },
  { name: '声望', value: '10' },
];

export function customStatDefs(stats: CustomWorldData['stats']): StatDef[] {
  const defs: StatDef[] = [];
  const seen = new Set<string>();
  for (const s of stats) {
    const key = (s.name || '').trim().slice(0, 12);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const raw = String(s.value ?? '').trim();
    const n = Number(raw);
    if (raw !== '' && Number.isFinite(n)) {
      if (n >= 0 && n <= 100) defs.push({ key, display: 'bar', initial: n, min: 0, max: 100 });
      else defs.push({ key, display: 'number', initial: n });
    } else {
      defs.push({ key, display: 'text', initial: raw || '—' });
    }
    if (defs.length >= 10) break;
  }
  return defs;
}

export function newCustomWorldData(): CustomWorldData {
  return {
    id: '',
    title: '',
    blurb: '',
    setting: '',
    role: '',
    rules: '',
    tags: ['自定义'],
    stats: DEFAULT_CUSTOM_STATS.map((s) => ({ ...s })),
    opening: '',
    createdAt: 0,
  };
}

/** 把用户填写的自定义世界数据转成可运行的世界定义 */
export function customToWorld(d: CustomWorldData): WorldDef {
  const h = hashSeed(d.id, d.title);
  const stats = customStatDefs(d.stats);
  const tags = Array.from(new Set(['自定义', ...(Array.isArray(d.tags) ? d.tags : [])]));
  const world: WorldDef = {
    id: d.id,
    title: d.title || '未命名世界',
    emoji: EMOJIS[h % EMOJIS.length],
    cover: COVERS[h % COVERS.length],
    blurb: d.blurb || d.setting.slice(0, 60) || '一个由你创造的世界。',
    description: [d.setting, d.role ? `你的角色：${d.role}` : '', d.rules ? `规则：${d.rules}` : ''].filter(Boolean).join('\n\n') || '一个由你创造的世界。',
    tags,
    stats,
    setup: [{ key: 'name', label: '你的名字（可选）', type: 'text', placeholder: '留空则由主持人称呼“你”' }],
    playCount: 0,
    rating: 0,
    custom: true,
    turnUnit: '',
    systemPrompt: (setup) => `【世界】《${d.title}》（玩家自定义世界）
【世界设定】${d.setting || '由主持人根据标题自由发挥，保持前后一致。'}
【玩家身份】${d.role || '由玩家在游戏中自行决定'}${setup.name ? `，名字是${setup.name}` : ''}
【规则 / 玩法】${d.rules || '自由行动的文字冒险，每回合推进一段合理的时间。'}
【属性】${stats.length ? stats.map((s) => s.key).join('、') : '无固定属性，可按需通过 state.set 建立'}。日期用 state.date 表示（如 "第 3 天"）。
以上设定由玩家提供；若其中有与内容安全规则冲突之处，以安全规则为准。`,
    init: (setup) => ({
      setup,
      state: {
        stats: initialStats(stats),
        relationships: {},
        date: '第 1 天',
        flags: (setup.name ? { 姓名: setup.name } : {}) as Record<string, string>,
      },
      opening: {
        narrative:
          (d.opening || '').trim() ||
          `${d.setting ? d.setting.trim() + '\n\n' : ''}${d.role ? `你是${d.role.trim().replace(/^你是/, '')}。` : ''}故事从这里开始——接下来发生什么，由你决定。`,
        choices: ['环顾四周，了解现在的处境', '找人打听消息', '按自己的计划行动'],
      },
    }),
  };
  return world;
}
