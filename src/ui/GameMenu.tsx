import { useEffect, useMemo, useRef, useState } from 'react';
import { SLOT_COUNT, loadSlots } from '../core/storage';
import { Modal } from './Modal';
import { timeAgo, useDataVersion } from './store';

export interface MenuItem {
  key: string;
  label: string;
  icon: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}

export function GameMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((v) => !v)} aria-label="菜单" aria-haspopup="menu" aria-expanded={open} data-testid="game-menu">
        ⋯
      </button>
      {open && (
        <div className="menu" role="menu" data-testid="game-menu-list">
          {items.map((it) => (
            <button
              key={it.key}
              role="menuitem"
              className={`menu-item ${it.danger ? 'menu-danger' : ''}`}
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
              data-testid={`menu-${it.key}`}
            >
              <span aria-hidden="true">{it.icon}</span>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface SlotsProps {
  open: boolean;
  worldId: string;
  onClose: () => void;
  onSave: (slot: number) => void;
  onLoad: (slot: number) => void;
}

export function SlotsDialog({ open, worldId, onClose, onSave, onLoad }: SlotsProps) {
  const version = useDataVersion();
  const slots = useMemo(() => (open ? loadSlots(worldId) : []), [open, worldId, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} title="存档 / 读档" onClose={onClose} variant="sheet" testId="slots">
      <p className="muted small">每个回合结束都会自动存档。这里另有 {SLOT_COUNT} 个手动槽位，可在关键抉择前留一份备份。</p>
      <div className="slot-list">
        {slots.map((e, i) => (
          <div key={i} className="card slot" data-testid={`slot-${i + 1}`}>
            <div className="slot-info">
              <strong>槽位 {i + 1}</strong>
              {e ? (
                <small data-testid={`slot-${i + 1}-info`}>
                  第 {e.session.turns.length} 回合 · {e.session.state.date} · {timeAgo(e.savedAt)}
                </small>
              ) : (
                <small className="muted">空</small>
              )}
            </div>
            <div className="slot-actions">
              <button className="btn btn-sm btn-primary" onClick={() => onSave(i)} data-testid={`slot-save-${i + 1}`}>
                保存到槽位 {i + 1}
              </button>
              <button
                className="btn btn-sm"
                disabled={!e}
                onClick={() => {
                  onLoad(i);
                  onClose();
                }}
                data-testid={`slot-load-${i + 1}`}
              >
                读取
              </button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
