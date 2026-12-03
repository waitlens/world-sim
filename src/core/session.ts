import type { GmResponse, Session, Settings, Snapshot, Turn, WorldDef } from './types';
import { SAVE_VERSION } from './types';
import { hashSeed, makeRng, randomSeed } from './rng';
import { applyStatePatch, cloneState } from './state';
import { parseGmResponse, sameAction } from './parse';
import { buildContext, foldSummary, DEFAULT_CONTEXT, type ContextOptions } from './context';
import { newId } from './storage';
import { generate } from '../llm';

export const MAX_UNDO = 12;

function seedFrom(setup: Record<string, string>): number {
  const s = (setup.seed ?? '').trim();
  return s ? hashSeed('seed', s) : randomSeed();
}

function buildSession(world: WorldDef, setupInput: Record<string, string>, seed: number, generation: number): Session {
  const init = world.init({ ...setupInput }, makeRng(seed));
  const now = Date.now();
  const opening: Turn = {
    index: 0,
    action: '',
    narrative: init.opening.narrative,
    dialogue: init.opening.dialogue ?? [],
    choices: init.opening.choices,
    changes: [],
    log: '故事开始',
  };
  return {
    version: SAVE_VERSION,
    id: newId(),
    worldId: world.id,
    worldTitle: world.title,
    setup: init.setup ?? { ...setupInput },
    setupInput: { ...setupInput },
    seed,
    generation,
    state: init.state,
    turns: [opening],
    summary: '',
    foldedUpTo: 0,
    undo: [],
    gameOver: false,
    createdAt: now,
    updatedAt: now,
  };
}

/** 新开一局。setup 中的 seed 字段（若有）决定随机数种子，保证同种子同开局 */
export function createSession(world: WorldDef, setup: Record<string, string> = {}): Session {
  const defaults: Record<string, string> = {};
  for (const f of world.setup) if (f.default !== undefined) defaults[f.key] = f.default;
  const input = { ...defaults, ...setup };
  return buildSession(world, input, seedFrom(input), 1);
}

/** 「以继承人身份继续」：基于上一世的结局开启新的一局 */
export function createHeirSession(prev: Session, world: WorldDef): Session | null {
  if (!world.heirSetup) return null;
  const seed = hashSeed(prev.seed, 'heir', prev.generation + 1);
  const setup = world.heirSetup(prev, makeRng(hashSeed(seed, 'setup')));
  return buildSession(world, setup, seed, prev.generation + 1);
}

/** 「重新开始」：同一世界、同样的开局设定 */
export function restartSession(prev: Session, world: WorldDef): Session {
  const input = prev.setupInput ?? prev.setup;
  const seed = (input.seed ?? '').trim() || input._heir === '1' ? prev.seed : randomSeed();
  return buildSession(world, input, seed, prev.generation);
}

/** 建议行动里不再重复提供玩家刚刚执行过的行动（除非没有别的可选） */
function freshChoices(choices: string[], action: string): string[] {
  const others = choices.filter((c) => !sameAction(c, action));
  return others.length ? others : choices;
}

/** 演示模式防重复所参考的回合数 */
export const RECENT_TURNS = 4;

function recentTexts(s: Session): string[] {
  return s.turns.slice(-RECENT_TURNS).map((t) => [t.narrative, ...t.dialogue.map((d) => d.text)].join('\n'));
}

function snapshot(s: Session): Snapshot {
  return { state: cloneState(s.state), turnCount: s.turns.length, summary: s.summary, foldedUpTo: s.foldedUpTo, gameOver: s.gameOver };
}

/** 把一次解析好的 GM 回复落到会话上（纯函数，返回新会话） */
export function commitTurn(session: Session, world: WorldDef, action: string, res: GmResponse, ctxOpts: ContextOptions = DEFAULT_CONTEXT): Session {
  const { state, changes, log } = applyStatePatch(session.state, res.state, { stats: world.stats, map: world.map });
  let gameOver = res.gameOver;
  let narrative = res.narrative;
  if (!gameOver && world.isOver?.(state)) {
    gameOver = true;
    narrative += '\n\n（故事在这里画上了句号。）';
  }
  const turn: Turn = {
    index: session.turns.length,
    action,
    narrative,
    dialogue: res.dialogue,
    choices: gameOver ? [] : freshChoices(res.choices, action),
    changes,
    log: log || undefined,
    gameOver: gameOver || undefined,
  };
  const next: Session = {
    ...session,
    state,
    turns: [...session.turns, turn],
    undo: [...session.undo, snapshot(session)].slice(-MAX_UNDO),
    gameOver,
    updatedAt: Date.now(),
  };
  const folded = foldSummary(next, ctxOpts);
  next.summary = folded.summary;
  next.foldedUpTo = folded.foldedUpTo;
  return next;
}

export interface PlayOptions {
  signal?: AbortSignal;
  /** 流式输出时收到的原始文本增量 */
  onDelta?: (chunk: string, full: string) => void;
  context?: ContextOptions;
}

/** 进行一个回合：构造上下文 → 调用主持人 → 解析 → 应用状态。失败时抛出异常，会话不变 */
export async function playTurn(session: Session, world: WorldDef, settings: Settings, action: string, opts: PlayOptions = {}): Promise<Session> {
  const act = action.trim();
  if (!act) return session;
  if (session.gameOver) return session;
  const ctx = buildContext(world, session, act, opts.context ?? DEFAULT_CONTEXT);
  let full = '';
  const raw = await generate(
    settings,
    {
      system: ctx.system,
      messages: ctx.messages,
      temperature: settings.temperature,
      signal: opts.signal,
      onDelta: (c) => {
        full += c;
        opts.onDelta?.(c, full);
      },
    },
    { world, state: session.state, setup: session.setup, action: act, turn: session.turns.length, seed: session.seed, recent: recentTexts(session) },
  );
  return commitTurn(session, world, act, parseGmResponse(raw), opts.context ?? DEFAULT_CONTEXT);
}

export function canUndo(session: Session): boolean {
  return session.undo.length > 0;
}

/** 撤销上一回合：恢复之前的状态快照与历史 */
export function undoTurn(session: Session): Session {
  const snap = session.undo[session.undo.length - 1];
  if (!snap) return session;
  return {
    ...session,
    state: cloneState(snap.state),
    turns: session.turns.slice(0, snap.turnCount),
    summary: snap.summary,
    foldedUpTo: snap.foldedUpTo,
    gameOver: snap.gameOver,
    undo: session.undo.slice(0, -1),
    updatedAt: Date.now(),
  };
}

export function playerTurnCount(session: Pick<Session, 'turns'>): number {
  return Math.max(0, session.turns.length - 1);
}
