import { describe, expect, it } from 'vitest';
import { applyStatePatch } from '../src/core/state';
import type { GameState, StatDef } from '../src/core/types';
import { WW2_MAP, initialProvinces } from '../src/worlds/ww2map';

const stats: StatDef[] = [
  { key: '健康', display: 'bar', initial: 80, min: 0, max: 100 },
  { key: '金钱', display: 'money', initial: 100 },
  { key: '零花钱', display: 'money', initial: 50, min: 0 },
  { key: '职业', display: 'text', initial: '无' },
];

function base(): GameState {
  return {
    stats: { 健康: 80, 金钱: 100, 零花钱: 50, 职业: '无' },
    relationships: { 林知夏: { value: 10, note: '同桌' } },
    date: '1939年9月',
    provinces: initialProvinces(),
    flags: { 钥匙: true },
  };
}
const ctx = { stats, map: WW2_MAP };

describe('applyStatePatch', () => {
  it('是纯函数：不修改传入的状态', () => {
    const s = base();
    const frozen = JSON.stringify(s);
    const r = applyStatePatch(s, { set: { 健康: 10 }, inc: { 金钱: 5 }, relationships: { 林知夏: 5 }, provinces: { PLW: 'GER' }, flags: { 地图: true }, date: 'x' }, ctx);
    expect(JSON.stringify(s)).toBe(frozen);
    expect(r.state).not.toBe(s);
    expect(r.state.stats).not.toBe(s.stats);
  });

  it('set 覆盖、inc 累加，并生成可读的变化列表', () => {
    const r = applyStatePatch(base(), { set: { 职业: '医生', 健康: 60 }, inc: { 金钱: 500 } }, ctx);
    expect(r.state.stats.职业).toBe('医生');
    expect(r.state.stats.健康).toBe(60);
    expect(r.state.stats.金钱).toBe(600);
    expect(r.changes).toContain('金钱 +500');
    expect(r.changes).toContain('职业 → 医生');
    expect(r.changes).toContain('健康 −20');
  });

  it('按属性定义的上下限截断', () => {
    const r = applyStatePatch(base(), { inc: { 健康: 999, 零花钱: -500, 金钱: -1000 } }, ctx);
    expect(r.state.stats.健康).toBe(100);
    expect(r.state.stats.零花钱).toBe(0);
    expect(r.state.stats.金钱).toBe(-900);
    expect(r.changes).toContain('健康 +20');
    expect(r.changes).toContain('零花钱 −50');
    const r2 = applyStatePatch(base(), { set: { 健康: -40 } }, ctx);
    expect(r2.state.stats.健康).toBe(0);
  });

  it('接受数字字符串，忽略非法类型', () => {
    const r = applyStatePatch(
      base(),
      { set: { 健康: '70', 金钱: { a: 1 }, 职业: ['x'] }, inc: { 金钱: '+20', 健康: 'abc', 职业: 5, 零花钱: NaN, 新属性: null } } as never,
      ctx,
    );
    expect(r.state.stats.健康).toBe(70);
    expect(r.state.stats.金钱).toBe(120);
    expect(r.state.stats.职业).toBe('无');
    expect(r.state.stats.零花钱).toBe(50);
    expect('新属性' in r.state.stats).toBe(false);
    expect(r.changes).toEqual(['健康 −10', '金钱 +20']);
  });

  it('关系：数字为变化量，对象支持 delta / value / note，并截断到 -100..100', () => {
    const r = applyStatePatch(base(), { relationships: { 林知夏: 15, 周屿: { delta: 8, note: '球友' }, 沈昭昭: { value: -300 }, 无效: 'x', 许老师: 0 } }, ctx);
    expect(r.state.relationships.林知夏).toEqual({ value: 25, note: '同桌' });
    expect(r.state.relationships.周屿).toEqual({ value: 8, note: '球友' });
    expect(r.state.relationships.沈昭昭.value).toBe(-100);
    expect('无效' in r.state.relationships).toBe(false);
    expect(r.changes).toContain('林知夏 关系 +15');
    expect(r.changes).toContain('周屿 关系 +8');
    expect(r.changes).toContain('结识 许老师');
    const r2 = applyStatePatch(r.state, { relationships: { 林知夏: 500 } }, ctx);
    expect(r2.state.relationships.林知夏.value).toBe(100);
  });

  it('地区归属：只接受已知地区与已知势力', () => {
    const r = applyStatePatch(base(), { provinces: { PLW: 'GER', XXX: 'GER', PLE: 'MARS', FRN: 42, GBR: 'UK', 丹麦: '德国' } } as never, ctx);
    expect(r.state.provinces!.PLW).toBe('GER');
    expect(r.state.provinces!.PLE).toBe('POL');
    expect(r.state.provinces!.FRN).toBe('FRA');
    expect(r.state.provinces!.DNK).toBe('GER');
    expect('XXX' in r.state.provinces!).toBe(false);
    expect(r.changes).toEqual(['德国 占领 波兰西部', '德国 占领 丹麦']);
  });

  it('没有地图的世界忽略 provinces', () => {
    const s = base();
    delete s.provinces;
    const r = applyStatePatch(s, { provinces: { PLW: 'GER' } }, { stats });
    expect(r.state.provinces).toBeUndefined();
    expect(r.changes).toEqual([]);
  });

  it('日期替换、flags 合并与移除、log 透传', () => {
    const r = applyStatePatch(base(), { date: ' 1939年10月 ', flags: { 钥匙: false, 地图: true, 称号: '少校', _隐藏: 1, 坏: { x: 1 } }, log: '战争爆发' } as never, ctx);
    expect(r.state.date).toBe('1939年10月');
    expect(r.state.flags).toEqual({ 地图: true, 称号: '少校', _隐藏: 1 });
    expect(r.changes).toEqual(['失去「钥匙」', '获得「地图」', '称号：少校']);
    expect(r.log).toBe('战争爆发');
  });

  it('空补丁 / 非法补丁安全返回', () => {
    for (const p of [null, undefined, 'x', 42, [], {}, { set: 'x', inc: [], relationships: 3, provinces: 'a', flags: 1, date: {} }]) {
      const r = applyStatePatch(base(), p as never, ctx);
      expect(r.changes).toEqual([]);
      expect(r.state).toEqual(base());
    }
  });

  it('拒绝原型污染键', () => {
    const patch = JSON.parse('{"set": {"__proto__": {"polluted": 1}, "constructor": "x"}, "flags": {"__proto__": true}}');
    const r = applyStatePatch(base(), patch, ctx);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(r.state.stats)).toEqual(['健康', '金钱', '零花钱', '职业']);
  });
});
