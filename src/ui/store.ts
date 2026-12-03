import { useEffect, useSyncExternalStore } from 'react';
import type { Settings } from '../core/types';
import { KEYS, loadSettings, saveSettings } from '../core/storage';

// ---------- 极简外部状态：设置 / 提示 / 数据版本 ----------

type Listener = () => void;

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l: Listener) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

/** 测试用：URL 参数 ?demoDelay=0 或 localStorage 的 wjsim.demoDelay 可覆盖演示模式的流式延迟 */
function demoDelayOverride(): number | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('demoDelay');
    const raw = fromUrl ?? window.localStorage.getItem(KEYS.demoDelay);
    if (raw === null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

function effectiveSettings(): Settings {
  const s = loadSettings();
  const d = demoDelayOverride();
  return d === null ? s : { ...s, demoDelay: d };
}

const settingsStore = createStore<Settings>(effectiveSettings());

export function useSettings(): Settings {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.get);
}

export function getSettings(): Settings {
  return settingsStore.get();
}

export function updateSettings(next: Settings) {
  saveSettings(next);
  settingsStore.set(effectiveSettings());
}

// 设置对话框开关
const settingsOpen = createStore(false);
export const openSettings = () => settingsOpen.set(true);
export const closeSettings = () => settingsOpen.set(false);
export function useSettingsOpen(): boolean {
  return useSyncExternalStore(settingsOpen.subscribe, settingsOpen.get);
}

// 本地数据（存档 / 自定义世界）变更计数，用于触发列表刷新
const dataVersion = createStore(0);
export const bumpData = () => dataVersion.set(dataVersion.get() + 1);
export function useDataVersion(): number {
  return useSyncExternalStore(dataVersion.subscribe, dataVersion.get);
}

// ---------- Toast ----------

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error' | 'success';
}

const toasts = createStore<Toast[]>([]);
let toastId = 0;

const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();

export function clearToasts() {
  for (const t of toastTimers.values()) clearTimeout(t);
  toastTimers.clear();
  toasts.set([]);
}

export function toast(text: string, kind: Toast['kind'] = 'info') {
  clearToasts();
  const id = ++toastId;
  toasts.set([{ id, text, kind }]);
  const ms = kind === 'error' ? 4000 : 2200;
  toastTimers.set(id, setTimeout(() => {
    toastTimers.delete(id);
    toasts.set(toasts.get().filter((t) => t.id !== id));
  }, ms));
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(toasts.subscribe, toasts.get);
}

// ---------- 哈希路由 ----------

export type Route =
  | { name: 'home' }
  | { name: 'world'; id: string }
  | { name: 'play'; id: string }
  | { name: 'create' }
  | { name: 'edit'; id: string };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'world' && parts[1]) return { name: 'world', id: parts[1] };
  if (parts[0] === 'play' && parts[1]) return { name: 'play', id: parts[1] };
  if (parts[0] === 'create') return { name: 'create' };
  if (parts[0] === 'edit' && parts[1]) return { name: 'edit', id: parts[1] };
  return { name: 'home' };
}

const subscribeHash = (l: Listener) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash);
  return parseRoute(hash);
}

export function navigate(path: string, replace = false) {
  clearToasts();
  const target = '#' + path;
  if (replace) window.location.replace(target);
  else window.location.hash = target;
}

/** 弹层打开时锁定页面滚动，并支持 Esc 关闭 */
export function useOverlay(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
}

export function timeAgo(ts: number): string {
  const d = Date.now() - ts;
  if (d < 60_000) return '刚刚';
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} 分钟前`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} 小时前`;
  if (d < 30 * 86_400_000) return `${Math.floor(d / 86_400_000)} 天前`;
  return new Date(ts).toLocaleDateString('zh-CN');
}

export function fmtCount(n: number): string {
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
  return String(n);
}
