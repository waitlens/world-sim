import { useEffect, useRef, useState } from 'react';
import type { ProviderId, Settings } from '../core/types';
import { clearKeys } from '../core/storage';
import { GEMINI_MODELS } from '../llm/gemini';
import { PROVIDER_NAMES, isAbort, testConnection } from '../llm';
import { Modal } from './Modal';
import { closeSettings, toast, updateSettings, useSettings, useSettingsOpen } from './store';

type TestState = { status: 'idle' | 'running' | 'ok' | 'error'; text: string };

export function SettingsDialog() {
  const open = useSettingsOpen();
  const settings = useSettings();
  const [test, setTest] = useState<TestState>({ status: 'idle', text: '' });
  const [showKey, setShowKey] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      setTest({ status: 'idle', text: '' });
      setShowKey(false);
    }
  }, [open]);

  const patch = (p: Partial<Settings>) => {
    updateSettings({ ...settings, ...p });
    setTest({ status: 'idle', text: '' });
  };

  const runTest = async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setTest({ status: 'running', text: '正在连接…' });
    try {
      const reply = await testConnection(settings, ac.signal);
      setTest({ status: 'ok', text: `连接成功：${reply}` });
    } catch (e) {
      if (isAbort(e)) return;
      setTest({ status: 'error', text: e instanceof Error ? e.message : '连接失败' });
    }
  };

  const onClearKeys = () => {
    const s = clearKeys();
    updateSettings(s);
    setTest({ status: 'idle', text: '' });
    toast('已清除本机保存的所有密钥', 'success');
  };

  const p = settings.provider;
  const hasKey = !!(settings.gemini.key || settings.openai.key);

  return (
    <Modal
      open={open}
      title="设置"
      onClose={closeSettings}
      variant="sheet"
      testId="settings"
      footer={
        <button className="btn btn-primary btn-block" onClick={closeSettings} data-testid="settings-done">
          完成
        </button>
      }
    >
      <label className="field">
        <span className="field-label">AI 主持人</span>
        <select value={p} onChange={(e) => patch({ provider: e.target.value as ProviderId })} data-testid="provider-select">
          <option value="gemini">{PROVIDER_NAMES.gemini}</option>
          <option value="openai">{PROVIDER_NAMES.openai}</option>
          <option value="demo">{PROVIDER_NAMES.demo}</option>
        </select>
      </label>

      {p === 'gemini' && (
        <div className="field-group" data-testid="gemini-fields">
          <label className="field">
            <span className="field-label">Gemini API 密钥</span>
            <div className="input-row">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.gemini.key}
                onChange={(e) => patch({ gemini: { ...settings.gemini, key: e.target.value } })}
                placeholder="在 Google AI Studio 获取，形如 AIza…"
                autoComplete="off"
                spellCheck={false}
                data-testid="gemini-key"
              />
              <button className="btn btn-ghost" type="button" onClick={() => setShowKey((v) => !v)}>
                {showKey ? '隐藏' : '显示'}
              </button>
            </div>
          </label>
          <label className="field">
            <span className="field-label">模型</span>
            <input list="gemini-models" value={settings.gemini.model} onChange={(e) => patch({ gemini: { ...settings.gemini, model: e.target.value } })} placeholder="gemini-3.8-flash" spellCheck={false} data-testid="gemini-model" />
            <datalist id="gemini-models">
              {GEMINI_MODELS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <span className="field-hint">可从列表选择，也可以直接输入任意模型名称。</span>
          </label>
        </div>
      )}

      {p === 'openai' && (
        <div className="field-group" data-testid="openai-fields">
          <label className="field">
            <span className="field-label">Base URL</span>
            <input value={settings.openai.baseUrl} onChange={(e) => patch({ openai: { ...settings.openai, baseUrl: e.target.value } })} placeholder="https://api.openai.com/v1" spellCheck={false} inputMode="url" />
          </label>
          <label className="field">
            <span className="field-label">API 密钥</span>
            <div className="input-row">
              <input type={showKey ? 'text' : 'password'} value={settings.openai.key} onChange={(e) => patch({ openai: { ...settings.openai, key: e.target.value } })} placeholder="sk-…" autoComplete="off" spellCheck={false} />
              <button className="btn btn-ghost" type="button" onClick={() => setShowKey((v) => !v)}>
                {showKey ? '隐藏' : '显示'}
              </button>
            </div>
          </label>
          <label className="field">
            <span className="field-label">模型</span>
            <input value={settings.openai.model} onChange={(e) => patch({ openai: { ...settings.openai, model: e.target.value } })} placeholder="模型名称" spellCheck={false} />
            <span className="field-hint">适用于任何兼容 /chat/completions 的服务（需允许浏览器跨域访问）。</span>
          </label>
        </div>
      )}

      {p === 'demo' && (
        <div className="note" data-testid="demo-note">
          演示模式使用内置脚本扮演主持人，无需密钥、无需联网，适合快速体验界面与玩法。想要真正自由的 AI 推演，请切换到 Google Gemini 或 OpenAI 兼容接口并填入你自己的密钥。
        </div>
      )}

      {p !== 'demo' && (
        <label className="field">
          <span className="field-label">创造性（temperature）：{settings.temperature.toFixed(1)}</span>
          <input type="range" min={0} max={1.5} step={0.1} value={settings.temperature} onChange={(e) => patch({ temperature: Number(e.target.value) })} />
        </label>
      )}

      <div className="btn-row">
        <button className="btn" onClick={runTest} disabled={test.status === 'running'} data-testid="test-connection">
          {test.status === 'running' ? '测试中…' : '测试连接'}
        </button>
        <button className="btn btn-danger-ghost" onClick={onClearKeys} disabled={!hasKey} data-testid="clear-keys">
          清除密钥
        </button>
      </div>
      {test.status !== 'idle' && (
        <div className={`test-result test-${test.status}`} data-testid="test-result">
          {test.text}
        </div>
      )}

      <div className="note note-muted">
        🔒 密钥只保存在你这台设备的浏览器本地存储（localStorage）里，并且只会从浏览器直接发送给你所选择的模型服务商，不经过任何中间服务器。请勿在公共设备上保存密钥。
      </div>
    </Modal>
  );
}
