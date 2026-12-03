import type { GameState, MapDef, Relationship, StatDef, StatePatch, StatValue } from './types';

export interface PatchContext {
  stats: StatDef[];
  map?: MapDef;
}

export interface PatchResult {
  state: GameState;
  changes: string[];
  log: string;
}

const MAX_STAT_KEYS = 32;
const MAX_FLAGS = 40;
const MAX_RELATIONSHIPS = 40;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/^\+/, '').replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function clamp(n: number, min?: number, max?: number): number {
  if (typeof min === 'number' && n < min) n = min;
  if (typeof max === 'number' && n > max) n = max;
  return n;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

export function fmtNum(n: number): string {
  const r = round(n);
  return Math.abs(r) >= 10000 ? r.toLocaleString('en-US') : String(r);
}

function fmtDelta(n: number): string {
  return (n >= 0 ? '+' : '−') + fmtNum(Math.abs(n));
}

function validKey(k: string): boolean {
  return !!k && k.length <= 24 && !FORBIDDEN_KEYS.has(k);
}

export function cloneState(s: GameState): GameState {
  return {
    stats: { ...s.stats },
    relationships: Object.fromEntries(Object.entries(s.relationships).map(([k, v]) => [k, { ...v }])),
    date: s.date,
    provinces: s.provinces ? { ...s.provinces } : undefined,
    flags: { ...s.flags },
  };
}

/**
 * 纯函数：把 GM 给出的状态补丁应用到状态上。
 * 返回新状态与一组人类可读的变化描述（UI 以小标签展示）。
 */
export function applyStatePatch(prev: GameState, patch: StatePatch | null | undefined, ctx: PatchContext): PatchResult {
  const state = cloneState(prev);
  const changes: string[] = [];
  if (!isObj(patch)) return { state, changes, log: '' };
  const defs = new Map(ctx.stats.map((d) => [d.key, d]));

  // set：覆盖
  if (isObj(patch.set)) {
    for (const [key, raw] of Object.entries(patch.set)) {
      if (!validKey(key)) continue;
      const def = defs.get(key);
      const cur = state.stats[key];
      const numeric = def ? def.display !== 'text' : typeof cur === 'number';
      if (numeric) {
        const n = toNum(raw);
        if (n === null) continue;
        const v = round(clamp(n, def?.min, def?.max));
        if (v !== cur) {
          changes.push(typeof cur === 'number' ? `${key} ${fmtDelta(v - cur)}` : `${key} → ${fmtNum(v)}`);
          state.stats[key] = v;
        }
      } else {
        if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') continue;
        if (typeof raw === 'number' && !Number.isFinite(raw)) continue;
        if (!(key in state.stats) && Object.keys(state.stats).length >= MAX_STAT_KEYS) continue;
        const v: StatValue = typeof raw === 'string' ? raw.slice(0, 60) : raw;
        if (v !== cur) {
          changes.push(`${key} → ${v}`);
          state.stats[key] = v;
        }
      }
    }
  }

  // inc：数值增减
  if (isObj(patch.inc)) {
    for (const [key, raw] of Object.entries(patch.inc)) {
      if (!validKey(key)) continue;
      const d = toNum(raw);
      if (d === null || d === 0) continue;
      const def = defs.get(key);
      const cur = state.stats[key];
      if (cur !== undefined && typeof cur !== 'number') continue;
      if (def && def.display === 'text') continue;
      if (cur === undefined && Object.keys(state.stats).length >= MAX_STAT_KEYS) continue;
      const base = typeof cur === 'number' ? cur : 0;
      const v = round(clamp(base + d, def?.min, def?.max));
      if (v !== base || cur === undefined) {
        changes.push(`${key} ${fmtDelta(v - base)}`);
        state.stats[key] = v;
      }
    }
  }

  // relationships：数字为变化量；对象可用 delta（变化量）或 value（绝对值）+ note
  if (isObj(patch.relationships)) {
    for (const [name, raw] of Object.entries(patch.relationships)) {
      if (!validKey(name)) continue;
      const cur: Relationship | undefined = state.relationships[name];
      if (!cur && Object.keys(state.relationships).length >= MAX_RELATIONSHIPS) continue;
      const base = cur?.value ?? 0;
      let next = base;
      let note = cur?.note;
      if (isObj(raw)) {
        const delta = toNum(raw.delta ?? raw.change);
        const abs = toNum(raw.value);
        if (delta !== null) next = base + delta;
        else if (abs !== null) next = abs;
        else if (typeof raw.note !== 'string') continue;
        if (typeof raw.note === 'string' && raw.note.trim()) note = raw.note.trim().slice(0, 60);
      } else {
        const delta = toNum(raw);
        if (delta === null) continue;
        next = base + delta;
      }
      next = Math.round(clamp(next, -100, 100));
      if (!cur) changes.push(next === 0 ? `结识 ${name}` : `${name} 关系 ${fmtDelta(next)}`);
      else if (next !== base) changes.push(`${name} 关系 ${fmtDelta(next - base)}`);
      state.relationships[name] = note ? { value: next, note } : { value: next };
    }
  }

  // date
  if (typeof patch.date === 'string' && patch.date.trim()) state.date = patch.date.trim().slice(0, 40);
  else if (typeof patch.date === 'number' && Number.isFinite(patch.date)) state.date = String(patch.date);

  // provinces：只接受已知地区与已知势力
  if (isObj(patch.provinces) && ctx.map && state.provinces) {
    const regions = new Map(ctx.map.regions.map((r) => [r.id, r]));
    const regionByName = new Map(ctx.map.regions.map((r) => [r.name, r]));
    const owners = new Map(ctx.map.owners.map((o) => [o.id, o]));
    const ownerByName = new Map(ctx.map.owners.map((o) => [o.name, o]));
    for (const [rid, rawOwner] of Object.entries(patch.provinces)) {
      if (typeof rawOwner !== 'string') continue;
      const region = regions.get(rid) ?? regions.get(rid.toUpperCase()) ?? regionByName.get(rid);
      const owner = owners.get(rawOwner) ?? owners.get(rawOwner.toUpperCase()) ?? ownerByName.get(rawOwner);
      if (!region || !owner) continue;
      if (state.provinces[region.id] === owner.id) continue;
      state.provinces[region.id] = owner.id;
      changes.push(`${owner.name} 占领 ${region.name}`);
    }
  }

  // flags：合并；null / false 表示移除
  if (isObj(patch.flags)) {
    for (const [key, raw] of Object.entries(patch.flags)) {
      if (!validKey(key)) continue;
      if (raw === null || raw === false) {
        if (key in state.flags) {
          delete state.flags[key];
          if (!key.startsWith('_')) changes.push(`失去「${key}」`);
        }
        continue;
      }
      if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') continue;
      if (typeof raw === 'number' && !Number.isFinite(raw)) continue;
      if (!(key in state.flags) && Object.keys(state.flags).length >= MAX_FLAGS) continue;
      const v: StatValue = typeof raw === 'string' ? raw.slice(0, 80) : raw;
      if (state.flags[key] !== v) {
        if (!key.startsWith('_')) changes.push(v === true ? `获得「${key}」` : `${key}：${v}`);
        state.flags[key] = v;
      }
    }
  }

  const log = typeof patch.log === 'string' ? patch.log.trim().slice(0, 200) : '';
  return { state, changes, log };
}

/** 根据属性定义构造初始 stats */
export function initialStats(defs: StatDef[], overrides: Record<string, StatValue> = {}): Record<string, StatValue> {
  const out: Record<string, StatValue> = {};
  for (const d of defs) out[d.key] = d.key in overrides ? overrides[d.key] : d.initial;
  for (const [k, v] of Object.entries(overrides)) if (!(k in out)) out[k] = v;
  return out;
}
