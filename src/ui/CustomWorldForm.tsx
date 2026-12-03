import { useState } from 'react';
import { CATEGORIES, type CustomWorldData } from '../core/types';
import { loadCustomWorlds, newId, saveCustomWorlds } from '../core/storage';
import { newCustomWorldData } from '../worlds/custom';
import { Header } from './Header';
import { bumpData, navigate, toast } from './store';

const TAG_OPTIONS = CATEGORIES.filter((c) => c !== '自定义');

export function CustomWorldForm({ editId }: { editId?: string }) {
  const [data, setData] = useState<CustomWorldData>(() => {
    const existing = editId ? loadCustomWorlds().find((w) => w.id === editId) : undefined;
    return existing ? { ...existing, stats: existing.stats.map((s) => ({ ...s })) } : newCustomWorldData();
  });
  const [error, setError] = useState('');
  const set = <K extends keyof CustomWorldData>(key: K, value: CustomWorldData[K]) => setData((d) => ({ ...d, [key]: value }));

  const toggleTag = (t: string) => set('tags', data.tags.includes(t) ? data.tags.filter((x) => x !== t) : [...data.tags, t].slice(0, 5));
  const setStat = (i: number, patch: Partial<{ name: string; value: string }>) => set('stats', data.stats.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const save = (play: boolean) => {
    const title = data.title.trim();
    if (!title) {
      setError('请先给世界起一个标题。');
      return;
    }
    if (!data.setting.trim() && !data.opening.trim()) {
      setError('请至少填写「世界设定」或「开场白」，主持人才知道故事从哪里开始。');
      return;
    }
    const list = loadCustomWorlds();
    const record: CustomWorldData = {
      ...data,
      title,
      id: data.id || `custom-${newId()}`,
      createdAt: data.createdAt || Date.now(),
      tags: Array.from(new Set(['自定义', ...data.tags])),
      stats: data.stats.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), value: s.value.trim() })),
    };
    const idx = list.findIndex((w) => w.id === record.id);
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    saveCustomWorlds(list);
    bumpData();
    toast(idx >= 0 ? '世界已更新' : '世界已创建', 'success');
    navigate(play ? `/world/${encodeURIComponent(record.id)}` : '/');
  };

  return (
    <div className="page" data-testid="custom-form">
      <Header back />
      <main className="container container-narrow">
        <h1 className="detail-title">{editId ? '编辑世界' : '创建世界'}</h1>
        <p className="muted">写下设定，AI 主持人会据此扮演整个世界。内容只保存在你的浏览器里。</p>

        <div className="card form-card">
          <label className="field">
            <span className="field-label">标题 *</span>
            <input value={data.title} onChange={(e) => set('title', e.target.value)} placeholder="例如：蒸汽群岛" maxLength={30} data-testid="cw-title" />
          </label>
          <label className="field">
            <span className="field-label">简介</span>
            <input value={data.blurb} onChange={(e) => set('blurb', e.target.value)} placeholder="一句话介绍，显示在卡片上" maxLength={80} data-testid="cw-blurb" />
          </label>
          <label className="field">
            <span className="field-label">世界设定</span>
            <textarea value={data.setting} onChange={(e) => set('setting', e.target.value)} placeholder="时代、地点、势力、氛围……写得越具体，主持人演得越好。" rows={4} maxLength={2000} data-testid="cw-setting" />
          </label>
          <label className="field">
            <span className="field-label">你的角色</span>
            <input value={data.role} onChange={(e) => set('role', e.target.value)} placeholder="例如：一艘走私飞艇的年轻船长" maxLength={200} data-testid="cw-role" />
          </label>
          <label className="field">
            <span className="field-label">规则 / 玩法</span>
            <textarea value={data.rules} onChange={(e) => set('rules', e.target.value)} placeholder="每回合代表多久？胜负条件？有什么特别的机制？" rows={3} maxLength={1000} data-testid="cw-rules" />
          </label>

          <div className="field">
            <span className="field-label">标签（可多选）</span>
            <div className="chips chips-wrap">
              {TAG_OPTIONS.map((t) => (
                <button key={t} type="button" className={`chip ${data.tags.includes(t) ? 'chip-active' : ''}`} onClick={() => toggleTag(t)} aria-pressed={data.tags.includes(t)} data-testid={`cw-tag-${t}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">初始属性</span>
            <div className="stat-editor">
              {data.stats.map((s, i) => (
                <div key={i} className="stat-edit-row">
                  <input value={s.name} onChange={(e) => setStat(i, { name: e.target.value })} placeholder="属性名" maxLength={12} aria-label="属性名" />
                  <input value={s.value} onChange={(e) => setStat(i, { value: e.target.value })} placeholder="初始值" maxLength={20} aria-label="初始值" />
                  <button type="button" className="icon-btn icon-btn-sm" onClick={() => set('stats', data.stats.filter((_, j) => j !== i))} aria-label="删除属性">
                    ✕
                  </button>
                </div>
              ))}
              {data.stats.length < 10 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('stats', [...data.stats, { name: '', value: '' }])} data-testid="cw-add-stat">
                  ＋ 添加属性
                </button>
              )}
            </div>
            <span className="field-hint">0–100 之间的数字会显示为进度条，其他数字显示为数值，文字显示为文本。</span>
          </div>

          <label className="field">
            <span className="field-label">开场白（可选）</span>
            <textarea value={data.opening} onChange={(e) => set('opening', e.target.value)} placeholder="留空则根据世界设定自动生成一段开场。" rows={3} maxLength={1500} data-testid="cw-opening" />
          </label>

          {error && (
            <div className="note note-warn" data-testid="cw-error">
              {error}
            </div>
          )}
          <div className="btn-row">
            <button className="btn" onClick={() => navigate('/')}>
              取消
            </button>
            <button className="btn" onClick={() => save(false)} data-testid="cw-save">
              保存
            </button>
            <button className="btn btn-primary" onClick={() => save(true)} data-testid="cw-save-play">
              保存并进入
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
