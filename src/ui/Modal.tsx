import type { ReactNode } from 'react';
import { useToasts, useOverlay, clearToasts } from './store';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** sheet：移动端从底部滑出；dialog：居中 */
  variant?: 'dialog' | 'sheet';
  testId?: string;
  footer?: ReactNode;
}

export function Modal({ open, title, onClose, children, variant = 'dialog', testId, footer }: ModalProps) {
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <div className={`overlay overlay-${variant}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()} data-testid={testId ? `${testId}-overlay` : undefined}>
      <div className={`modal modal-${variant}`} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="关闭" data-testid={testId ? `${testId}-close` : undefined}>
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, confirmText = '确定', danger, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      testId="confirm"
      footer={
        <>
          <button className="btn" onClick={onCancel} data-testid="confirm-cancel">
            取消
          </button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} data-testid="confirm-ok">
            {confirmText}
          </button>
        </>
      }
    >
      <p className="confirm-msg">{message}</p>
    </Modal>
  );
}

export function Toasts() {
  const list = useToasts();
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div
          key={t.id}
          className={`toast toast-${t.kind}`}
          data-testid={`toast-${t.kind}`}
          role="status"
          onClick={clearToasts}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
