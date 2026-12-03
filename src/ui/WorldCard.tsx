import type { CSSProperties } from 'react';
import type { WorldDef } from '../core/types';
import { fmtCount, navigate } from './store';

export function coverStyle(world: Pick<WorldDef, 'cover'>): CSSProperties {
  return { background: `linear-gradient(135deg, ${world.cover[0]}, ${world.cover[1]})` };
}

export function Cover({ world, className = '' }: { world: WorldDef; className?: string }) {
  return (
    <div className={`cover ${className}`} style={coverStyle(world)} aria-hidden="true">
      <svg className="cover-deco" viewBox="0 0 200 120" preserveAspectRatio="none">
        <circle cx="170" cy="20" r="46" fill="rgba(255,255,255,0.10)" />
        <circle cx="30" cy="118" r="60" fill="rgba(0,0,0,0.16)" />
        <path d="M0 96 Q50 70 100 92 T200 80 V120 H0 Z" fill="rgba(0,0,0,0.20)" />
      </svg>
      <span className="cover-emoji">{world.emoji}</span>
    </div>
  );
}

interface Props {
  world: WorldDef;
  localTurns: number;
  onEdit?: () => void;
  onDelete?: () => void;
  compact?: boolean;
}

export function WorldCard({ world, localTurns, onEdit, onDelete, compact }: Props) {
  const open = () => navigate(`/world/${encodeURIComponent(world.id)}`);
  return (
    <article className={`card world-card ${compact ? 'world-card-compact' : ''}`} data-testid="world-card" data-world={world.id}>
      <button className="world-card-main" onClick={open} aria-label={`打开世界：${world.title}`}>
        <Cover world={world} />
        <div className="world-card-body">
          <h3 className="world-title">{world.title}</h3>
          <p className="world-blurb">{world.blurb}</p>
          <div className="tag-row">
            {world.tags.slice(0, 3).map((t) => (
              <span key={t} className="tag">
                {t}
              </span>
            ))}
          </div>
          <div className="world-meta">
            {world.custom ? (
              <span>✍️ 我的世界</span>
            ) : (
              <>
                <span title="示例数据">🔥 {fmtCount(world.playCount)}</span>
                <span title="示例数据">⭐ {world.rating.toFixed(1)}</span>
              </>
            )}
            {localTurns > 0 && <span className="meta-local">你玩了 {localTurns} 回合</span>}
          </div>
        </div>
      </button>
      {(onEdit || onDelete) && (
        <div className="world-card-actions">
          {onEdit && (
            <button className="btn btn-ghost btn-sm" onClick={onEdit} data-testid="edit-world">
              编辑
            </button>
          )}
          {onDelete && (
            <button className="btn btn-danger-ghost btn-sm" onClick={onDelete} data-testid="delete-world">
              删除
            </button>
          )}
        </div>
      )}
    </article>
  );
}
