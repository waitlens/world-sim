import type { CustomWorldData, WorldDef } from '../core/types';
import { loadCustomWorlds } from '../core/storage';
import { lifeWorld } from './life';
import { ww2World } from './ww2';
import { schoolWorld } from './school';
import { businessWorld } from './business';
import { crownWorld, echoWorld, harborWorld } from './extra';
import { customToWorld } from './custom';

export const BUILTIN_WORLDS: WorldDef[] = [lifeWorld, ww2World, schoolWorld, businessWorld, echoWorld, crownWorld, harborWorld];

export interface Collection {
  id: string;
  title: string;
  desc: string;
  emoji: string;
  worldIds: string[];
}

export const COLLECTIONS: Collection[] = [
  { id: 'era', title: '大时代', desc: '站在历史的风口上：战争与商业，都是时代的洪流。', emoji: '🌍', worldIds: ['ww2', 'business'] },
  { id: 'lifetime', title: '一生一世', desc: '从校园到暮年，把平凡的日子认真过一遍。', emoji: '🕰️', worldIds: ['life', 'school'] },
  { id: 'mystery', title: '迷雾之后', desc: '废弃的空间站与起雾的港口，真相只留给有耐心的人。', emoji: '🔦', worldIds: ['echo', 'harbor', 'crown'] },
];

export function getCustomWorlds(): WorldDef[] {
  return loadCustomWorlds().map(customToWorld);
}

export function getAllWorlds(): WorldDef[] {
  return [...BUILTIN_WORLDS, ...getCustomWorlds()];
}

/** extra：导入存档时附带的自定义世界等 */
export function getWorld(id: string, extra: CustomWorldData[] = []): WorldDef | null {
  const builtin = BUILTIN_WORLDS.find((w) => w.id === id);
  if (builtin) return builtin;
  const custom = [...loadCustomWorlds(), ...extra].find((w) => w.id === id);
  return custom ? customToWorld(custom) : null;
}
