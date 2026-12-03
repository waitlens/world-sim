import type { CustomWorldData, Session, SessionMeta, Settings } from './types';
import { SAVE_VERSION } from './types';

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function memoryStore(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}

let store: KV | null = null;

export function setStore(kv: KV) {
  store = kv;
}

function kv(): KV {
  if (store) return store;
  try {
    const ls = (globalThis as { localStorage?: KV }).localStorage;
    if (ls) {
      ls.getItem('wjsim.probe');
      store = ls;
      return store;
    }
  } catch {
    /* 隐私模式等情况下 localStorage 不可用 */
  }
  store = memoryStore();
  return store;
}

export const KEYS = {
  settings: 'wjsim.settings',
  index: 'wjsim.sessionIndex',
  session: (id: string) => `wjsim.session.${id}`,
  slots: (worldId: string) => `wjsim.slots.${worldId}`,
  custom: 'wjsim.customWorlds',
  stats: 'wjsim.playStats',
  demoDelay: 'wjsim.demoDelay',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = kv().getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    kv().setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---------- 设置 ----------

export const DEFAULT_SETTINGS: Settings = {
  provider: 'demo',
  gemini: { key: '', model: 'gemini-3.8-flash' },
  openai: { baseUrl: 'https://api.openai.com/v1', key: '', model: 'gpt-4o-mini' },
  temperature: 0.9,
  demoDelay: 18,
};

export function loadSettings(): Settings {
  const raw = readJson<Partial<Settings>>(KEYS.settings, {});
  const s: Settings = {
    ...DEFAULT_SETTINGS,
    ...raw,
    gemini: { ...DEFAULT_SETTINGS.gemini, ...(raw.gemini ?? {}) },
    openai: { ...DEFAULT_SETTINGS.openai, ...(raw.openai ?? {}) },
  };
  if (!['demo', 'gemini', 'openai'].includes(s.provider)) s.provider = 'demo';
  if (typeof s.temperature !== 'number' || !Number.isFinite(s.temperature)) s.temperature = DEFAULT_SETTINGS.temperature;
  if (typeof s.demoDelay !== 'number' || s.demoDelay < 0) s.demoDelay = DEFAULT_SETTINGS.demoDelay;
  return s;
}

export function saveSettings(s: Settings) {
  writeJson(KEYS.settings, s);
}

export function clearKeys(): Settings {
  const s = loadSettings();
  s.gemini.key = '';
  s.openai.key = '';
  saveSettings(s);
  return s;
}

// ---------- 会话 ----------

export function sessionMeta(s: Session): SessionMeta {
  return {
    id: s.id,
    worldId: s.worldId,
    worldTitle: s.worldTitle,
    updatedAt: s.updatedAt,
    turnCount: Math.max(0, s.turns.length - 1),
    date: s.state.date,
    gameOver: s.gameOver,
  };
}

export function listSessions(): SessionMeta[] {
  const list = readJson<SessionMeta[]>(KEYS.index, []);
  return Array.isArray(list) ? list.filter((m) => m && typeof m.id === 'string').sort((a, b) => b.updatedAt - a.updatedAt) : [];
}

const MAX_SESSIONS = 30;

export function saveSession(s: Session): boolean {
  s.updatedAt = Date.now();
  let ok = writeJson(KEYS.session(s.id), s);
  if (!ok) {
    // 空间不足：丢弃撤销栈后重试
    ok = writeJson(KEYS.session(s.id), { ...s, undo: [] });
  }
  const index = listSessions().filter((m) => m.id !== s.id);
  index.unshift(sessionMeta(s));
  for (const old of index.splice(MAX_SESSIONS)) kv().removeItem(KEYS.session(old.id));
  writeJson(KEYS.index, index);
  return ok;
}

export function loadSession(id: string): Session | null {
  const s = readJson<unknown>(KEYS.session(id), null);
  const err = validateSession(s);
  return err ? null : (s as Session);
}

export function deleteSession(id: string) {
  kv().removeItem(KEYS.session(id));
  writeJson(
    KEYS.index,
    listSessions().filter((m) => m.id !== id),
  );
}

// ---------- 手动存档槽 ----------

export const SLOT_COUNT = 3;

export interface SlotEntry {
  savedAt: number;
  session: Session;
}

export function loadSlots(worldId: string): (SlotEntry | null)[] {
  const raw = readJson<(SlotEntry | null)[]>(KEYS.slots(worldId), []);
  const out: (SlotEntry | null)[] = [];
  for (let i = 0; i < SLOT_COUNT; i++) {
    const e = Array.isArray(raw) ? raw[i] : null;
    out.push(e && !validateSession(e.session) ? e : null);
  }
  return out;
}

export function saveSlot(worldId: string, slot: number, session: Session): boolean {
  if (slot < 0 || slot >= SLOT_COUNT) return false;
  const slots = loadSlots(worldId);
  slots[slot] = { savedAt: Date.now(), session: JSON.parse(JSON.stringify({ ...session, undo: [] })) };
  return writeJson(KEYS.slots(worldId), slots);
}

// ---------- 自定义世界 / 本地游玩统计 ----------

export function loadCustomWorlds(): CustomWorldData[] {
  const list = readJson<CustomWorldData[]>(KEYS.custom, []);
  return Array.isArray(list) ? list.filter((w) => w && typeof w.id === 'string' && typeof w.title === 'string') : [];
}

export function saveCustomWorlds(list: CustomWorldData[]) {
  writeJson(KEYS.custom, list);
}

export function getPlayStats(): Record<string, number> {
  const s = readJson<Record<string, number>>(KEYS.stats, {});
  return s && typeof s === 'object' ? s : {};
}

export function addPlayStat(worldId: string, n = 1) {
  const s = getPlayStats();
  s[worldId] = Math.max(0, (s[worldId] ?? 0) + n);
  writeJson(KEYS.stats, s);
}

// ---------- 导出 / 导入 ----------

export interface ExportFile {
  app: 'wjsim';
  version: number;
  exportedAt: number;
  session: Session;
  customWorld?: CustomWorldData;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 校验存档结构；合法返回 null，否则返回中文错误信息 */
export function validateSession(s: unknown): string | null {
  if (!isObj(s)) return '存档内容不是有效的对象';
  if (typeof s.version !== 'number') return '存档缺少版本号';
  if (s.version > SAVE_VERSION) return `存档版本（v${s.version}）高于当前应用支持的版本（v${SAVE_VERSION}）`;
  if (s.version < 1) return '存档版本无效';
  if (typeof s.id !== 'string' || typeof s.worldId !== 'string') return '存档缺少会话或世界标识';
  if (!Array.isArray(s.turns) || s.turns.length === 0) return '存档缺少回合记录';
  for (const t of s.turns) {
    if (!isObj(t) || typeof t.narrative !== 'string' || !Array.isArray(t.choices)) return '存档的回合记录已损坏';
  }
  const st = s.state;
  if (!isObj(st) || !isObj(st.stats) || !isObj(st.relationships) || typeof st.date !== 'string' || !isObj(st.flags)) return '存档的状态数据已损坏';
  return null;
}

export function exportSession(session: Session, customWorld?: CustomWorldData): string {
  const file: ExportFile = { app: 'wjsim', version: SAVE_VERSION, exportedAt: Date.now(), session };
  if (customWorld) file.customWorld = customWorld;
  return JSON.stringify(file, null, 2);
}

/** 解析并校验导入文件；失败时抛出带中文说明的 Error */
export function importSession(text: string): { session: Session; customWorld?: CustomWorldData } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('文件不是有效的 JSON');
  }
  if (!isObj(data) || data.app !== 'wjsim') throw new Error('这不是「万界 Sim」的存档文件');
  if (typeof data.version !== 'number' || data.version > SAVE_VERSION) throw new Error('存档版本不受支持，请更新应用后再试');
  const err = validateSession(data.session);
  if (err) throw new Error(err);
  const src = data.session as Session;
  const session: Session = {
    ...src,
    id: newId(),
    undo: Array.isArray(src.undo) ? src.undo : [],
    summary: typeof src.summary === 'string' ? src.summary : '',
    foldedUpTo: typeof src.foldedUpTo === 'number' ? src.foldedUpTo : 0,
    setup: isObj(src.setup) ? (src.setup as Record<string, string>) : {},
    generation: typeof src.generation === 'number' ? src.generation : 1,
    gameOver: !!src.gameOver,
    updatedAt: Date.now(),
  };
  const cw = data.customWorld;
  const customWorld = isObj(cw) && typeof cw.id === 'string' && typeof cw.title === 'string' ? (cw as unknown as CustomWorldData) : undefined;
  return { session, customWorld };
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
