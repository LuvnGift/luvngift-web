import { beforeEach, describe, expect, it } from 'vitest';
import { rememberGoogleOptIn, takeGoogleOptIn } from './google-signup-consent';

// The tests run in Node: give them the one browser API this module uses.
const store = new Map<string, string>();
Object.assign(globalThis, {
  sessionStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

describe('google sign-up consent hand-off', () => {
  beforeEach(() => sessionStorage.clear());

  it('is false unless the box was ticked', () => {
    expect(takeGoogleOptIn()).toBe(false);
    rememberGoogleOptIn(false);
    expect(takeGoogleOptIn()).toBe(false);
  });

  it('is read once', () => {
    rememberGoogleOptIn(true);
    expect(takeGoogleOptIn()).toBe(true);
    expect(takeGoogleOptIn()).toBe(false);
  });

  it('unticking before leaving clears it', () => {
    rememberGoogleOptIn(true);
    rememberGoogleOptIn(false);
    expect(takeGoogleOptIn()).toBe(false);
  });

  it('ignores a stale tick', () => {
    rememberGoogleOptIn(true);
    expect(takeGoogleOptIn(Date.now() + 31 * 60 * 1000)).toBe(false);
  });
});
