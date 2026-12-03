import { describe, it, expect } from 'vitest';
import { normalizeGeminiModel } from '../src/llm/gemini';
describe('normalizeGeminiModel', () => {
  it('turns display names into model ids', () => {
    expect(normalizeGeminiModel('Gemini 4 Argon')).toBe('gemini-4-argon');
    expect(normalizeGeminiModel(' models/Gemini-4-Neon ')).toBe('gemini-4-neon');
    expect(normalizeGeminiModel('')).toBe('gemini-3.8-flash');
    expect(normalizeGeminiModel('gemini-3.8-flash')).toBe('gemini-3.8-flash');
  });
});
