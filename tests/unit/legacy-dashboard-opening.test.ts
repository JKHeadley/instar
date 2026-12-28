import { it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

it('marks just the first visible legacy dashboard poll with owner proof', async () => {
  const html = fs.readFileSync(path.resolve('dashboard/index.html'), 'utf8');
  const body = html.match(/let legacyOpeningSent = false;[\s\S]+?(?=async function refreshPoolSessions)/)?.[0];
  expect(body).toBeTruthy();
  expect(html).toContain('const r = await fetchPoolSessions();');
  const make = new Function('document', 'navigator', 'location', 'isScopedToken', 'operatorSessionToken', 'fetch',
    "const token = 'test';" + body + '\nreturn fetchPoolSessions;');
  const page = { visibilityState: 'hidden' };
  const location = { pathname: '/dashboard/legacy' };
  const fetch = vi.fn(async (_url: string, _opts: { headers: Record<string, string> }) => ({ ok: true }));
  const open = make(page, {}, location, () => false, 'proof', fetch);
  const headers = () => fetch.mock.calls.at(-1)![1].headers;
  await open();
  expect(headers()).toEqual({ Authorization: 'Bearer test' });
  page.visibilityState = 'visible';
  fetch.mockResolvedValueOnce({ ok: false });
  await open();
  expect(headers()['X-Instar-Legacy-Open']).toBe('1');
  await open();
  expect(headers()).toMatchObject({ 'X-Instar-Legacy-Open': '1', 'X-Instar-Operator-Session': 'proof' });
  await open();
  expect(headers()).toEqual({ Authorization: 'Bearer test' });
  for (const poll of [make(page, {}, location, () => false, '', fetch),
    make(page, { webdriver: true }, location, () => true, '', fetch),
    make(page, {}, { pathname: '/dashboard/preview/' }, () => true, '', fetch)]) {
    await poll();
    expect(headers()).toEqual({ Authorization: 'Bearer test' });
  }
  const scoped = make(page, {}, location, () => true, '', fetch);
  fetch.mockRejectedValueOnce(new Error('offline'));
  await expect(scoped()).rejects.toThrow('offline');
  await Promise.all([scoped(), scoped()]);
  expect(fetch.mock.calls.slice(-2).map(call => call[1].headers['X-Instar-Legacy-Open'])).toEqual(['1', undefined]);
});
