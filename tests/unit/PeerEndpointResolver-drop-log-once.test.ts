import { describe, it, expect } from 'vitest';
import { PeerEndpointResolver, type PeerEndpointResolverConfig } from '../../src/core/PeerEndpointResolver.js';

const config: PeerEndpointResolverConfig = {
  enabled: true,
  hedgeDelayMs: 1500,
  priorityTailscale: 10,
  priorityLan: 20,
  priorityCloudflare: 30,
  tailscaleEnabled: true,
  lanSubnetGate: true,
  unhealthyAfterFailures: 3,
  endpointEvictionMs: 3_600_000,
  maxProbeBackoffMs: 300_000,
  requestTimeoutMs: 30_000,
};

function mk() {
  const lines: string[] = [];
  const r = new PeerEndpointResolver({ config, ownCidrs: () => ['192.168.87.67/24'], logger: (m) => lines.push(m) });
  return { r, lines };
}

const OTHER_LAN = [{ kind: 'lan' as const, url: 'http://172.22.96.135:4042' }];
const PLAIN_HTTP = 'http://192.168.87.48:4042';

describe('PeerEndpointResolver logs a dropped endpoint once, not on every resolve', () => {
  it('2000 resolves of the same peer log each drop once', () => {
    const { r, lines } = mk();
    for (let i = 0; i < 2000; i++) expect(r.resolve('peerA', OTHER_LAN, PLAIN_HTTP)).toEqual([]);
    expect(lines).toEqual([
      'drop endpoint (lan different subnet) 172.22.96.135',
      `drop endpoint (cloudflare not public-https) ${PLAIN_HTTP}`,
    ]);
  });

  it('each peer gets its own line', () => {
    const { r, lines } = mk();
    r.resolve('peerA', OTHER_LAN, undefined);
    r.resolve('peerB', OTHER_LAN, undefined);
    r.resolve('peerA', OTHER_LAN, undefined);
    expect(lines).toHaveLength(2);
  });

  it('a drop that goes away and comes back is logged again', () => {
    const { r, lines } = mk();
    r.resolve('peerA', OTHER_LAN, undefined);
    r.resolve('peerA', [{ kind: 'lan', url: 'http://192.168.87.10:4042' }], undefined);
    r.resolve('peerA', OTHER_LAN, undefined);
    expect(lines).toHaveLength(2);
  });

  it('a new drop for the same peer is logged while the old one stays quiet', () => {
    const { r, lines } = mk();
    r.resolve('peerA', OTHER_LAN, undefined);
    r.resolve('peerA', OTHER_LAN, PLAIN_HTTP);
    expect(lines).toEqual([
      'drop endpoint (lan different subnet) 172.22.96.135',
      `drop endpoint (cloudflare not public-https) ${PLAIN_HTTP}`,
    ]);
  });
});
