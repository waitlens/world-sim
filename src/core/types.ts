// 万界 Sim 核心类型定义

export type StatValue = number | string | boolean;

export interface StatDef {
  key: string;
  /** bar: 有上下限的进度条；number: 纯数字；money: 金额；text: 文本 */
  display: 'bar' | 'number' | 'money' | 'text';
  initial: StatValue;
  min?: number;
  max?: number;
  unit?: string;
  /** 数值越高越糟（如 压力、风险），用于配色 */
  inverse?: boolean;
}

export interface Relationship {
  value: number;
  note?: string;
}

export interface GameState {
  stats: Record<string, StatValue>;
  relationships: Record<string, Relationship>;
  date: string;
  provinces?: Record<string, string>;
  flags: Record<string, StatValue>;
}

export interface GmDialogue {
  speaker: string;
  text: string;
}

export interface StatePatch {
  set?: Record<string, unknown>;
  inc?: Record<string, unknown>;
  relationships?: Record<string, unknown>;
  date?: unknown;
  provinces?: Record<string, unknown>;
  flags?: Record<string, unknown>;
  log?: unknown;
}

export interface GmResponse {
  narrative: string;
  dialogue: GmDialogue[];
  choices: string[];
  state: StatePatch;
  gameOver: boolean;
  /** ok: 原样解析；repaired: 修复后解析；fallback: 当作纯文本 */
  quality: 'ok' | 'repaired' | 'fallback';
}

export interface Turn {
  /** 0 为开场 */
  index: number;
  action: string;
  narrative: string;
  dialogue: GmDialogue[];
  choices: string[];
  changes: string[];
  log?: string;
  gameOver?: boolean;
}

export interface Snapshot {
  state: GameState;
  turnCount: number;
  summary: string;
  foldedUpTo: number;
  gameOver: boolean;
}

export const SAVE_VERSION = 1;

export interface Session {
  version: number;
  id: string;
  worldId: string;
  worldTitle: string;
  /** 规范化后的开局设定（world.init 可能回写随机出的名字等） */
  setup: Record<string, string>;
  /** 玩家最初填写的开局设定，用于「重新开始」 */
  setupInput?: Record<string, string>;
  seed: number;
  generation: number;
  state: GameState;
  turns: Turn[];
  summary: string;
  /** turns 中下标 < foldedUpTo 的回合已折叠进 summary */
  foldedUpTo: number;
  undo: Snapshot[];
  gameOver: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SessionMeta {
  id: string;
  worldId: string;
  worldTitle: string;
  updatedAt: number;
  turnCount: number;
  date: string;
  gameOver: boolean;
}

export interface SetupOption {
  value: string;
  label: string;
  desc?: string;
}

export interface SetupField {
  key: string;
  label: string;
  type: 'select' | 'text';
  options?: SetupOption[];
  default?: string;
  placeholder?: string;
}

export interface MapOwner {
  id: string;
  name: string;
  color: string;
  offMap?: boolean;
}

export interface MapRegion {
  id: string;
  name: string;
  /** 每个多边形是 [经度, 纬度] 顶点列表 */
  polys: [number, number][][];
  owner: string;
  label?: [number, number];
}

export interface MapDef {
  width: number;
  height: number;
  owners: MapOwner[];
  regions: MapRegion[];
}

export interface Opening {
  narrative: string;
  dialogue?: GmDialogue[];
  choices: string[];
}

export interface WorldInit {
  state: GameState;
  opening: Opening;
  /** init 可回写规范化后的 setup（例如随机出的姓名） */
  setup?: Record<string, string>;
}

export type Rng = () => number;

export interface WorldDef {
  id: string;
  title: string;
  emoji: string;
  cover: [string, string];
  blurb: string;
  description: string;
  tags: string[];
  stats: StatDef[];
  setup: SetupField[];
  playCount: number;
  rating: number;
  custom?: boolean;
  map?: MapDef;
  /** 每回合代表的时间，用于提示词 */
  turnUnit?: string;
  systemPrompt: (setup: Record<string, string>) => string;
  init: (setup: Record<string, string>, rng: Rng) => WorldInit;
  /** 本地兜底的结局判定（例如 健康 归零） */
  isOver?: (state: GameState) => boolean;
  /** 支持「以继承人身份继续」的世界：根据上一世的会话生成继承人的 setup */
  heirSetup?: (prev: Session, rng: Rng) => Record<string, string>;
}

export const CATEGORIES = ['战争', '策略', '人生', '校园', '恋爱', '历史', '奇幻', '商战', '科幻', '悬疑', '自定义'] as const;

export type ProviderId = 'demo' | 'gemini' | 'openai';

export interface Settings {
  provider: ProviderId;
  gemini: { key: string; model: string };
  openai: { baseUrl: string; key: string; model: string };
  temperature: number;
  /** 演示模式模拟流式输出的每块延迟（毫秒） */
  demoDelay: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** 用户自定义世界的可序列化数据 */
export interface CustomWorldData {
  id: string;
  title: string;
  blurb: string;
  setting: string;
  role: string;
  rules: string;
  tags: string[];
  stats: { name: string; value: string }[];
  opening: string;
  createdAt: number;
}
