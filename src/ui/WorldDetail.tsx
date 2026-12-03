import { useMemo, useState } from 'react';
import type { SessionMeta } from '../core/types';
import { createSession } from '../core/session';
import { deleteSession, listSessions, loadSlots, saveSession } from '../core/storage';
import { getWorld } from '../worlds';
import { missingKey } from '../llm';
import { Header } from './Header';
import { ConfirmDialog } from './Modal';
import { Cover } from './WorldCard';
import { bumpData, fmtCount, navigate, openSettings, timeAgo, toast, useDataVersion, useSettings } from './store';

export function WorldDetail({ id }: { id: string }) {
  const version = useDataVersion();
  const settings = useSettings();
  const world = useMemo(() => getWorld(id), [id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const [setup, setSetup] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<SessionMeta | null>(null);

  const saves = useMemo(() => listSessions().filter((m) => m.worldId === id), [id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const slots = useMemo(() => loadSlots(id), [id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!world) {
    return (
      <div className="page">
        <Header back />
        <main className="container">
          <div className="empty">找不到这个世界，它可能已经被删除了。</div>
          <button className="btn btn-primary" onClick={() => navigate('/')}>
            返回大厅
          </button>
        </main>
      </div>
    );
  }

  const value = (key: string, def?: string) => setup[key] ?? def ?? '';
  const start = () => {
    const input: Record<string, string> = {};
    for (const f of world.setup) input[f.key] = value(f.key, f.default).trim();
    const session = createSession(world, input);
    saveSession(session);
    bumpData();
    navigate(`/play/${session.id}`);
  };

  const loadSlot = (i: number) => {
    const entry = slots[i];
    if (!entry) return;
    const copy = { ...entry.session, undo: [] };
    saveSession(copy);
    bumpData();
    navigate(`/play/${copy.id}`);
  };

  const needKey = missingKey(settings);

  return (
    <div className="page detail" data-testid="world-detail">
      <Header back />
      <main className="container container-narrow">
        <Cover world={world} className="cover-hero" />
        <h1 className="detail-title">{world.title}</h1>
        <div className="tag-row">
          {world.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
          {!world.custom && (
            <span className="world-meta world-meta-inline" title="示例数据">
              🔥 {fmtCount(world.playCount)} · ⭐ {world.rating.toFixed(1)} <small>（示例数据）</small>
            </span>
          )}
        </div>
        <p className="detail-desc">{world.description}</p>

        {world.stats.length > 0 && (
          <section className="detail-block">
            <h2>初始属性</h2>
            <div className="stat-preview">
              {world.stats.map((s) => (
                <span key={s.key} className="stat-pill">
                  {s.key}
                  <b>
                    {String(s.initial)}
                    {s.unit ?? ''}
                  </b>
                </span>
              ))}
            </div>
            {world.turnUnit && <p className="muted small">每回合 ≈ {world.turnUnit.split('（')[0]}</p>}
          </section>
        )}

        <section className="detail-block card start-card">
          <h2>开始新游戏</h2>
          {world.setup.map((f) => (
            <div key={f.key} className="field">
              <span className="field-label">{f.label}</span>
              {f.type === 'select' && f.options ? (
                <div className="option-grid" role="radiogroup" aria-label={f.label}>
                  {f.options.map((o) => {
                    const active = value(f.key, f.default) === o.value;
                    return (
                      <button key={o.value} type="button" role="radio" aria-checked={active} className={`option ${active ? 'option-active' : ''}`} onClick={() => setSetup((s) => ({ ...s, [f.key]: o.value }))} data-testid={`setup-${f.key}-${o.value}`}>
                        <strong>{o.label}</strong>
                        {o.desc && <small>{o.desc}</small>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <input value={value(f.key, f.default)} onChange={(e) => setSetup((s) => ({ ...s, [f.key]: e.target.value }))} placeholder={f.placeholder} maxLength={24} data-testid={`setup-${f.key}`} />
              )}
            </div>
          ))}
          {needKey && (
            <div className="note note-warn" data-testid="need-key">
              当前选择的 AI 主持人还没有填写密钥。
              <button className="link" onClick={openSettings}>
                打开设置
              </button>
              填写密钥，或切换到「演示模式」直接体验。
            </div>
          )}
          <button className="btn btn-primary btn-block btn-lg" onClick={start} data-testid="start-game">
            ▶ 开始新游戏
          </button>
        </section>

        {(saves.length > 0 || slots.some(Boolean)) && (
          <section className="detail-block">
            <h2>已有存档</h2>
            <div className="save-list">
              {saves.map((m) => (
                <div key={m.id} className="card save-row" data-testid="save-row">
                  <button className="save-main" onClick={() => navigate(`/play/${m.id}`)}>
                    <strong>
                      自动存档 · 第 {m.turnCount + 1} 回合{m.gameOver ? '（已完结）' : ''}
                    </strong>
                    <small>
                      {m.date} · {timeAgo(m.updatedAt)}
                    </small>
                  </button>
                  <button className="icon-btn icon-btn-sm" onClick={() => setPending(m)} aria-label="删除存档">
                    🗑
                  </button>
                </div>
              ))}
              {slots.map((e, i) =>
                e ? (
                  <div key={i} className="card save-row" data-testid="slot-row">
                    <button className="save-main" onClick={() => loadSlot(i)}>
                      <strong>
                        手动槽位 {i + 1} · 第 {e.session.turns.length} 回合
                      </strong>
                      <small>
                        {e.session.state.date} · {timeAgo(e.savedAt)}
                      </small>
                    </button>
                    <span className="chev">›</span>
                  </div>
                ) : null,
              )}
            </div>
          </section>
        )}
      </main>
      <ConfirmDialog
        open={!!pending}
        title="删除存档"
        message="确定删除这份存档吗？此操作无法撤销。"
        confirmText="删除"
        danger
        onConfirm={() => {
          if (pending) deleteSession(pending.id);
          setPending(null);
          bumpData();
          toast('存档已删除');
        }}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
