import { Component, useEffect, type ReactNode } from 'react';
import { CustomWorldForm } from './ui/CustomWorldForm';
import { Gallery } from './ui/Gallery';
import { Game } from './ui/Game';
import { Toasts } from './ui/Modal';
import { SettingsDialog } from './ui/SettingsDialog';
import { WorldDetail } from './ui/WorldDetail';
import { clearToasts, useRoute } from './ui/store';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page">
        <main className="container container-narrow">
          <div className="empty">
            页面出了点问题：{this.state.error.message}
            <br />
            你的存档仍保存在浏览器中。
          </div>
          <button
            className="btn btn-primary"
            onClick={() => {
              window.location.hash = '#/';
              window.location.reload();
            }}
          >
            返回大厅
          </button>
        </main>
      </div>
    );
  }
}

export function App() {
  const route = useRoute();

  useEffect(() => {
    clearToasts();
    if (route.name !== 'play') window.scrollTo(0, 0);
  }, [route.name, 'id' in route ? route.id : '']); // eslint-disable-line react-hooks/exhaustive-deps

  let page: ReactNode;
  switch (route.name) {
    case 'world':
      page = <WorldDetail key={route.id} id={route.id} />;
      break;
    case 'play':
      page = <Game key={route.id} id={route.id} />;
      break;
    case 'create':
      page = <CustomWorldForm key="create" />;
      break;
    case 'edit':
      page = <CustomWorldForm key={route.id} editId={route.id} />;
      break;
    default:
      page = <Gallery />;
  }

  return (
    <ErrorBoundary>
      {page}
      <SettingsDialog />
      <Toasts />
    </ErrorBoundary>
  );
}
