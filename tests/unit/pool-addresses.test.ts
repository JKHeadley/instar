import { expect, it, vi } from 'vitest';
import { fetchPoolAddress, poolAddresses } from '../../src/server/poolAddresses.js';

it('uses only the active roster and never restores an omitted address', () => {
  const url = 'https://localhost';
  const active = poolAddresses({
    meshSelfId: 'self',
    listPoolMachines: () => ['self', 'paired', 'missing'].map(machineId => ({ machineId, lastKnownUrl: url })),
    resolvePeerUrls: () => ['self', 'paired', 'removed'].map(machineId => ({ machineId, url, kind: 'lan' })),
  });
  expect(active).toMatchObject([{ machineId: 'paired', url, kind: 'lan' }, { machineId: 'missing', url: '' }]);
});

it('changes address for a write only after a definite failure to connect', async () => {
  const [peer] = poolAddresses({
    listPoolMachines: () => [{ machineId: 'paired' }],
    resolvePeerUrls: () => [{ machineId: 'paired', url: 'https://localhost', kind: 'lan',
      ropes: [{ url: 'https://unlisted.invalid', kind: 'cloudflare' }, { url: 'https://localhost:3', kind: 'tailscale' }] }],
  });
  const signal = new AbortController().signal;
  const dial = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(Object.assign(new TypeError('connect'), { cause: { code: 'ECONNREFUSED' } }))
    .mockResolvedValue(new Response(null, { status: 204 }));
  try {
    const init = { method: 'PATCH', signal, body: '{}' };
    expect((await fetchPoolAddress(undefined, peer, '/test', init)).status).toBe(204);
    expect(dial.mock.calls.map(([url, options]) => [url, options?.signal])).toEqual([
      ['https://localhost/test', signal], ['https://localhost:3/test', signal],
    ]);
    await expect(fetchPoolAddress(undefined, { ...peer, url: 'https://unlisted.invalid' }, '/test', init)).rejects.toThrow('url-rejected');
    expect(dial).toHaveBeenCalledTimes(2);
  } finally { dial.mockRestore(); }
});
