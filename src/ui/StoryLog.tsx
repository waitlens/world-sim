import { useEffect, useRef } from 'react';
import type { GmDialogue, Turn } from '../core/types';
import { hashSeed } from '../core/rng';
import type { PendingTurn } from './useGame';

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </>
  );
}

function Dialogue({ lines }: { lines: GmDialogue[] }) {
  if (!lines.length) return null;
  return (
    <div className="dialogue">
      {lines.map((d, i) => {
        const hue = hashSeed(d.speaker) % 360;
        return (
          <div key={i} className="speech" data-testid="speech">
            <span className="speech-avatar" style={{ background: `hsl(${hue} 55% 42%)` }}>
              {d.speaker.slice(0, 1)}
            </span>
            <div className="speech-body">
              <span className="speech-name" style={{ color: `hsl(${hue} 70% 72%)` }}>
                {d.speaker}
              </span>
              <div className="speech-bubble">{d.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function chipClass(text: string): string {
  if (/占领|获得|结识/.test(text)) return 'chip-change chip-special';
  if (/−/.test(text) || /失去/.test(text)) return 'chip-change chip-down';
  if (/\+/.test(text)) return 'chip-change chip-up';
  return 'chip-change';
}

function TurnView({ turn }: { turn: Turn }) {
  return (
    <div className="turn" data-testid="turn" data-index={turn.index}>
      {turn.index > 0 && turn.action && (
        <div className="bubble-player" data-testid="player-action">
          {turn.action}
        </div>
      )}
      <div className={`gm-card ${turn.gameOver ? 'gm-card-end' : ''}`} data-testid="gm-card">
        <div className="gm-label">{turn.index === 0 ? '序章' : turn.gameOver ? `第 ${turn.index} 回合 · 终章` : `第 ${turn.index} 回合`}</div>
        <div className="narrative">
          <Paragraphs text={turn.narrative} />
        </div>
        <Dialogue lines={turn.dialogue} />
        {turn.changes.length > 0 && (
          <div className="changes" data-testid="changes">
            {turn.changes.map((c, i) => (
              <span key={i} className={chipClass(c)}>
                {c}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface Props {
  turns: Turn[];
  pending: PendingTurn | null;
  onRetry: () => void;
  onEdit: () => void;
  footer?: React.ReactNode;
}

export function StoryLog({ turns, pending, onRetry, onEdit, footer }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const onScroll = () => {
    const el = ref.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  };

  // 新回合或新的流式文本到达时自动滚动到底部（用户上翻阅读时不打扰）
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [turns.length, pending?.narrative, pending?.error]);

  useEffect(() => {
    stick.current = true;
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns.length, !!pending]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="story" ref={ref} onScroll={onScroll} data-testid="story-log">
      <div className="story-inner">
        {turns.map((t) => (
          <TurnView key={t.index} turn={t} />
        ))}
        {pending && (
          <div className="turn turn-pending" data-testid="pending-turn">
            <div className="bubble-player">{pending.action}</div>
            {pending.error ? (
              <div className="gm-card gm-card-error" role="alert" data-testid="turn-error">
                <div className="gm-label">出错了</div>
                <p>{pending.error}</p>
                <p className="muted small">你的行动已保留，可以直接重试，或修改后再发送。</p>
                <div className="btn-row">
                  <button className="btn btn-primary btn-sm" onClick={onRetry} data-testid="retry">
                    重试
                  </button>
                  <button className="btn btn-sm" onClick={onEdit} data-testid="edit-action">
                    修改行动
                  </button>
                </div>
              </div>
            ) : (
              <div className="gm-card gm-card-stream" data-testid="streaming">
                <div className="gm-label">主持人正在推演…</div>
                <div className="narrative">
                  {pending.narrative ? <Paragraphs text={pending.narrative} /> : <p className="muted">世界正在回应你的行动</p>}
                  <span className="cursor" aria-hidden="true" />
                </div>
              </div>
            )}
          </div>
        )}
        {footer}
      </div>
    </div>
  );
}
