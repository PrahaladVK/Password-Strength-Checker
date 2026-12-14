import { readFileSync } from 'node:fs';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

const files = {
  'top-10k-passwords.txt': readFileSync('public/top-10k-passwords.txt', 'utf8'),
  'diceware-en.txt': readFileSync('public/diceware-en.txt', 'utf8'),
};

let breachBody;

beforeEach(() => {
  breachBody = '';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      if (url in files) return { ok: true, text: async () => files[url] };
      return { ok: true, text: async () => breachBody };
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

async function renderApp() {
  render(<App />);
  // Wait for the word lists.
  await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Generate a passphrase' })).toBeEnabled());
}

it('rates a common password very weak and reports a breach', async () => {
  breachBody = '1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824';
  await renderApp();
  await userEvent.type(screen.getByLabelText('Password'), 'password');

  expect(screen.getByText('Very weak')).toBeInTheDocument();
  const found = `Found ${(9545824).toLocaleString()} times`;
  expect(await screen.findByText(found, { exact: false }, { timeout: 3000 })).toBeInTheDocument();
  const breachRequests = fetch.mock.calls.filter(([url]) => String(url).includes('pwnedpasswords'));
  expect(breachRequests).toHaveLength(1); // once after typing stops, not once per key
});

it('generates a passphrase that is rated strong and not common', async () => {
  await renderApp();
  await userEvent.click(screen.getByRole('button', { name: 'Generate a passphrase' }));

  const value = screen.getByLabelText('Password').value;
  expect(value.split('-')).toHaveLength(5);
  expect(screen.getByText('Strong')).toBeInTheDocument();
  expect(screen.queryByText(/common/)).not.toBeInTheDocument();
  expect(await screen.findByText('Not found in known data breaches.', {}, { timeout: 3000 })).toBeInTheDocument();
});

it('says so when the breach check fails', async () => {
  await renderApp();
  fetch.mockImplementation(async (url) => {
    if (url in files) return { ok: true, text: async () => files[url] };
    throw new TypeError('Failed to fetch');
  });
  await userEvent.type(screen.getByLabelText('Password'), 'Xk9#vQ2$mZ7!pL4@');
  expect(await screen.findByText(/Couldn’t reach Have I Been Pwned/, {}, { timeout: 3000 })).toBeInTheDocument();
  expect(screen.getByText('Very strong')).toBeInTheDocument();
});

it('clears the password', async () => {
  await renderApp();
  await userEvent.type(screen.getByLabelText('Password'), 'abc');
  await act(() => userEvent.click(screen.getByRole('button', { name: 'Clear' })));
  expect(screen.getByLabelText('Password')).toHaveValue('');
  expect(screen.queryByRole('meter')).not.toBeInTheDocument();
});
