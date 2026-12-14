// Checks a password against Have I Been Pwned without sending it: only the
// first 5 characters of its SHA-1 hash leave the page, and the site returns
// every breached hash that starts with them (k-anonymity).

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';

export async function sha1Hex(text) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** How often the hash suffix appears in a range response ("SUFFIX:COUNT" lines). */
export function countInRange(body, suffix) {
  for (const line of body.split('\n')) {
    const [lineSuffix, count] = line.trim().split(':');
    if (lineSuffix === suffix) return Number(count) || 0;
  }
  return 0;
}

/** How many times the password appears in known data breaches. Throws if the check fails. */
export async function breachCount(password, { fetchImpl = fetch, signal } = {}) {
  const hash = await sha1Hex(password);
  const response = await fetchImpl(RANGE_URL + hash.slice(0, 5), {
    headers: { 'Add-Padding': 'true' }, // padded responses hide how many hashes matched
    signal,
  });
  if (!response.ok) throw new Error(`Have I Been Pwned answered ${response.status}`);
  return countInRange(await response.text(), hash.slice(5));
}
