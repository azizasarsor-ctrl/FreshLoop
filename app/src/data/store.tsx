import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { ParsedLine } from '@/domain/receiptParser';
import type { Item } from '@/domain/types';
import type { Lang } from '@/i18n';
import { ApiError, type NewItem } from '@/services/api';
import { backend } from '@/services/backend';
import { AuthError, type AuthErrorKind } from '@/services/neonAuth';
import { syncReminders } from '@/services/notifications';

import { createSessionGuard, pickItemsToMigrate } from './session';

/**
 * App state, persisted on the device.
 *
 * Two modes, chosen by configuration (see config/backend.ts):
 *  - local (default): everything lives on the device, exactly as in the first MVP.
 *  - backend: the account is a Neon Auth account and items/settings live in Neon through the Vercel API.
 *    The device keeps a cache, edits are applied immediately and rolled back with a visible error if the
 *    server refuses them, and a new item is shown only once the server has saved it.
 */
export interface Profile { email: string }
export interface Settings { notifications: boolean; lang: Lang }
export type AuthResult = { ok: true } | { ok: false; error: AuthErrorKind };

interface State {
  ready: boolean;
  profile: Profile | null;
  items: Item[];
  settings: Settings;
  /** Lines recognized from a receipt, waiting for the user's review. */
  draft: ParsedLine[];
  /** Set when the server could not be reached or refused a change; shown as a dismissible banner. */
  syncError: 'failed' | null;
}

interface Api extends State {
  /** True when items and the account live on the server. */
  backend: boolean;
  /** Sign in or create an account. In local mode this just stores the email on the device. */
  authenticate(mode: 'login' | 'register', email: string, password: string): Promise<AuthResult>;
  signOut(): void;
  /** Resolves true once the items are saved. In backend mode that means saved on the server. */
  addItems(items: Omit<Item, 'id' | 'addedAt'>[]): Promise<boolean>;
  updateItem(id: string, patch: Partial<Item>): void;
  removeItem(id: string, how: 'consumed' | 'discarded', reason?: string): void;
  setSettings(patch: Partial<Settings>): void;
  setDraft(lines: ParsedLine[]): void;
  clearSyncError(): void;
  /** Re-reads items and settings from the server (no-op in local mode). */
  refresh(): Promise<void>;
}

const KEY = 'freshloop:v1';
const Ctx = createContext<Api | null>(null);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const today = () => new Date().toISOString().slice(0, 10);

/** An item that is still in the inventory and can be uploaded when a local account moves to the server. */
function toNewItem(i: Item): NewItem {
  const n: NewItem = { name: i.name, quantity: i.quantity, dateType: i.dateType, dateSource: i.dateSource };
  if (i.unit !== undefined) n.unit = i.unit;
  if (i.price !== undefined) n.price = i.price;
  if (i.expiryDate !== undefined) n.expiryDate = i.expiryDate;
  if (i.receiptId !== undefined) n.receiptId = i.receiptId;
  return n;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<State>({
    ready: false, profile: null, items: [], settings: { notifications: true, lang: 'he' }, draft: [], syncError: null,
  });
  // Always the latest state, so an edit can remember what to restore if the server says no.
  const latest = useRef(s);
  useEffect(() => {
    latest.current = s;
  });
  // Moves on at every sign-in, sign-out and ended session, so a slow answer from an earlier session is dropped.
  const [guard] = useState(createSessionGuard);
  // True only for items stored on the device before the app used a backend: they may be uploaded once.
  const legacy = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const { mode, ...saved } = raw ? JSON.parse(raw) : ({} as { mode?: string });
        // A device account from before the backend is not a real session: sign in again, and offer its items once.
        const fromLocalMode = backend !== null && mode !== 'backend';
        legacy.current = fromLocalMode && Array.isArray(saved.items) && saved.items.some((i: Item) => !i.removed);
        set((p) => ({ ...p, ...saved, ...(fromLocalMode ? { profile: null } : {}), draft: [], syncError: null, ready: true }));
      })
      .catch(() => set((p) => ({ ...p, ready: true })));
  }, []);

  const { ready, profile, items, settings } = s;
  useEffect(() => {
    if (!ready) return;
    // Stays 'local' until the legacy items have been dealt with, so a restart still knows they are legacy.
    const mode = backend !== null && !legacy.current ? 'backend' : 'local';
    AsyncStorage.setItem(KEY, JSON.stringify({ profile, items, settings, mode })).catch(() => {});
  }, [ready, profile, items, settings]);

  useEffect(() => {
    if (!ready) return;
    syncReminders(items, settings.notifications).catch(() => {});
  }, [ready, items, settings.notifications]);

  const patchItems = useCallback(
    (fn: (items: Item[]) => Item[]) => set((p) => ({ ...p, items: fn(p.items) })),
    [],
  );

  /** A refused session ends the sign-in; anything else becomes a visible, dismissible error. */
  const onSyncError = useCallback((e: unknown, visible = true) => {
    if (e instanceof ApiError && e.status === 401) {
      guard.bump();
      legacy.current = false;
      set((p) => ({ ...p, profile: null, items: [], draft: [] }));
    } else if (visible) {
      set((p) => ({ ...p, syncError: 'failed' }));
    }
  }, [guard]);

  const refresh = useCallback(async () => {
    if (!backend) return;
    const session = guard.current();
    try {
      const [remote, remoteSettings] = await Promise.all([backend.api.listItems(), backend.api.getSettings()]);
      if (!guard.isCurrent(session)) return; // signed out or signed in as someone else meanwhile
      set((p) => ({
        ...p, items: remote, syncError: null,
        settings: { ...p.settings, notifications: remoteSettings.notifications },
      }));
    } catch (e) {
      if (guard.isCurrent(session)) onSyncError(e);
    }
  }, [guard, onSyncError]);

  // Once, after the saved state has loaded: bring a signed-in device up to date with the server.
  useEffect(() => {
    if (ready && backend && latest.current.profile) void refresh();
  }, [ready, refresh]);

  const api = useMemo<Api>(() => ({
    ...s,
    backend: backend !== null,

    authenticate: async (mode, email, password) => {
      const address = email.trim().toLowerCase();
      if (!backend) {
        set((p) => ({ ...p, profile: { email: address } }));
        return { ok: true };
      }
      // A new sign-in starts a new session: answers still in flight from an earlier one are dropped.
      const session = guard.bump();
      try {
        if (mode === 'register') await backend.auth.signUp(address, password);
        else await backend.auth.signIn(address, password);
      } catch (e) {
        return { ok: false, error: e instanceof AuthError ? e.kind : 'unknown' };
      }
      // Signed in. A device that used the app before the backend existed uploads its items once, into an empty account.
      try {
        let remote = await backend.api.listItems();
        const toUpload = pickItemsToMigrate({ legacy: legacy.current, remoteCount: remote.length, local: latest.current.items });
        if (toUpload.length > 0) {
          await backend.api.createItems(toUpload.map(toNewItem));
          remote = await backend.api.listItems();
        }
        const remoteSettings = await backend.api.getSettings();
        if (!guard.isCurrent(session)) return { ok: false, error: 'unknown' }; // signed out while signing in
        legacy.current = false;
        set((p) => ({
          ...p, profile: { email: address }, items: remote, syncError: null,
          settings: { ...p.settings, notifications: remoteSettings.notifications },
        }));
      } catch {
        if (!guard.isCurrent(session)) return { ok: false, error: 'unknown' };
        set((p) => ({ ...p, profile: { email: address }, syncError: 'failed' }));
      }
      return { ok: true };
    },

    signOut: () => {
      if (backend) {
        guard.bump();
        legacy.current = false;
        void backend.auth.signOut();
        // Another person may sign in next on this device, so nothing of the old account stays behind.
        set((p) => ({ ...p, profile: null, items: [], draft: [], syncError: null }));
      } else {
        set((p) => ({ ...p, profile: null }));
      }
    },

    addItems: async (list) => {
      if (!backend) {
        patchItems((all) => [...list.map((i) => ({ ...i, id: uid(), addedAt: today() })), ...all]);
        return true;
      }
      const session = guard.current();
      try {
        const created = await backend.api.createItems(list);
        if (!guard.isCurrent(session)) return false; // signed out meanwhile: the items are saved, but not shown to the next person
        patchItems((all) => [...created, ...all]);
        return true;
      } catch (e) {
        if (!guard.isCurrent(session)) return false;
        onSyncError(e, false); // the calling screen shows its own error
        return false;
      }
    },

    updateItem: (id, patch) => {
      const before = latest.current.items.find((i) => i.id === id);
      patchItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
      if (!backend || !before) return;
      const session = guard.current();
      backend.api.patchItem(id, patch).catch((e) => {
        if (!guard.isCurrent(session)) return; // another session now: nothing to restore, nothing to report
        patchItems((all) => all.map((i) => (i.id === id ? before : i)));
        onSyncError(e);
      });
    },

    removeItem: (id, how, reason) => {
      const before = latest.current.items.find((i) => i.id === id);
      patchItems((all) =>
        all.map((i) => (i.id === id ? { ...i, removed: how, discardReason: reason, removedAt: today() } : i)));
      if (!backend || !before) return;
      const session = guard.current();
      backend.api.removeItem(id, how, reason).catch((e) => {
        if (!guard.isCurrent(session)) return;
        patchItems((all) => all.map((i) => (i.id === id ? before : i)));
        onSyncError(e);
      });
    },

    setSettings: (patch) => {
      const previous = latest.current.settings;
      set((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
      if (!backend || patch.notifications === undefined) return;
      const session = guard.current();
      backend.api.putSettings(patch.notifications).catch((e) => {
        if (!guard.isCurrent(session)) return;
        set((p) => ({ ...p, settings: { ...p.settings, notifications: previous.notifications } }));
        onSyncError(e);
      });
    },

    setDraft: (draft) => set((p) => ({ ...p, draft })),
    clearSyncError: () => set((p) => ({ ...p, syncError: null })),
    refresh,
  }), [s, guard, patchItems, onSyncError, refresh]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useStore(): Api {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

/** Items still in the inventory (not consumed or discarded). */
export const activeItems = (items: Item[]) => items.filter((i) => !i.removed);
