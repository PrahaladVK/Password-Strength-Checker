import { describe, expect, it } from 'vitest';
import { generatePassphrase, secureRandomInt } from '../src/passphrase.js';

describe('passphrases', () => {
  it('joins the chosen words with dashes', () => {
    const picks = [2, 0, 1];
    expect(generatePassphrase(['a', 'b', 'c'], 3, () => picks.shift())).toBe('c-a-b');
  });

  it('refuses an empty word list', () => {
    expect(() => generatePassphrase([], 5)).toThrow();
  });

  it('rejects values that would make some words more likely', () => {
    // With max 3, 2^32 - 1 falls in the last partial block and must be skipped.
    const values = [2 ** 32 - 1, 7];
    const fake = (array) => {
      array[0] = values.shift();
    };
    expect(secureRandomInt(3, fake)).toBe(1);
    expect(values).toEqual([]);
  });

  it('stays in range with real random numbers', () => {
    for (let i = 0; i < 1000; i++) {
      const value = secureRandomInt(7776);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7776);
    }
  });
});
