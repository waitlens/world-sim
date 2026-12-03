// 宽容 JSON 解析器：处理 LLM 常见的格式错误。
// 支持：尾逗号、单引号、弯引号定界、未加引号的键、字符串内裸换行、
// 字符串内未转义的双引号（启发式）、被截断的输出（自动闭合）。永不抛异常。

const OPEN_QUOTES: Record<string, string> = { '"': '"', "'": "'", '“': '”', '‘': '’', '”': '”' };
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '/': '/', '\\': '\\', '"': '"', "'": "'" };

export interface TolerantResult {
  value: unknown;
  end: number;
  /** 是否读到了输入末尾才被迫结束（截断） */
  truncated: boolean;
}

class Parser {
  i: number;
  truncated = false;
  depth = 0;
  constructor(private s: string, start: number) {
    this.i = start;
  }

  private ws() {
    const s = this.s;
    for (;;) {
      const c = s[this.i];
      if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '﻿' || c === ' ' || c === '　') this.i++;
      else if (c === '/' && s[this.i + 1] === '/') {
        while (this.i < s.length && s[this.i] !== '\n') this.i++;
      } else break;
    }
  }

  value(): unknown {
    this.ws();
    const c = this.s[this.i];
    if (c === undefined) {
      this.truncated = true;
      return null;
    }
    if (c === '{') return this.object();
    if (c === '[') return this.array();
    if (c in OPEN_QUOTES) return this.string();
    return this.bare();
  }

  private object(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    this.i++; // {
    if (++this.depth > 64) return out;
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === undefined) {
        this.truncated = true;
        break;
      }
      if (c === '}') {
        this.i++;
        break;
      }
      if (c === ',' || c === '，') {
        this.i++;
        continue;
      }
      if (c === ']') {
        // 错位的括号：视为对象结束
        break;
      }
      let key: string;
      if (c in OPEN_QUOTES) key = this.string();
      else {
        const st = this.i;
        while (this.i < this.s.length && !/[:：,}\n]/.test(this.s[this.i])) this.i++;
        key = this.s.slice(st, this.i).trim();
      }
      this.ws();
      const sep = this.s[this.i];
      if (sep === ':' || sep === '：' || sep === '=') {
        this.i++;
        const before = this.i;
        const v = this.value();
        if (this.i === before && this.i >= this.s.length) {
          this.truncated = true;
          break;
        }
        if (key) out[key] = v;
      } else if (sep === undefined) {
        this.truncated = true;
        break;
      } else if (key === '') {
        this.i++; // 跳过无法识别的字符，避免死循环
      }
    }
    this.depth--;
    return out;
  }

  private array(): unknown[] {
    const out: unknown[] = [];
    this.i++; // [
    if (++this.depth > 64) return out;
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === undefined) {
        this.truncated = true;
        break;
      }
      if (c === ']') {
        this.i++;
        break;
      }
      if (c === ',' || c === '，') {
        this.i++;
        continue;
      }
      if (c === '}') break; // 错位：数组缺少 ]
      const before = this.i;
      const v = this.value();
      if (this.i === before) {
        this.i++;
        continue;
      }
      out.push(v);
    }
    this.depth--;
    return out;
  }

  /** 判断位置 j 处的引号之后是否是合法的 JSON 结构符（据此决定它是不是字符串终止符） */
  private looksLikeEnd(j: number): boolean {
    const s = this.s;
    let k = j + 1;
    while (k < s.length && /[ \t\r\n]/.test(s[k])) k++;
    if (k >= s.length) return true;
    const c = s[k];
    if (c === '}' || c === ']' || c === ':' || c === '：') return true;
    if (c === ',' || c === '，') {
      // 逗号之后应当是新的键 / 值 / 结束符
      k++;
      while (k < s.length && /[ \t\r\n]/.test(s[k])) k++;
      if (k >= s.length) return true;
      return /["'“‘{}\[\]\-\dA-Za-z_]/.test(s[k]);
    }
    return false;
  }

  private string(): string {
    const s = this.s;
    const open = s[this.i];
    const close = OPEN_QUOTES[open];
    this.i++;
    let out = '';
    for (;;) {
      const c = s[this.i];
      if (c === undefined) {
        this.truncated = true;
        break;
      }
      if (c === '\\') {
        const n = s[this.i + 1];
        if (n === undefined) {
          this.i++;
          this.truncated = true;
          break;
        }
        if (n === 'u') {
          const hex = s.slice(this.i + 2, this.i + 6);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            this.i += 6;
          } else {
            this.i += 2;
          }
          continue;
        }
        out += n in ESCAPES ? ESCAPES[n] : n;
        this.i += 2;
        continue;
      }
      if (c === close && this.looksLikeEnd(this.i)) {
        this.i++;
        break;
      }
      out += c;
      this.i++;
    }
    return out;
  }

  private bare(): unknown {
    const s = this.s;
    const st = this.i;
    while (this.i < s.length && !/[,}\]\n]/.test(s[this.i])) this.i++;
    if (this.i >= s.length) this.truncated = true;
    const tok = s.slice(st, this.i).trim();
    if (tok === 'true' || tok === 'True') return true;
    if (tok === 'false' || tok === 'False') return false;
    if (tok === 'null' || tok === 'None' || tok === 'undefined' || tok === '') return null;
    const num = Number(tok.replace(/^\+/, ''));
    if (tok !== '' && Number.isFinite(num)) return num;
    return tok;
  }
}

/** 从 start 位置开始宽容地解析一个 JSON 值 */
export function tolerantParse(text: string, start = 0): TolerantResult {
  const p = new Parser(text, start);
  let value: unknown = null;
  try {
    value = p.value();
  } catch {
    value = null;
  }
  return { value, end: p.i, truncated: p.truncated };
}
