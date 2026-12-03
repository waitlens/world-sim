import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '../core/types';
import { extractPartialNarrative } from '../core/parse';
import { canUndo, createHeirSession, playTurn, restartSession, undoTurn } from '../core/session';
import { addPlayStat, exportSession, importSession, loadCustomWorlds, loadSession, loadSlots, saveCustomWorlds, saveSession, saveSlot } from '../core/storage';
import { isAbort } from '../llm';
import { getWorld } from '../worlds';
import { bumpData, getSettings, navigate, toast } from './store';

export interface PendingTurn {
  action: string;
  narrative: string;
  error?: string;
}

export type SendResult = 'ok' | 'aborted' | 'error' | 'ignored';

export function useGame(sessionId: string) {
  const [session, setSession] = useState<Session | null>(() => loadSession(sessionId));
  const world = useMemo(() => (session ? getWorld(session.worldId) : null), [session?.worldId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pending, setPending] = useState<PendingTurn | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  useEffect(() => () => abortRef.current?.abort(), []);

  const commit = useCallback((s: Session) => {
    if (!saveSession(s)) toast('浏览器存储空间不足，自动存档失败。请导出存档备份。', 'error');
    setSession(s);
    bumpData();
  }, []);

  const send = useCallback(
    async (action: string): Promise<SendResult> => {
      const act = action.trim();
      if (!act || busyRef.current || !session || !world || session.gameOver) return 'ignored';
      const ac = new AbortController();
      abortRef.current = ac;
      busyRef.current = true;
      setBusy(true);
      setPending({ action: act, narrative: '' });
      try {
        const next = await playTurn(session, world, getSettings(), act, {
          signal: ac.signal,
          onDelta: (_c, full) => setPending({ action: act, narrative: extractPartialNarrative(full).text }),
        });
        commit(next);
        addPlayStat(world.id, 1);
        setPending(null);
        return 'ok';
      } catch (e) {
        if (isAbort(e)) {
          setPending(null);
          return 'aborted';
        }
        setPending({ action: act, narrative: '', error: e instanceof Error ? e.message : '发生未知错误' });
        return 'error';
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [session, world, commit],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);
  const dismissError = useCallback(() => setPending(null), []);

  const undo = useCallback(() => {
    if (!session || !world || busyRef.current || !canUndo(session)) return;
    commit(undoTurn(session));
    addPlayStat(world.id, -1);
    setPending(null);
    toast('已撤销上一回合');
  }, [session, world, commit]);

  const restart = useCallback(() => {
    if (!session || !world) return;
    abortRef.current?.abort();
    const next = restartSession(session, world);
    saveSession(next);
    bumpData();
    navigate(`/play/${next.id}`, true);
  }, [session, world]);

  const continueAsHeir = useCallback(() => {
    if (!session || !world) return;
    const next = createHeirSession(session, world);
    if (!next) return;
    saveSession(next);
    bumpData();
    navigate(`/play/${next.id}`);
  }, [session, world]);

  const saveToSlot = useCallback(
    (slot: number) => {
      if (!session) return;
      if (saveSlot(session.worldId, slot, session)) toast(`已保存到槽位 ${slot + 1}`, 'success');
      else toast('保存失败：浏览器存储空间不足', 'error');
      bumpData();
    },
    [session],
  );

  const loadFromSlot = useCallback(
    (slot: number) => {
      if (!session || busyRef.current) return;
      const entry = loadSlots(session.worldId)[slot];
      if (!entry) return;
      commit({ ...entry.session, id: session.id, undo: [] });
      setPending(null);
      toast(`已读取槽位 ${slot + 1}`, 'success');
    },
    [session, commit],
  );

  const exportFile = useCallback(() => {
    if (!session || !world) return;
    const custom = world.custom ? loadCustomWorlds().find((w) => w.id === world.id) : undefined;
    const blob = new Blob([exportSession(session, custom)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wanjie-sim-${session.worldId}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('存档已导出', 'success');
  }, [session, world]);

  const importFile = useCallback(async (file: File) => {
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error('文件过大，不像是存档文件');
      const { session: imported, customWorld } = importSession(await file.text());
      if (customWorld && !loadCustomWorlds().some((w) => w.id === customWorld.id)) saveCustomWorlds([customWorld, ...loadCustomWorlds()]);
      if (!getWorld(imported.worldId)) throw new Error('存档对应的世界在本机不存在，无法导入');
      if (!saveSession(imported)) throw new Error('浏览器存储空间不足');
      bumpData();
      toast('存档导入成功', 'success');
      navigate(`/play/${imported.id}`);
    } catch (e) {
      toast(`导入失败：${e instanceof Error ? e.message : '未知错误'}`, 'error');
    }
  }, []);

  return { session, world, pending, busy, send, stop, dismissError, undo, restart, continueAsHeir, saveToSlot, loadFromSlot, exportFile, importFile };
}

export type GameApi = ReturnType<typeof useGame>;
