// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor, cleanup, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

const sdk = vi.hoisted(() => ({ context: null, override: null, listeners: new Set(), delay: null,
  waitForInitialization: vi.fn(async () => {}), close: vi.fn() }));
vi.mock('launchdarkly-js-client-sdk', () => ({ initialize: vi.fn((id, context) => {
  sdk.context = context;
  return { waitForInitialization: sdk.waitForInitialization, close: sdk.close,
    identify: async context => { if (sdk.delay) await sdk.delay; sdk.context = context; },
    variationDetail: () => ({ value: sdk.override ?? (sdk.context.branch.key === 'branch-a' && sdk.context.gstin?.key === 'reg-consignee-a'), reason: { kind: 'RULE_MATCH' } }),
    on: (event, listener) => sdk.listeners.add(listener), off: (event, listener) => sdk.listeners.delete(listener) };
}) }));

beforeEach(() => { vi.stubEnv('VITE_LAUNCHDARKLY_CLIENT_SIDE_ID', 'test-client-id'); sdk.context = null; sdk.override = null; sdk.delay = null; sdk.listeners.clear(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });
async function login() { const user = userEvent.setup(); render(<App />); await user.click(screen.getByRole('button', { name: /Continue/ })); return user; }
async function enable(user) { await user.selectOptions(screen.getByLabelText('Consignee GSTIN'), 'reg-consignee-a'); await screen.findByRole('button', { name: /Scan Invoice/ }); }

test('login selects predefined user; missing consignee hides scan even if flag true', async () => {
  sdk.override = true;
  const user = userEvent.setup(); render(<App />);
  await user.selectOptions(screen.getByLabelText('Staff member'), 'user-456');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  await screen.findByText('Connected');
  expect(sdk.context.user.key).toBe('user-456');
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
});

test('eligible selection shows scan; branch and consignee changes hide it', async () => {
  const user = await login(); await enable(user);
  expect(sdk.context.gstin.key).toBe('reg-consignee-a');
  await user.click(screen.getByRole('button', { name: /Scan Invoice/ }));
  expect(screen.getByText(/Demo scan complete/)).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Active branch'), 'branch-b');
  await waitFor(() => expect(sdk.context.branch.key).toBe('branch-b'));
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
  await user.selectOptions(screen.getByLabelText('Active branch'), 'branch-a');
  await screen.findByRole('button', { name: /Scan Invoice/ });
  await user.selectOptions(screen.getByLabelText('Consignee GSTIN'), 'reg-consignee-b');
  await waitFor(() => expect(sdk.context.gstin.key).toBe('reg-consignee-b'));
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
});

test('pending context updates hide old eligibility and newest selection wins', async () => {
  const user = await login(); await enable(user);
  let finish; sdk.delay = new Promise(resolve => { finish = resolve; });
  await user.selectOptions(screen.getByLabelText('Active branch'), 'branch-b');
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
  await user.selectOptions(screen.getByLabelText('Active branch'), 'branch-c');
  await act(async () => { finish(); });
  await waitFor(() => expect(sdk.context.branch.key).toBe('branch-c'));
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
});

test('live flag change hides scan and sign-out closes client', async () => {
  const user = await login(); await enable(user);
  await act(async () => { sdk.override = false; sdk.listeners.forEach(listener => listener()); });
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(screen.getByLabelText('Staff member')).toBeTruthy(); expect(sdk.close).toHaveBeenCalledOnce();
});

test('without client-side ID scan stays hidden and setup message is shown', async () => {
  vi.stubEnv('VITE_LAUNCHDARKLY_CLIENT_SIDE_ID', '');
  const user = await login(); await user.selectOptions(screen.getByLabelText('Consignee GSTIN'), 'reg-consignee-a');
  expect(screen.getByText(/Set VITE_LAUNCHDARKLY_CLIENT_SIDE_ID/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Scan Invoice/ })).toBeNull();
});
