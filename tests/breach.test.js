import { describe, expect, it } from 'vitest';
import { breachCount, countInRange, sha1Hex } from '../src/breach.js';

describe('breach check', () => {
  it('hashes with SHA-1', async () => {
    expect(await sha1Hex('password')).toBe('5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8');
  });

  it('reads the count for the matching suffix only', () => {
    const body = 'AAAA:3\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\nFFFF:0';
    expect(countInRange(body, '1E4C9B93F3F0682250B6CF8331B7EE68FD8')).toBe(9545824);
    expect(countInRange(body, 'BBBB')).toBe(0);
    expect(countInRange(body, 'FFFF')).toBe(0); // padding entries have a count of 0
  });

  it('sends only the first 5 characters of the hash', async () => {
    const requests = [];
    const fetchImpl = async (url, options) => {
      requests.push({ url, options });
      return { ok: true, text: async () => '1E4C9B93F3F0682250B6CF8331B7EE68FD8:42' };
    };
    expect(await breachCount('password', { fetchImpl })).toBe(42);
    expect(requests[0].url).toBe('https://api.pwnedpasswords.com/range/5BAA6');
    expect(requests[0].options.headers['Add-Padding']).toBe('true');
  });

  it('throws when the service answers with an error', async () => {
    const fetchImpl = async () => ({ ok: false, status: 503, text: async () => '' });
    await expect(breachCount('password', { fetchImpl })).rejects.toThrow('503');
  });
});
