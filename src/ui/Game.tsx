import { useEffect, useRef, useState } from 'react';
import { canUndo, playerTurnCount } from '../core/session';
import { missingKey } from '../llm';
import { Composer } from './Composer';
import { GameMenu, SlotsDialog, type MenuItem } from './GameMenu';
import { MapView } from './MapView';
import { ConfirmDialog, Modal } from './Modal';
import { StatusPanel } from './StatusPanel';
import { StoryLog } from './StoryLog';
import { navigate, openSettings, updateSettings, useSettings } from './store';
import { useGame } from './useGame';

function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function Game({ id }: { id: string }) {
  const game = useGame(id);
  const { session, world, pending, busy } = game;
  const settings = useSettings();
  const wide = useMediaQuery('(min-width: 960px)');
  const [input, setInput] = useState('');
  const [statusOpen, setStatusOpen] = useState(false);
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [mapOpen, setMapOpen] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wide) setStatusOpen(false);
  }, [wide]);

  // 移动端软键盘弹出时，让整屏布局跟随可视区域高度，输入框始终贴在键盘上方
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const sync = () => {
      root.style.setProperty('--app-h', `${Math.round(vv.height)}px`);
      if (window.scrollY) window.scrollTo(0, 0);
    };
    sync();
    vv.addEventListener('resize', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      root.style.removeProperty('--app-h');
    };
  }, []);

  if (!session || !world) {
    return (
      <div className="page">
        <main className="container container-narrow">
          <div className="empty" data-testid="game-missing">
            找不到这份存档，或它对应的世界已被删除。
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/')}>
            返回大厅
          </button>
        </main>
      </div>
    );
  }

  const last = session.turns[session.turns.length - 1];
  const turnNo = playerTurnCount(session) + 1;
  const age = session.state.stats.年龄;
  const subtitle = typeof age === 'number' ? `${age} 岁 · ${session.state.date}` : session.state.date;
  const needKey = missingKey(settings);

  const sendFromInput = async (text: string) => {
    setInput('');
    const r = await game.send(text);
    if (r === 'aborted' || r === 'ignored') setInput((cur) => cur || text);
  };

  const menu: MenuItem[] = [
    { key: 'slots', label: '存档 / 读档', icon: '💾', onClick: () => setSlotsOpen(true) },
    { key: 'export', label: '导出存档', icon: '📤', onClick: game.exportFile },
    { key: 'import', label: '导入存档', icon: '📥', onClick: () => fileRef.current?.click() },
    { key: 'undo', label: '撤销上一回合', icon: '↩️', onClick: game.undo, disabled: busy || !canUndo(session) },
    { key: 'restart', label: '重新开始', icon: '🔄', onClick: () => setConfirmRestart(true), danger: true },
    { key: 'settings', label: '设置', icon: '⚙️', onClick: openSettings },
  ];

  const mapEl = world.map && session.state.provinces && <MapView map={world.map} provinces={session.state.provinces} playerOwner={session.setup.nation} onCommand={(t) => setInput(t)} />;

  const endCard = session.gameOver && (
    <div className="gm-card end-card" data-testid="game-over">
      <h3>— 故事完结 —</h3>
      <p className="muted">这一局共进行了 {playerTurnCount(session)} 个回合。</p>
      <div className="btn-row btn-row-center">
        {world.heirSetup && (
          <button className="btn btn-primary" onClick={game.continueAsHeir} data-testid="continue-heir">
            🕯 以继承人身份继续
          </button>
        )}
        <button className="btn" onClick={() => setConfirmRestart(true)} data-testid="restart-end">
          重新开始
        </button>
        {canUndo(session) && (
          <button className="btn" onClick={game.undo}>
            撤销上一回合
          </button>
        )}
        <button className="btn btn-ghost" onClick={() => navigate('/')}>
          返回大厅
        </button>
      </div>
    </div>
  );

  return (
    <div className="game" data-testid="game" data-world={world.id}>
      <header className="game-top">
        <button className="icon-btn" onClick={() => navigate(`/world/${encodeURIComponent(world.id)}`)} aria-label="返回" data-testid="game-back">
          ‹
        </button>
        <div className="game-title">
          <strong>
            {world.emoji} {world.title}
          </strong>
          <small data-testid="game-date">{subtitle}</small>
        </div>
        <span className="turn-counter" data-testid="turn-counter">
          第 {turnNo} 回合
        </span>
        {!wide && (
          <button className="btn btn-sm status-btn" onClick={() => setStatusOpen(true)} data-testid="open-status">
            状态
          </button>
        )}
        <GameMenu items={menu} />
      </header>

      <div className="game-body">
        <div className="game-main">
          {!wide && mapEl && (
            <div className={`map-dock ${mapOpen ? '' : 'map-dock-closed'}`} data-testid="map-dock">
              <button className="map-toggle" onClick={() => setMapOpen((v) => !v)} aria-expanded={mapOpen} data-testid="map-toggle">
                🗺 战略地图 <span>{mapOpen ? '收起 ▴' : '展开 ▾'}</span>
              </button>
              {mapOpen && mapEl}
            </div>
          )}
          <StoryLog
            turns={session.turns}
            pending={pending}
            onRetry={() => pending && game.send(pending.action)}
            onEdit={() => {
              if (pending) setInput(pending.action);
              game.dismissError();
            }}
            footer={endCard}
          />
          {needKey && !session.gameOver && (
            <div className="note note-warn key-banner" data-testid="key-banner">
              还没有填写 API 密钥。
              <button className="link" onClick={openSettings}>
                打开设置
              </button>
              或
              <button className="link" onClick={() => updateSettings({ ...settings, provider: 'demo' })} data-testid="use-demo">
                改用演示模式
              </button>
            </div>
          )}
          <Composer
            choices={pending ? [] : last.choices}
            value={input}
            onChange={setInput}
            onSend={(t) => (t === input.trim() ? sendFromInput(t) : void game.send(t))}
            onStop={game.stop}
            busy={busy}
            disabled={session.gameOver}
            placeholder={session.gameOver ? '故事已经完结' : world.map ? '下达命令，例如：进攻 波兰' : '输入你想做的任何事…'}
          />
        </div>

        {wide && (
          <aside className="game-side" data-testid="side-panel">
            {mapEl}
            <StatusPanel session={session} world={world} />
          </aside>
        )}
      </div>

      <Modal open={statusOpen && !wide} title="状态" onClose={() => setStatusOpen(false)} variant="sheet" testId="status-sheet">
        <StatusPanel session={session} world={world} />
      </Modal>
      <SlotsDialog open={slotsOpen} worldId={world.id} onClose={() => setSlotsOpen(false)} onSave={game.saveToSlot} onLoad={game.loadFromSlot} />
      <ConfirmDialog
        open={confirmRestart}
        title="重新开始"
        message="将以同样的设定开启一局全新的游戏。当前这局的自动存档仍会保留在存档列表里。"
        confirmText="重新开始"
        onConfirm={() => {
          setConfirmRestart(false);
          game.restart();
        }}
        onCancel={() => setConfirmRestart(false)}
      />
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        data-testid="import-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void game.importFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
