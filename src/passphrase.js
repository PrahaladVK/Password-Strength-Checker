/** A uniformly random whole number from 0 to max - 1, from the browser's secure random generator. */
export function secureRandomInt(max, getRandomValues = (array) => crypto.getRandomValues(array)) {
  // Reject values from the last partial block, so every result is equally likely.
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  do {
    getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
}

export function generatePassphrase(wordlist, wordCount = 5, randomInt = secureRandomInt) {
  if (wordlist.length === 0) throw new Error('The word list is empty.');
  return Array.from({ length: wordCount }, () => wordlist[randomInt(wordlist.length)]).join('-');
}
