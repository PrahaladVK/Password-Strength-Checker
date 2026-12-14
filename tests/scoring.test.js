import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  analyzePassword,
  formatDuration,
  LEVELS,
  normalize,
  parseCommonPasswords,
  parseWordlist,
} from '../src/scoring.js';

const commonPasswords = parseCommonPasswords(readFileSync('public/top-10k-passwords.txt', 'utf8'));
const wordlist = parseWordlist(readFileSync('public/diceware-en.txt', 'utf8'));
const lists = { commonPasswords, wordlist };
const analyze = (password) => analyzePassword(password, lists);

describe('word lists', () => {
  it('has no blank entry, which would match every password', () => {
    expect(commonPasswords.has('')).toBe(false);
    expect(commonPasswords.size).toBe(10000);
  });

  it('reads all 7776 diceware words', () => {
    expect(wordlist).toHaveLength(7776);
    expect(wordlist[0]).toBe('abacus');
  });

  it('handles Windows line endings', () => {
    expect([...parseCommonPasswords('Password\r\n123456\r\n')]).toEqual(['password', '123456']);
  });
});

describe('analyzePassword', () => {
  it('returns null for an empty password', () => {
    expect(analyze('')).toBeNull();
  });

  it.each(['password', 'Password1!', 'p@ssw0rd', 'P@ssw0rd123', 'qwerty123', 'dragon2024'])(
    'rates the common %s very weak',
    (pw) => {
      const result = analyze(pw);
      expect(result.label).toBe('Very weak');
      expect(result.feedback.join(' ')).toMatch(/most common passwords/);
    },
  );

  it('does not call a strong random password common', () => {
    const result = analyze('Xk9#vQ2$mZ7!pL4@');
    expect(result.label).toBe('Very strong');
    expect(result.feedback).toEqual([]);
  });

  it('every level has a name, including the top one', () => {
    for (const pw of ['a', 'abcdefgh', 'Xk9#vQ2$', 'Xk9#vQ2$mZ7!', 'Xk9#vQ2$mZ7!pL4@wR8%']) {
      expect(LEVELS).toContain(analyze(pw).label);
    }
  });

  it('scores a passphrase of diceware words by the number of words', () => {
    const result = analyze('abacus-zoning-gravity-unbent-oyster');
    expect(result.bits).toBeCloseTo(5 * Math.log2(7776));
    expect(result.label).toBe('Strong');
    expect(result.feedback).toEqual([]);
  });

  it('asks for more words in a short passphrase', () => {
    expect(analyze('abacus zoning gravity').feedback.join(' ')).toMatch(/more words/);
  });

  it('sees common passwords and sequences inside longer ones', () => {
    const plain = analyze('Gx7#Kq2!Vw9$');
    const withPatterns = analyze('Gx7#monkey1234');
    expect(withPatterns.bits).toBeLessThan(plain.bits);
    expect(withPatterns.feedback.join(' ')).toMatch(/common password/);
    expect(withPatterns.feedback.join(' ')).toMatch(/sequences/);
  });

  it('treats repeated characters as a pattern', () => {
    expect(analyze('aaaaaaaaaaaaaaaaaaaa').label).toBe('Very weak');
  });

  it('copes with a very long pasted password quickly', () => {
    const start = performance.now();
    analyze('x'.repeat(5000) + 'Q7!');
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('works without the word lists', () => {
    expect(analyzePassword('Xk9#vQ2$mZ7!pL4@').label).toBe('Very strong');
  });
});

describe('helpers', () => {
  it('turns look-alikes back into letters', () => {
    expect(normalize('P@55w0rd')).toBe('password');
  });

  it.each([
    [0.2, 'less than a second'],
    [1, '1 second'],
    [90, '2 minutes'],
    [7200, '2 hours'],
    [3 * 86400, '3 days'],
    [5 * 365 * 86400, '5 years'],
    [1e12, 'centuries'],
  ])('formats %s seconds as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});
