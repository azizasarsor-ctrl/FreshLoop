import { describe, expect, it } from '@jest/globals';

import { restoreSavedState } from '../savedState';

interface S {
  profile: { email: string } | null;
  items: { id: string; name: string }[];
  settings: { lang: string };
}

const saved = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    profile: { email: 'a@example.com' },
    items: [{ id: '1', name: 'Eggs' }, { id: '2', name: 'Milk' }],
    settings: { lang: 'he' },
    ...over,
  });

describe('restoreSavedState', () => {
  it('restores nothing when nothing was saved or the data is unreadable', () => {
    expect(restoreSavedState<S>(null, true)).toEqual({});
    expect(restoreSavedState<S>('not json', true)).toEqual({});
    expect(restoreSavedState<S>('[1,2]', true)).toEqual({});
    expect(restoreSavedState<S>('"text"', false)).toEqual({});
  });

  it('keeps the cached account and items that a backend build saved', () => {
    const out = restoreSavedState<S>(saved({ mode: 'backend' }), true);
    expect(out.profile).toEqual({ email: 'a@example.com' });
    expect(out.items).toHaveLength(2);
    expect(out.settings).toEqual({ lang: 'he' });
    expect('mode' in out).toBe(false);
  });

  it('drops the account and items saved by an older build that had no mode (the items that reached a new account)', () => {
    const out = restoreSavedState<S>(saved(), true);
    expect(out.profile).toBeNull();
    expect(out.items).toEqual([]);
    expect(out.settings).toEqual({ lang: 'he' });
  });

  it('drops the account and items saved by the on-device build when a backend build starts', () => {
    const out = restoreSavedState<S>(saved({ mode: 'local' }), true);
    expect(out.profile).toBeNull();
    expect(out.items).toEqual([]);
  });

  it('keeps everything in the on-device build, whatever mode was saved', () => {
    for (const mode of [undefined, 'local', 'backend']) {
      const out = restoreSavedState<S>(saved(mode ? { mode } : {}), false);
      expect(out.profile).toEqual({ email: 'a@example.com' });
      expect(out.items).toHaveLength(2);
      expect('mode' in out).toBe(false);
    }
  });
});
