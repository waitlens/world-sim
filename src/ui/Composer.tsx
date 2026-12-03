import { useEffect, useRef } from 'react';

interface Props {
  choices: string[];
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  busy: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function Composer({ choices, value, onChange, onSend, onStop, busy, disabled, placeholder }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // 输入框高度随内容自适应
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 132) + 'px';
  }, [value]);

  const submit = () => {
    const text = value.trim();
    if (!text || busy || disabled) return;
    onSend(text);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    // 触屏设备上回车换行，桌面端回车发送
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (coarse) return;
    e.preventDefault();
    submit();
  };

  const locked = busy || !!disabled;

  return (
    <div className="composer" data-testid="composer">
      {choices.length > 0 && !disabled && (
        <div className="choices" data-testid="choices">
          {choices.map((c, i) => (
            <button key={i} className="choice" onClick={() => onSend(c)} disabled={locked} data-testid="choice">
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="composer-row">
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder ?? '输入你想做的任何事…'}
          rows={1}
          maxLength={500}
          disabled={!!disabled}
          aria-label="输入行动"
          data-testid="action-input"
        />
        {busy ? (
          <button className="send-btn send-stop" onClick={onStop} aria-label="停止生成" data-testid="stop-btn">
            ■
          </button>
        ) : (
          <button className="send-btn" onClick={submit} disabled={locked || !value.trim()} aria-label="发送" data-testid="send-btn">
            ➤
          </button>
        )}
      </div>
    </div>
  );
}
