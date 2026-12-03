import { useMemo, useState } from 'react';
import { CATEGORIES, type SessionMeta, type WorldDef } from '../core/types';
import { deleteSession, getPlayStats, listSessions, loadCustomWorlds, saveCustomWorlds } from '../core/storage';
import { BUILTIN_WORLDS, COLLECTIONS, getAllWorlds } from '../worlds';
import { Header } from './Header';
import { ConfirmDialog } from './Modal';
import { WorldCard } from './WorldCard';
import { bumpData, navigate, timeAgo, toast, useDataVersion } from './store';

type Pending = { kind: 'session'; meta: SessionMeta } | { kind: 'world'; world: WorldDef } | null;

export function Gallery() {
  const version = useDataVersion();
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('全部');
  const [pending, setPending] = useState<Pending>(null);

  const { worlds, stats, sessions } = useMemo(
    () => ({ worlds: getAllWorlds(), stats: getPlayStats(), sessions: listSessions() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );

  const q = search.trim().toLowerCase();
  const match = (w: WorldDef) => (tag === '全部' || w.tags.includes(tag)) && (!q || [w.title, w.blurb, w.description, ...w.tags].join(' ').toLowerCase().includes(q));
  const filtering = q !== '' || tag !== '全部';
  const filtered = worlds.filter(match);
  const builtin = BUILTIN_WORLDS.filter(match);
  const hot = [...builtin].sort((a, b) => b.playCount - a.playCount);
  const mostTurns = [...builtin].sort((a, b) => (stats[b.id] ?? 0) - (stats[a.id] ?? 0) || b.rating - a.rating || b.playCount - a.playCount);
  const mine = worlds.filter((w) => w.custom);
  const turnsOf = (w: WorldDef) => stats[w.id] ?? 0;

  const confirmDelete = () => {
    if (!pending) return;
    if (pending.kind === 'session') {
      deleteSession(pending.meta.id);
      toast('存档已删除');
    } else {
      saveCustomWorlds(loadCustomWorlds().filter((w) => w.id !== pending.world.id));
      toast('世界已删除');
    }
    setPending(null);
    bumpData();
  };

  const card = (w: WorldDef, compact = false) => (
    <WorldCard
      key={w.id}
      world={w}
      localTurns={turnsOf(w)}
      compact={compact}
      onEdit={w.custom ? () => navigate(`/edit/${encodeURIComponent(w.id)}`) : undefined}
      onDelete={w.custom ? () => setPending({ kind: 'world', world: w }) : undefined}
    />
  );

  return (
    <div className="page gallery" data-testid="gallery">
      <Header search={search} onSearch={setSearch} />
      <main className="container">
        {!filtering && (
          <section className="hero">
            <div>
              <h1>
                一切皆可<span className="grad-text">模拟</span>
              </h1>
              <p>挑一个世界，AI 主持人为你推演每一步。人生、战争、校园、商战——或者，亲手创造一个。</p>
            </div>
            <button className="btn btn-primary" onClick={() => navigate('/create')} data-testid="create-world">
              ＋ 创建世界
            </button>
          </section>
        )}

        <nav className="chips" aria-label="分类筛选" data-testid="tag-chips">
          {['全部', ...CATEGORIES].map((c) => (
            <button key={c} className={`chip ${tag === c ? 'chip-active' : ''}`} onClick={() => setTag(c)} data-testid={`chip-${c}`}>
              {c}
            </button>
          ))}
        </nav>

        {filtering ? (
          <section className="section">
            <div className="section-head">
              <h2>筛选结果</h2>
              <span className="section-sub">{filtered.length} 个世界</span>
            </div>
            {filtered.length ? <div className="grid">{filtered.map((w) => card(w))}</div> : <div className="empty">没有找到匹配的世界。换个关键词，或者自己创建一个？</div>}
          </section>
        ) : (
          <>
            {sessions.length > 0 && (
              <section className="section" data-testid="section-continue">
                <div className="section-head">
                  <h2>继续游戏</h2>
                  <span className="section-sub">最近的存档</span>
                </div>
                <div className="hscroll">
                  {sessions.slice(0, 8).map((m) => {
                    const w = worlds.find((x) => x.id === m.worldId);
                    return (
                      <div key={m.id} className="card continue-card" data-testid="continue-card">
                        <button className="continue-main" onClick={() => navigate(`/play/${m.id}`)}>
                          <span className="continue-emoji" style={w ? { background: `linear-gradient(135deg, ${w.cover[0]}, ${w.cover[1]})` } : undefined}>
                            {w?.emoji ?? '📜'}
                          </span>
                          <span className="continue-text">
                            <strong>{m.worldTitle}</strong>
                            <small>
                              第 {m.turnCount + 1} 回合 · {m.date}
                              {m.gameOver ? ' · 已完结' : ''}
                            </small>
                            <small className="muted">{timeAgo(m.updatedAt)}</small>
                          </span>
                        </button>
                        <button className="icon-btn icon-btn-sm" onClick={() => setPending({ kind: 'session', meta: m })} aria-label="删除存档" data-testid="delete-session">
                          🗑
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="section" data-testid="section-hot">
              <div className="section-head">
                <h2>🔥 热门</h2>
                <span className="section-sub">热度与评分为示例数据</span>
              </div>
              <div className="grid">{hot.map((w) => card(w))}</div>
            </section>

            <section className="section" data-testid="section-turns">
              <div className="section-head">
                <h2>⏳ 最多回合</h2>
                <span className="section-sub">按你在本机游玩的回合数排序</span>
              </div>
              <div className="hscroll">{mostTurns.slice(0, 6).map((w) => card(w, true))}</div>
            </section>

            <section className="section" data-testid="section-mine">
              <div className="section-head">
                <h2>✍️ 我的世界</h2>
                <button className="btn btn-ghost btn-sm" onClick={() => navigate('/create')}>
                  ＋ 创建世界
                </button>
              </div>
              {mine.length ? (
                <div className="grid">{mine.map((w) => card(w))}</div>
              ) : (
                <button className="empty empty-action" onClick={() => navigate('/create')}>
                  还没有自定义世界。写下设定、角色与规则，几分钟就能开一个只属于你的世界 →
                </button>
              )}
            </section>

            <section className="section" data-testid="section-collections">
              <div className="section-head">
                <h2>📚 合集</h2>
              </div>
              <div className="collections">
                {COLLECTIONS.map((c) => (
                  <div key={c.id} className="card collection" data-testid="collection">
                    <div className="collection-head">
                      <span className="collection-emoji">{c.emoji}</span>
                      <div>
                        <h3>「{c.title}」</h3>
                        <p>{c.desc}</p>
                      </div>
                    </div>
                    <div className="collection-items">
                      {c.worldIds.map((id) => {
                        const w = BUILTIN_WORLDS.find((x) => x.id === id);
                        if (!w) return null;
                        return (
                          <button key={id} className="collection-item" onClick={() => navigate(`/world/${id}`)}>
                            <span className="continue-emoji" style={{ background: `linear-gradient(135deg, ${w.cover[0]}, ${w.cover[1]})` }}>
                              {w.emoji}
                            </span>
                            <span>{w.title}</span>
                            <span className="chev">›</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        <footer className="footer">
          <p>万界 Sim · 纯前端静态应用，存档与密钥仅保存在你的浏览器中。</p>
          <p>图库中的热度（🔥）与评分（⭐）均为示例数据。AI 生成内容可能不准确，请理性看待。</p>
        </footer>
      </main>

      <ConfirmDialog
        open={!!pending}
        title={pending?.kind === 'world' ? '删除世界' : '删除存档'}
        message={pending?.kind === 'world' ? `确定删除「${pending.world.title}」吗？已有的存档不会被删除，但将无法继续游玩。` : `确定删除「${pending?.kind === 'session' ? pending.meta.worldTitle : ''}」的这份存档吗？此操作无法撤销。`}
        confirmText="删除"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
