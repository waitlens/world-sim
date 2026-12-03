import { PROVIDER_NAMES } from '../llm';
import { navigate, openSettings, useSettings } from './store';

interface Props {
  search?: string;
  onSearch?: (v: string) => void;
  back?: boolean;
  title?: string;
}

export function Header({ search, onSearch, back, title }: Props) {
  const settings = useSettings();
  return (
    <header className="app-header">
      <div className="app-header-inner">
        {back ? (
          <button className="icon-btn" onClick={() => navigate('/')} aria-label="返回大厅" data-testid="back-home">
            ‹
          </button>
        ) : null}
        <a className="logo" href="#/" aria-label="万界 Sim 首页">
          <span className="logo-mark">万</span>
          <span className="logo-text">
            万界 <em>Sim</em>
          </span>
        </a>
        {title && <span className="header-title">{title}</span>}
        {onSearch ? (
          <label className="search">
            <span aria-hidden="true">🔍</span>
            <input type="search" value={search ?? ''} onChange={(e) => onSearch(e.target.value)} placeholder="搜索世界、标签…" aria-label="搜索世界" data-testid="search-input" />
          </label>
        ) : (
          <span className="header-spacer" />
        )}
        <button className="provider-pill" onClick={openSettings} title="当前 AI 主持人" data-testid="provider-pill">
          {settings.provider === 'demo' ? '演示模式' : PROVIDER_NAMES[settings.provider]}
        </button>
        <button className="icon-btn" onClick={openSettings} aria-label="设置" data-testid="open-settings">
          ⚙
        </button>
      </div>
    </header>
  );
}
