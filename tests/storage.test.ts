import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  KEYS,
  addPlayStat,
  clearKeys,
  deleteSession,
  exportSession,
  getPlayStats,
  importSession,
  listSessions,
  loadCustomWorlds,
  loadSession,
  loadSettings,
  loadSlots,
  memoryStore,
  saveCustomWorlds,
  saveSession,
  saveSettings,
  saveSlot,
  setStore,
  validateSession,
  type KV,
} from '../src/core/storage';
import { commitTurn, createSession } from '../src/core/session';
import { parseGmResponse } from '../src/core/parse';
import { SAVE_VERSION } from '../src/core/types';
import { lifeWorld } from '../src/worlds/life';
import { ww2World } from '../src/worlds/ww2';
import { customToWorld } from '../src/worlds/custom';

let kv: KV;
beforeEach(() => {
  kv = memoryStore();
  setStore(kv);
});

function sampleSession() {
  let s = createSession(ww2World, { nation: 'GER' });
  s = commitTurn(s, ww2World, '进攻 波兰', parseGmResponse({ toString: () => '' } as never));
  s = commitTurn(
    s,
    ww2World,
    '进攻 波兰',
    parseGmResponse(JSON.stringify({ narrative: '波兰西部陷落。', choices: ['继续'], state: { provinces: { PLW: 'GER' }, inc: { 兵力: -5 }, date: '1939年10月', log: '攻占波兰西部' } })),
  );
  return s;
}

describe('设置', () => {
  it('首次加载默认使用演示模式与默认 Gemini 模型', () => {
    const s = loadSettings();
    expect(s.provider).toBe('demo');
    expect(s.gemini.model).toBe('gemini-3.8-flash');
    expect(s.openai.baseUrl).toBe('https://api.openai.com/v1');
  });

  it('保存 / 读取 / 清除密钥', () => {
    saveSettings({ ...DEFAULT_SETTINGS, provider: 'gemini', gemini: { key: 'test-key', model: 'gemini-4-neon' } });
    expect(JSON.parse(kv.getItem(KEYS.settings)!).gemini.key).toBe('test-key');
    expect(loadSettings().gemini.model).toBe('gemini-4-neon');
    const cleared = clearKeys();
    expect(cleared.gemini.key).toBe('');
    expect(loadSettings().gemini.key).toBe('');
    expect(loadSettings().provider).toBe('gemini');
  });

  it('损坏的设置数据回退到默认值', () => {
    kv.setItem(KEYS.settings, '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    kv.setItem(KEYS.settings, JSON.stringify({ provider: 'evil', temperature: 'hot' }));
    expect(loadSettings().provider).toBe('demo');
    expect(loadSettings().temperature).toBe(DEFAULT_SETTINGS.temperature);
  });
});

describe('会话存取', () => {
  it('保存后可完整读回，并出现在列表中', () => {
    const s = sampleSession();
    expect(saveSession(s)).toBe(true);
    const back = loadSession(s.id)!;
    expect(back).toEqual(JSON.parse(JSON.stringify(s)));
    expect(back.state.provinces!.PLW).toBe('GER');
    const list = listSessions();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: s.id, worldId: 'ww2', turnCount: 2, date: '1939年10月' });
  });

  it('删除会话', () => {
    const s = sampleSession();
    saveSession(s);
    deleteSession(s.id);
    expect(loadSession(s.id)).toBeNull();
    expect(listSessions()).toHaveLength(0);
  });

  it('损坏的会话读取为 null', () => {
    kv.setItem(KEYS.session('bad'), '{"id": "bad"}');
    expect(loadSession('bad')).toBeNull();
    expect(loadSession('missing')).toBeNull();
  });

  it('手动存档槽：3 个槽位互不影响', () => {
    const s = sampleSession();
    expect(loadSlots('ww2')).toEqual([null, null, null]);
    expect(saveSlot('ww2', 0, s)).toBe(true);
    expect(saveSlot('ww2', 5, s)).toBe(false);
    const slots = loadSlots('ww2');
    expect(slots[0]!.session.turns).toHaveLength(3);
    expect(slots[0]!.session.state.provinces!.PLW).toBe('GER');
    expect(slots[1]).toBeNull();
    expect(loadSlots('life')).toEqual([null, null, null]);
  });

  it('本地游玩统计与自定义世界', () => {
    addPlayStat('life');
    addPlayStat('life', 2);
    expect(getPlayStats()).toEqual({ life: 3 });
    saveCustomWorlds([{ id: 'c1', title: '测试界', blurb: '', setting: '设定', role: '旅人', rules: '', tags: ['奇幻'], stats: [{ name: '勇气', value: '50' }], opening: '', createdAt: 1 }]);
    const list = loadCustomWorlds();
    expect(list).toHaveLength(1);
    const w = customToWorld(list[0]);
    expect(w.custom).toBe(true);
    expect(w.tags).toContain('自定义');
    expect(w.stats[0]).toMatchObject({ key: '勇气', display: 'bar', initial: 50 });
    expect(createSession(w).turns[0].narrative).toContain('设定');
  });
});

describe('导出 / 导入', () => {
  it('导出再导入：内容一致，分配新的会话 id', () => {
    const s = sampleSession();
    const text = exportSession(s);
    const file = JSON.parse(text);
    expect(file.app).toBe('wjsim');
    expect(file.version).toBe(SAVE_VERSION);
    const { session } = importSession(text);
    expect(session.id).not.toBe(s.id);
    expect(session.turns).toEqual(s.turns);
    expect(session.state).toEqual(s.state);
    expect(session.undo).toHaveLength(s.undo.length);
    expect(validateSession(session)).toBeNull();
  });

  it('人生模拟存档往返', () => {
    const s = createSession(lifeWorld, { seed: 'abc' });
    const { session } = importSession(exportSession(s));
    expect(session.state).toEqual(s.state);
    expect(session.setup).toEqual(s.setup);
    expect(session.seed).toBe(s.seed);
  });

  it('附带自定义世界一并导出', () => {
    const data = { id: 'c9', title: '云上城', blurb: '', setting: '', role: '', rules: '', tags: [], stats: [], opening: '', createdAt: 1 };
    const s = createSession(customToWorld(data));
    const { customWorld } = importSession(exportSession(s, data));
    expect(customWorld).toEqual(data);
  });

  it('拒绝非法文件并给出中文错误', () => {
    const s = sampleSession();
    expect(() => importSession('not json')).toThrow('不是有效的 JSON');
    expect(() => importSession('{"hello": 1}')).toThrow('不是「万界 Sim」的存档');
    expect(() => importSession(JSON.stringify({ app: 'wjsim', version: SAVE_VERSION + 1, session: s }))).toThrow('版本');
    expect(() => importSession(JSON.stringify({ app: 'wjsim', version: 1, session: { ...s, version: 99 } }))).toThrow('版本');
    expect(() => importSession(JSON.stringify({ app: 'wjsim', version: 1, session: { ...s, turns: [] } }))).toThrow('回合');
    expect(() => importSession(JSON.stringify({ app: 'wjsim', version: 1, session: { ...s, state: { stats: 1 } } }))).toThrow('状态');
    expect(() => importSession(JSON.stringify({ app: 'wjsim', version: 1 }))).toThrow();
  });
});
