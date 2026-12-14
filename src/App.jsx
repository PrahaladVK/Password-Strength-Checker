import { useEffect, useState } from 'react';
import { breachCount } from './breach.js';
import { generatePassphrase } from './passphrase.js';
import { analyzePassword, formatDuration, LEVELS, parseCommonPasswords, parseWordlist } from './scoring.js';

const BREACH_CHECK_DELAY_MS = 600;
const PASSPHRASE_WORDS = 5;
const LEVEL_COLORS = ['#dc2626', '#ea580c', '#fbbf24', '#65a30d', '#16a34a'];

async function loadText(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
}

/** The breach check for the password, run a moment after typing stops. */
function useBreachCheck(password) {
  const [state, setState] = useState({ password: '', status: 'idle', count: 0 });

  useEffect(() => {
    if (!password) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState({ password, status: 'checking', count: 0 });
      try {
        const count = await breachCount(password, { signal: controller.signal });
        setState({ password, status: 'done', count });
      } catch (error) {
        if (!controller.signal.aborted) setState({ password, status: 'error', count: 0, error });
      }
    }, BREACH_CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [password]);

  // A result for an earlier password doesn't apply any more.
  return state.password === password ? state : { status: password ? 'waiting' : 'idle', count: 0 };
}

export default function App() {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [lists, setLists] = useState({ commonPasswords: new Set(), wordlist: [], error: null });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([loadText('top-10k-passwords.txt'), loadText('diceware-en.txt')])
      .then(([common, words]) =>
        setLists({ commonPasswords: parseCommonPasswords(common), wordlist: parseWordlist(words), error: null }),
      )
      .catch((error) => setLists((current) => ({ ...current, error })));
  }, []);

  const breach = useBreachCheck(password);
  const analysis = analyzePassword(password, lists);
  const breached = breach.status === 'done' && breach.count > 0;
  const level = breached ? 0 : analysis?.level;

  function generate() {
    setPassword(generatePassphrase(lists.wordlist, PASSPHRASE_WORDS));
    setVisible(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  function clear() {
    setPassword('');
    setVisible(false);
  }

  return (
    <main className="card">
      <h1>Password Strength Checker</h1>
      <label htmlFor="password">Password</label>
      <div className="row">
        <input
          id="password"
          type={visible ? 'text' : 'password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="off"
          spellCheck="false"
        />
        <button type="button" onClick={() => setVisible((value) => !value)} aria-pressed={visible}>
          {visible ? 'Hide' : 'Show'}
        </button>
        <button type="button" onClick={copy} disabled={!password}>
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={clear} disabled={!password}>
          Clear
        </button>
      </div>

      <button type="button" className="primary" onClick={generate} disabled={lists.wordlist.length === 0}>
        Generate a passphrase
      </button>
      {lists.error && (
        <p className="error">Couldn&apos;t load the word lists, so common passwords aren&apos;t detected.</p>
      )}

      {analysis && (
        <section aria-live="polite">
          <p className="strength">
            Strength: <span style={{ color: LEVEL_COLORS[level] }}>{LEVELS[level]}</span>
          </p>
          <div
            className="meter"
            role="meter"
            aria-label="Strength"
            aria-valuemin={0}
            aria-valuemax={LEVELS.length - 1}
            aria-valuenow={level}
          >
            <div style={{ width: `${((level + 1) / LEVELS.length) * 100}%`, background: LEVEL_COLORS[level] }} />
          </div>
          <p>About {Math.round(analysis.bits)} bits of entropy.</p>
          <p>
            Time to guess at 10 billion guesses a second:{' '}
            {breached ? 'instantly, it is on attackers’ lists' : formatDuration(analysis.crackSeconds)}.
          </p>
          <p className="breach">
            {breach.status === 'waiting' || breach.status === 'checking'
              ? 'Checking Have I Been Pwned...'
              : breach.status === 'error'
                ? 'Couldn’t reach Have I Been Pwned, so the breach check was skipped.'
                : breached
                  ? `Found ${breach.count.toLocaleString()} times in data breaches. Don’t use it.`
                  : 'Not found in known data breaches.'}
          </p>
          {analysis.feedback.length > 0 && (
            <ul>
              {analysis.feedback.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <footer>
        Your password stays in this page. The breach check sends only the first 5 characters of its SHA-1 hash to{' '}
        <a href="https://haveibeenpwned.com/Passwords" target="_blank" rel="noopener noreferrer">
          Have I Been Pwned
        </a>
        . Passphrases use the{' '}
        <a href="https://www.eff.org/dice" target="_blank" rel="noopener noreferrer">
          EFF large word list
        </a>{' '}
        and the browser&apos;s secure random numbers.
      </footer>
    </main>
  );
}
