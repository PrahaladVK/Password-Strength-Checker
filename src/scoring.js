// Estimates how hard a password is to guess, in bits: a password worth
// n bits takes about 2^n guesses. The estimate looks for the shortcuts an
// attacker would try first: common passwords (also with letters swapped for
// look-alike digits and symbols), passphrases made of dictionary words,
// keyboard or alphabet sequences, and repeated characters.

export const GUESSES_PER_SECOND = 1e10; // a fast offline attack with GPUs
export const LEVELS = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
const LEVEL_MIN_BITS = [0, 28, 36, 60, 80];

const LOOK_ALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const SEQUENCES = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const MIN_PATTERN_LENGTH = 4;
const MAX_PATTERNS = 20;
const SEPARATORS = /[\s\-_.,+]+/;
// Marks where a pattern was taken out, so the pieces on either side don't join up into a new one.
const REMOVED = '\u0000';

/** Lower case, with look-alike digits and symbols turned back into letters. */
export function normalize(text) {
  return Array.from(text.toLowerCase(), (char) => LOOK_ALIKES[char] ?? char).join('');
}

/** One password per line, lower case, without blank lines. */
export function parseCommonPasswords(text) {
  return new Set(
    text
      .split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** The words of an EFF diceware list, where each line is "11111<tab>word". */
export function parseWordlist(text) {
  return text
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[1])
    .filter(Boolean);
}

function charsetSize(text) {
  let size = 0;
  if (/[a-z]/.test(text)) size += 26;
  if (/[A-Z]/.test(text)) size += 26;
  if (/\d/.test(text)) size += 10;
  if (/[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(text)) size += 33;
  if (/[^\x20-\x7e]/.test(text)) size += 100;
  return size;
}

function isCommon(text, commonPasswords) {
  // Also without digits and symbols added at the end, which are taken off
  // before look-alikes are swapped so "P@ssw0rd123" becomes "password".
  const lower = text.toLowerCase();
  const stripped = lower.replace(/[\d\W_]+$/, '');
  const candidates = [lower, normalize(lower), stripped, normalize(stripped)];
  return candidates.some((candidate) => candidate && commonPasswords.has(candidate));
}

/** The longest common password of at least 4 characters inside text, as [start, length], or null. */
function findCommon(normalized, commonPasswords) {
  // No list entry is longer than 32 characters, so longer slices needn't be checked.
  for (let length = Math.min(normalized.length, 32); length >= MIN_PATTERN_LENGTH; length--) {
    for (let start = 0; start + length <= normalized.length; start++) {
      if (commonPasswords.has(normalized.slice(start, start + length))) return [start, length];
    }
  }
  return null;
}

/** A run of 4+ characters in order (abcd, 4321, qwer) or 3+ of the same character, as [start, length], or null. */
function findSequence(lower) {
  for (let start = 0; start < lower.length; start++) {
    if (lower[start] === REMOVED) continue;
    let end = start + 1;
    while (end < lower.length && lower[end] === lower[start]) end++;
    if (end - start >= 3) return [start, end - start];
    for (const sequence of SEQUENCES) {
      for (const direction of [1, -1]) {
        const order = direction === 1 ? sequence : [...sequence].reverse().join('');
        let position = order.indexOf(lower[start]);
        if (position < 0) continue;
        end = start + 1;
        while (end < lower.length && order[position + 1] === lower[end]) {
          position++;
          end++;
        }
        if (end - start >= MIN_PATTERN_LENGTH) return [start, end - start];
      }
    }
  }
  return null;
}

function withoutRange(text, [start, length]) {
  return text.slice(0, start) + REMOVED + text.slice(start + length);
}

/**
 * Scores a password. Returns null for an empty one, otherwise
 * { bits, level, label, feedback, crackSeconds }.
 */
export function analyzePassword(password, { commonPasswords = new Set(), wordlist = [] } = {}) {
  if (!password) return null;
  const feedback = [];
  let bits;

  const words = password.toLowerCase().split(SEPARATORS).filter(Boolean);
  const wordSet = new Set(wordlist);
  const isPassphrase = words.length >= 3 && wordSet.size > 0 && words.every((word) => wordSet.has(word));

  if (isCommon(password, commonPasswords)) {
    bits = Math.log2(Math.max(commonPasswords.size, 2)) + (password.match(/[\d\W_]+$/)?.[0].length ?? 0) * 3.3;
    feedback.push('This is one of the most common passwords, or one with a few characters added.');
  } else if (isPassphrase) {
    bits = words.length * Math.log2(wordSet.size);
    if (words.length < 5) feedback.push('Add more words. Five or more random words is a good passphrase.');
  } else {
    // Take out each pattern an attacker would guess quickly, count a few
    // bits for it, and count the rest character by character.
    let rest = password;
    let patternBits = 0;
    let foundCommon = false;
    let foundSequence = false;
    // At most MAX_PATTERNS passes, so a huge pasted text can't freeze the page.
    for (let pass = 0; pass < MAX_PATTERNS; pass++) {
      const sequence = findSequence(rest.toLowerCase());
      if (sequence) {
        rest = withoutRange(rest, sequence);
        patternBits += Math.log2(sequence[1] * 10);
        foundSequence = true;
        continue;
      }
      const common = findCommon(normalize(rest), commonPasswords);
      if (!common) break;
      rest = withoutRange(rest, common);
      patternBits += Math.log2(Math.max(commonPasswords.size, 2));
      foundCommon = true;
    }
    const remaining = rest.replaceAll(REMOVED, '');
    bits = patternBits + remaining.length * Math.log2(Math.max(charsetSize(password), 1));

    if (foundCommon) feedback.push('It contains a common password or word.');
    if (foundSequence) feedback.push('Avoid sequences like abcd, 1234 or qwerty, and repeated characters.');
    if (password.length < 12) feedback.push('Use at least 12 characters, or a passphrase of 5 or more words.');
    if (charsetSize(password) <= 26 && password.length < 20) {
      feedback.push('Mix in capitals, digits and symbols, or make it much longer.');
    }
  }

  const level = LEVEL_MIN_BITS.findLastIndex((min) => bits >= min);
  return {
    bits,
    level,
    label: LEVELS[level],
    feedback,
    crackSeconds: 2 ** bits / 2 / GUESSES_PER_SECOND,
  };
}

const UNITS = [
  ['year', 365 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

/** "less than a second", "3 hours", "centuries". */
export function formatDuration(seconds) {
  if (seconds < 1) return 'less than a second';
  if (seconds >= 100 * UNITS[0][1]) return 'centuries';
  const [unit, size] = UNITS.find(([, size]) => seconds >= size);
  const count = Math.round(seconds / size);
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}
