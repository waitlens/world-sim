import type { GmDialogue, GmResponse, StatePatch } from './types';
import { tolerantParse } from './tolerantJson';

export const DEFAULT_CHOICES = ['继续', '观察四周', '稍作休息'];

/** 两个行动文本是否相同（忽略空白与首尾标点） */
export function sameAction(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/[\s。．.！!，,、]+/g, '');
  return norm(a) === norm(b);
}

const KNOWN_KEYS = ['narrative', 'dialogue', 'choices', 'state', 'gameOver'];

function stripFences(text: string): string {
  let t = text.replace(/^﻿/, '').trim();
  const m = t.match(/```(?:json|JSON|js|javascript)?\s*([\s\S]*?)(?:```|$)/);
  if (m && m[1].includes('{')) t = m[1].trim();
  return t;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(toText).filter(Boolean).join('\n\n');
  if (isObj(v)) {
    if (typeof v.text === 'string') return v.text;
    if (typeof v.content === 'string') return v.content;
  }
  return '';
}

function normDialogue(v: unknown): GmDialogue[] {
  if (!Array.isArray(v)) return [];
  const out: GmDialogue[] = [];
  for (const item of v) {
    if (isObj(item)) {
      const speaker = toText(item.speaker ?? item.name ?? item.npc).trim();
      const text = toText(item.text ?? item.line ?? item.content).trim();
      if (text) out.push({ speaker: speaker || '？？？', text });
    } else if (typeof item === 'string') {
      const m = item.match(/^\s*([^：:]{1,16})[：:]\s*([\s\S]+)$/);
      if (m) out.push({ speaker: m[1].trim(), text: m[2].trim() });
      else if (item.trim()) out.push({ speaker: '？？？', text: item.trim() });
    }
    if (out.length >= 12) break;
  }
  return out;
}

function normChoices(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    const t = toText(item).trim().replace(/^\d+[.、)]\s*/, '');
    if (t && !out.includes(t)) out.push(t.slice(0, 80));
    if (out.length >= 6) break;
  }
  return out;
}

function normGameOver(v: unknown): boolean {
  return v === true || v === 'true' || v === 1;
}

function fromObject(obj: Record<string, unknown>, quality: GmResponse['quality']): GmResponse {
  const gameOver = normGameOver(obj.gameOver ?? obj.game_over ?? obj.gameover);
  let choices = normChoices(obj.choices ?? obj.options);
  if (!choices.length && !gameOver) choices = DEFAULT_CHOICES.slice();
  const narrative = toText(obj.narrative ?? obj.story ?? obj.text).trim();
  return {
    narrative: narrative || '（主持人沉默了片刻，世界仍在继续运转。）',
    dialogue: normDialogue(obj.dialogue ?? obj.dialogues),
    choices,
    state: isObj(obj.state) ? (obj.state as StatePatch) : {},
    gameOver,
    quality,
  };
}

function fallback(text: string): GmResponse {
  const cleaned = text
    .replace(/```[a-zA-Z]*/g, '')
    .replace(/```/g, '')
    .trim();
  return {
    narrative: cleaned || '（主持人沉默了片刻，世界仍在继续运转。）',
    dialogue: [],
    choices: DEFAULT_CHOICES.slice(),
    state: {},
    gameOver: false,
    quality: 'fallback',
  };
}

/** 在文本里找出最外层的协议 JSON 对象的起点候选 */
function candidateStarts(t: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < t.length && out.length < 6; i++) if (t[i] === '{') out.push(i);
  return out;
}

/**
 * 解析 GM 回复。永不抛异常：
 * 1. 去掉 ``` 围栏，尝试严格 JSON.parse；
 * 2. 失败则用宽容解析器修复（尾逗号 / 单引号 / 弯引号 / 裸换行 / 截断…）；
 * 3. 仍失败则把原文当作叙事，附默认选项。
 */
export function parseGmResponse(raw: unknown): GmResponse {
  try {
    const text = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
    if (!text.trim()) return fallback('');
    const t = stripFences(text);

    // 严格解析
    const first = t.indexOf('{');
    const last = t.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        const obj = JSON.parse(t.slice(first, last + 1));
        if (isObj(obj) && KNOWN_KEYS.some((k) => k in obj)) return fromObject(obj, 'ok');
      } catch {
        /* 进入修复流程 */
      }
    }

    // 宽容解析
    for (const start of candidateStarts(t)) {
      const { value } = tolerantParse(t, start);
      if (isObj(value) && KNOWN_KEYS.some((k) => k in value)) {
        const res = fromObject(value, 'repaired');
        if (toText(value.narrative ?? value.story ?? value.text).trim() || res.dialogue.length) return res;
      }
    }
    return fallback(text);
  } catch {
    return fallback(typeof raw === 'string' ? raw : '');
  }
}

/**
 * 从（可能不完整的）流式 JSON 文本中提取 narrative 字段当前已收到的部分。
 * 若文本看起来不是 JSON（模型直接输出了散文），则原样返回。
 */
export function extractPartialNarrative(text: string): { text: string; done: boolean } {
  const m = /["'“]?narrative["'”]?\s*[:：]\s*"/.exec(text);
  if (!m) {
    const t = text.trimStart();
    if (!t || t.startsWith('{') || t.startsWith('`') || t.startsWith('[')) return { text: '', done: false };
    return { text, done: false };
  }
  let i = m.index + m[0].length;
  let out = '';
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      const n = text[i + 1];
      if (n === undefined) break; // 转义序列尚未到齐
      if (n === 'u') {
        const hex = text.slice(i + 2, i + 6);
        if (hex.length < 4) break;
        if (/^[0-9a-fA-F]{4}$/.test(hex)) out += String.fromCharCode(parseInt(hex, 16));
        i += 5;
        continue;
      }
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '' : n === 'b' || n === 'f' ? '' : n;
      i++;
      continue;
    }
    if (c === '"') {
      // 与宽容解析器一致的启发式：引号后紧跟结构符才算结束
      let k = i + 1;
      while (k < text.length && /\s/.test(text[k])) k++;
      if (k >= text.length) return { text: out, done: false };
      if (/[,}\]，]/.test(text[k])) return { text: out, done: true };
    }
    out += c;
  }
  return { text: out, done: false };
}
