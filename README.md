# Password Strength Checker

A React app that estimates how strong a password is and generates passphrases. Everything runs in the browser.

As you type, it shows a strength rating, an entropy estimate in bits, and roughly how long the password would take to guess at 10 billion guesses a second. The estimate looks for the shortcuts an attacker tries first:

- the 10,000 most common passwords, also with letters swapped for look-alikes (p@ssw0rd) or digits and symbols added at the end
- common passwords inside longer ones
- keyboard and alphabet sequences (qwerty, abcd, 1234) and repeated characters
- passphrases made of words from the EFF list, which are counted by the number of words

A moment after you stop typing, it also checks the password against [Have I Been Pwned](https://haveibeenpwned.com/Passwords). The password itself is never sent: only the first 5 characters of its SHA-1 hash, and the site returns every breached hash that starts with them.

The generator picks 5 words from the [EFF large word list](https://www.eff.org/dice) with the browser's secure random number generator, which gives about 64 bits.

The ratings are estimates, not guarantees. A password that looks random to the checker may still be one you've used elsewhere, and reused passwords are unsafe however strong they look.

## Running it

You need Node.js 20.19 or newer.

```
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173. `npm run build` writes a static site to `dist/`, which can be hosted anywhere, including GitHub Pages.

## Files

- `src/scoring.js`: the strength estimate
- `src/breach.js`: the Have I Been Pwned check
- `src/passphrase.js`: the passphrase generator
- `src/App.jsx`: the page
- `public/top-10k-passwords.txt`: the 10,000 most common passwords
- `public/diceware-en.txt`: the EFF large word list
- `tests/`: tests, which run without a network connection

## Checks

```
npm run lint
npm run format:check
npm test
```

CI runs these and a build on every push.

## License

[MIT](LICENSE)
