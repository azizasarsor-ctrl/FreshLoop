import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { ParsedLine } from '@/domain/receiptParser';
import type { Item } from '@/domain/types';
import type { Lang } from '@/i18n';
import { syncReminders } from '@/services/notifications';

/**
 * App state, persisted on the device. This is the MVP's local data layer;
 * a Firebase-backed version will replace the storage calls, not the API below.
 */
export interface Profile { email: string }
export interface Settings { notifications: boolean; lang: Lang }

interface State {
  ready: boolean;
  profile: Profile | null;
  items: Item[];
  settings: Settings;
  /** Lines recognized from a receipt, waiting for the user's review. */
  draft: ParsedLine[];
}

interface Api extends State {
  signIn(email: string): void;
  signOut(): void;
  addItems(items: Omit<Item, 'id' | 'addedAt'>[]): void;
  updateItem(id: string, patch: Partial<Item>): void;
  removeItem(id: string, how: 'consumed' | 'discarded', reason?: string): void;
  setSettings(patch: Partial<Settings>): void;
  setDraft(lines: ParsedLine[]): void;
}

const KEY = 'freshloop:v1';
const Ctx = createContext<Api | null>(null);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const today = () => new Date().toISOString().slice(0, 10);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<State>({
    ready: false, profile: null, items: [], settings: { notifications: true, lang: 'he' }, draft: [],
  });

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = raw ? JSON.parse(raw) : {};
        set((p) => ({ ...p, ...saved, draft: [], ready: true }));
      })
      .catch(() => set((p) => ({ ...p, ready: true })));
  }, []);

  const { ready, profile, items, settings } = s;
  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(KEY, JSON.stringify({ profile, items, settings })).catch(() => {});
  }, [ready, profile, items, settings]);

  useEffect(() => {
    if (!ready) return;
    syncReminders(items, settings.notifications).catch(() => {});
  }, [ready, items, settings.notifications]);

  const patchItems = useCallback(
    (fn: (items: Item[]) => Item[]) => set((p) => ({ ...p, items: fn(p.items) })),
    [],
  );

  const api = useMemo<Api>(() => ({
    ...s,
    signIn: (email) => set((p) => ({ ...p, profile: { email } })),
    signOut: () => set((p) => ({ ...p, profile: null })),
    addItems: (list) =>
      patchItems((all) => [...list.map((i) => ({ ...i, id: uid(), addedAt: today() })), ...all]),
    updateItem: (id, patch) => patchItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i))),
    removeItem: (id, how, reason) =>
      patchItems((all) =>
        all.map((i) => (i.id === id ? { ...i, removed: how, discardReason: reason, removedAt: today() } : i))),
    setSettings: (patch) => set((p) => ({ ...p, settings: { ...p.settings, ...patch } })),
    setDraft: (draft) => set((p) => ({ ...p, draft })),
  }), [s, patchItems]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useStore(): Api {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

/** Items still in the inventory (not consumed or discarded). */
export const activeItems = (items: Item[]) => items.filter((i) => !i.removed);
