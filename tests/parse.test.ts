import { describe, expect, it } from 'vitest';
import { DEFAULT_CHOICES, extractPartialNarrative, parseGmResponse } from '../src/core/parse';
import { tolerantParse } from '../src/core/tolerantJson';

const VALID = {
  narrative: '清晨，你推开窗。\n\n街上很安静。',
  dialogue: [{ speaker: '老周', text: '早啊。' }],
  choices: ['出门', '继续睡', '看报纸'],
  state: { inc: { 金钱: 5 }, date: '1980年 Q2', log: '平静的早晨' },
  gameOver: false,
};

describe('parseGmResponse', () => {
  it('解析标准 JSON', () => {
    const r = parseGmResponse(JSON.stringify(VALID));
    expect(r.quality).toBe('ok');
    expect(r.narrative).toBe(VALID.narrative);
    expect(r.dialogue).toEqual(VALID.dialogue);
    expect(r.choices).toEqual(VALID.choices);
    expect(r.state.inc).toEqual({ 金钱: 5 });
    expect(r.gameOver).toBe(false);
  });

  it('解析 ```json 围栏，并忽略前后的废话', () => {
    const r = parseGmResponse('好的，这是结果：\n```json\n' + JSON.stringify(VALID, null, 2) + '\n```\n希望你喜欢！');
    expect(r.quality).toBe('ok');
    expect(r.choices).toHaveLength(3);
    expect(r.state.date).toBe('1980年 Q2');
  });

  it('修复尾逗号', () => {
    const r = parseGmResponse('{"narrative": "你好", "choices": ["甲", "乙",], "state": {"inc": {"健康": -3,},}, "gameOver": false,}');
    expect(r.quality).toBe('repaired');
    expect(r.narrative).toBe('你好');
    expect(r.choices).toEqual(['甲', '乙']);
    expect(r.state.inc).toEqual({ 健康: -3 });
  });

  it('修复单引号与未加引号的键', () => {
    const r = parseGmResponse("{narrative: '夜深了', choices: ['睡觉', '熬夜'], gameOver: false, state: {set: {职业: '医生'}}}");
    expect(r.narrative).toBe('夜深了');
    expect(r.choices).toEqual(['睡觉', '熬夜']);
    expect(r.state.set).toEqual({ 职业: '医生' });
  });

  it('修复作为定界符的弯引号，同时保留叙事里的中文引号', () => {
    const r = parseGmResponse('{“narrative”: “他说：“你来了。”然后笑了”, “choices”: [“点头”, “离开”]}');
    expect(r.narrative).toContain('你来了');
    expect(r.narrative).toContain('然后笑了');
    expect(r.choices).toEqual(['点头', '离开']);
    const ok = parseGmResponse(JSON.stringify({ narrative: '她说：“好。”', choices: ['走'] }));
    expect(ok.narrative).toBe('她说：“好。”');
  });

  it('修复字符串内的裸换行', () => {
    const r = parseGmResponse('{"narrative": "第一段。\n\n第二段。", "choices": ["继续"]}');
    expect(r.quality).toBe('repaired');
    expect(r.narrative).toBe('第一段。\n\n第二段。');
  });

  it('修复字符串内未转义的双引号', () => {
    const r = parseGmResponse('{"narrative": "老人说"进来吧"，然后转身走了。", "choices": ["跟上"]}');
    expect(r.narrative).toBe('老人说"进来吧"，然后转身走了。');
    expect(r.choices).toEqual(['跟上']);
  });

  it('修复被截断的输出（自动闭合字符串与括号）', () => {
    const full = JSON.stringify(VALID);
    const cut = full.slice(0, full.indexOf('"choices"') + 20);
    const r = parseGmResponse(cut);
    expect(r.narrative).toBe(VALID.narrative);
    expect(r.dialogue).toHaveLength(1);
    expect(r.choices.length).toBeGreaterThan(0);

    const midNarrative = parseGmResponse('```json\n{"narrative": "故事刚刚开始，你走进了');
    expect(midNarrative.narrative).toBe('故事刚刚开始，你走进了');
    expect(midNarrative.choices).toEqual(DEFAULT_CHOICES);
  });

  it('纯文本 / 垃圾输入退化为叙事 + 默认选项，永不抛异常', () => {
    const r = parseGmResponse('抱歉，我只想说：故事继续吧。');
    expect(r.quality).toBe('fallback');
    expect(r.narrative).toBe('抱歉，我只想说：故事继续吧。');
    expect(r.choices).toEqual(DEFAULT_CHOICES);
    for (const junk of ['', '   ', '{', '}{', '[[[[', '{{{{"a":', '```', 'null', '{"foo": 1}', '\u0000\u0001', '{"narrative": 42}', undefined, null, 12345, { a: 1 }]) {
      const res = parseGmResponse(junk as unknown as string);
      expect(typeof res.narrative).toBe('string');
      expect(res.narrative.length).toBeGreaterThan(0);
      expect(Array.isArray(res.choices)).toBe(true);
      expect(res.gameOver).toBe(false);
    }
  });

  it('规范化各种不规范的字段', () => {
    const r = parseGmResponse(
      JSON.stringify({ narrative: ['第一段', '第二段'], dialogue: ['许老师：坐下。', { name: '周屿', line: '来打球！' }, { speaker: '空', text: '' }], choices: ['1. 走', { text: '留' }, '', '走'], gameOver: 'true', state: 'oops' }),
    );
    expect(r.narrative).toBe('第一段\n\n第二段');
    expect(r.dialogue).toEqual([
      { speaker: '许老师', text: '坐下。' },
      { speaker: '周屿', text: '来打球！' },
    ]);
    expect(r.choices).toEqual(['走', '留']);
    expect(r.gameOver).toBe(true);
    expect(r.state).toEqual({});
  });

  it('gameOver 时不补默认选项', () => {
    const r = parseGmResponse('{"narrative": "终。", "choices": [], "gameOver": true}');
    expect(r.gameOver).toBe(true);
    expect(r.choices).toEqual([]);
  });
});

describe('tolerantParse', () => {
  it('处理数字、布尔、嵌套与注释', () => {
    const { value } = tolerantParse('{a: +5, b: -2.5, c: true, d: null, // 注释\n e: [1, 2, {f: "x"}]}');
    expect(value).toEqual({ a: 5, b: -2.5, c: true, d: null, e: [1, 2, { f: 'x' }] });
  });
  it('深度嵌套与超长输入不会卡死', () => {
    expect(() => tolerantParse('['.repeat(5000))).not.toThrow();
    expect(() => tolerantParse('{"a":'.repeat(3000))).not.toThrow();
  });
});

describe('extractPartialNarrative', () => {
  const full = '```json\n{"narrative": "第一段。\\n\\n他说：\\"好。\\"", "dialogue": [], "choices": ["继续"]}';

  it('随着文本增长逐步给出叙事', () => {
    let prev = '';
    let done = false;
    for (let i = 1; i <= full.length; i++) {
      const r = extractPartialNarrative(full.slice(0, i));
      expect(r.text.startsWith(prev) || prev.startsWith(r.text)).toBe(true);
      expect(r.text.length).toBeGreaterThanOrEqual(prev.length);
      prev = r.text;
      done = r.done;
    }
    expect(prev).toBe('第一段。\n\n他说："好。"');
    expect(done).toBe(true);
  });

  it('narrative 尚未出现时返回空', () => {
    expect(extractPartialNarrative('').text).toBe('');
    expect(extractPartialNarrative('```json\n{"narr').text).toBe('');
    expect(extractPartialNarrative('{"narrative": ').text).toBe('');
  });

  it('不完整的转义序列不会输出半个字符', () => {
    expect(extractPartialNarrative('{"narrative": "你好\\').text).toBe('你好');
    expect(extractPartialNarrative('{"narrative": "你好\\u4e').text).toBe('你好');
    expect(extractPartialNarrative('{"narrative": "你好\\u4e16').text).toBe('你好世');
  });

  it('模型直接输出散文时原样显示', () => {
    expect(extractPartialNarrative('夜色渐深，你').text).toBe('夜色渐深，你');
  });
});
