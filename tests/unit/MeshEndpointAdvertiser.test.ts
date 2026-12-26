import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  detectTailscaleIp,
  pickTailscaleIpFromInterfaces,
  pickPrimaryLanIp,
  computeSelfMeshEndpoints,
  endpointsEqual,
  advertiseSelfMeshEndpoints,
  resolveTailscaleBin,
  resolveMeshBindHost,
  announceAgainWhenAddressAppears,
  MISSING_ADDRESS_LOOK_MS,
  type NetIfaces,
  type MeshUrlRecorder,
} from '../../src/core/MeshUrlAdvertiser.js';
import type { MeshEndpoint } from '../../src/core/types.js';

describe('detectTailscaleIp', () => {
  it('returns the 100.64/10 address from `tailscale ip -4`', async () => {
    const exec = (_f: string, _a: string[], cb: (e: Error | null, s: string) => void) => cb(null, '100.64.165.27\n');
    const ip = await detectTailscaleIp({ execFileFn: exec, bin: '/Applications/Tailscale.app/Contents/MacOS/Tailscale', ifaces: null });
    expect(ip).toBe('100.64.165.27');
  });
  it('rejects a non-CGNAT address (spoofed/unexpected)', async () => {
    const exec = (_f: string, _a: string[], cb: (e: Error | null, s: string) => void) => cb(null, '192.168.1.5\n');
    expect(await detectTailscaleIp({ execFileFn: exec, bin: 'tailscale', ifaces: null })).toBeNull();
  });
  it('takes only the FIRST line (multi-address output)', async () => {
    const exec = (_f: string, _a: string[], cb: (e: Error | null, s: string) => void) => cb(null, '100.64.165.27\nfd7a::1\n');
    expect(await detectTailscaleIp({ execFileFn: exec, bin: 'tailscale', ifaces: null })).toBe('100.64.165.27');
  });
  it('fails silent (null) on exec error', async () => {
    const exec = (_f: string, _a: string[], cb: (e: Error | null, s: string) => void) => cb(new Error('ENOENT'), '');
    expect(await detectTailscaleIp({ execFileFn: exec, bin: 'tailscale', ifaces: null })).toBeNull();
  });
  it('null bin ⇒ null (tailscale not present)', async () => {
    expect(await detectTailscaleIp({ bin: null, ifaces: null })).toBeNull();
  });
});

describe('pickTailscaleIpFromInterfaces', () => {
  it('picks the 100.64/10 IPv4 bound to a macOS utun tunnel device', () => {
    const ifaces: NetIfaces = {
      lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
      en1: [{ address: '192.168.87.47', family: 'IPv4', internal: false }],
      utun11: [{ address: '100.124.55.70', family: 'IPv4', internal: false }],
    };
    expect(pickTailscaleIpFromInterfaces(ifaces)).toBe('100.124.55.70');
  });
  it('picks the Linux tailscale0 device', () => {
    const ifaces: NetIfaces = { tailscale0: [{ address: '100.64.165.27', family: 4, internal: false }] };
    expect(pickTailscaleIpFromInterfaces(ifaces)).toBe('100.64.165.27');
  });
  it('IGNORES a CGNAT address on a real NIC (ISP carrier-grade NAT is not a tailnet rope)', () => {
    const ifaces: NetIfaces = { en0: [{ address: '100.100.1.5', family: 'IPv4', internal: false }] };
    expect(pickTailscaleIpFromInterfaces(ifaces)).toBeNull();
  });
  it('IGNORES a non-CGNAT address on a utun device (a non-tailscale VPN tunnel)', () => {
    const ifaces: NetIfaces = { utun4: [{ address: '10.8.0.2', family: 'IPv4', internal: false }] };
    expect(pickTailscaleIpFromInterfaces(ifaces)).toBeNull();
  });
  it('returns null when the machine holds no tailnet address', () => {
    const ifaces: NetIfaces = { en0: [{ address: '192.168.1.10', family: 'IPv4', internal: false }] };
    expect(pickTailscaleIpFromInterfaces(ifaces)).toBeNull();
  });
});

describe('detectTailscaleIp — interface tier beats a wrong-copy CLI', () => {
  // THE REGRESSION (2026-08-19): two Tailscale installs, the app-bundle copy signed
  // out while the standalone daemon holds the tailnet address. The CLI tier answers
  // "logged out"; the machine must STILL advertise its working tailscale rope.
  it('returns the interface address even when the CLI reports logged out', async () => {
    const exec = (_f: string, _a: string[], cb: (e: Error | null, s: string) => void) =>
      cb(null, ''); // `tailscale ip -4` on a signed-out daemon: empty stdout
    const ifaces: NetIfaces = { utun11: [{ address: '100.124.55.70', family: 'IPv4', internal: false }] };
    expect(await detectTailscaleIp({ execFileFn: exec, bin: 'tailscale', ifaces })).toBe('100.124.55.70');
  });
  it('needs no tailscale binary at all when the interface carries the address', async () => {
    const ifaces: NetIfaces = { utun3: [{ address: '100.64.165.27', family: 'IPv4', internal: false }] };
    expect(await detectTailscaleIp({ bin: null, ifaces })).toBe('100.64.165.27');
  });
  it('falls back to the CLI when no interface carries a tailnet address', async () => {
    const exec = (_f: string, _a: string[], cb: (e: Error | null, s: string) => void) => cb(null, '100.64.165.27\n');
    const ifaces: NetIfaces = { en0: [{ address: '192.168.1.10', family: 'IPv4', internal: false }] };
    expect(await detectTailscaleIp({ execFileFn: exec, bin: 'tailscale', ifaces })).toBe('100.64.165.27');
  });
});

describe('resolveTailscaleBin', () => {
  it('prefers the macOS app-bundle path when it exists', () => {
    const exists = (p: string) => p === '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
    expect(resolveTailscaleBin(undefined, exists)).toBe('/Applications/Tailscale.app/Contents/MacOS/Tailscale');
  });
  it('falls back to the PATH name when no absolute path exists', () => {
    expect(resolveTailscaleBin(undefined, () => false)).toBe('tailscale');
  });
});

describe('pickPrimaryLanIp', () => {
  it('picks the first non-internal RFC-1918 IPv4 on an en*/eth* iface', () => {
    const ifaces: NetIfaces = {
      lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
      en0: [
        { address: 'fe80::1', family: 'IPv6', internal: false },
        { address: '192.168.87.67', family: 'IPv4', internal: false },
      ],
    };
    expect(pickPrimaryLanIp(ifaces)).toBe('192.168.87.67');
  });
  it('skips a CGNAT (tailscale) address — that is the tailscale rope, not lan', () => {
    const ifaces: NetIfaces = {
      utun3: [{ address: '100.64.165.27', family: 'IPv4', internal: false }], // not en*/eth*
      en0: [{ address: '10.0.0.5', family: 4, internal: false }],
    };
    expect(pickPrimaryLanIp(ifaces)).toBe('10.0.0.5');
  });
  it.each(['enp7s0', 'ens3', 'eno1', 'wlp2s0', 'wlan0', 'en0', 'eth1'])('reads a private address on %s', (name) => {
    expect(pickPrimaryLanIp({ [name]: [{ address: '10.77.0.2', family: 'IPv4', internal: false }] })).toBe('10.77.0.2');
  });
  it('a machine with a plain name keeps it, whatever else it has', () => {
    expect(pickPrimaryLanIp({
      wlp2s0: [{ address: '10.1.1.1', family: 'IPv4', internal: false }],
      eth1: [{ address: '10.2.2.2', family: 'IPv4', internal: false }],
    })).toBe('10.2.2.2');
  });
  it.each(['docker0', 'br-abc', 'veth12', 'virbr0', 'utun3'])('ignores %s, which no other machine can dial', (name) => {
    expect(pickPrimaryLanIp({ [name]: [{ address: '10.77.0.2', family: 'IPv4', internal: false }] })).toBeNull();
  });
  it('returns null when no private IPv4 present', () => {
    const ifaces: NetIfaces = { en0: [{ address: '8.8.8.8', family: 'IPv4', internal: false }] };
    expect(pickPrimaryLanIp(ifaces)).toBeNull();
  });
});

describe('computeSelfMeshEndpoints', () => {
  it('assembles all three ropes when present', () => {
    const out = computeSelfMeshEndpoints({
      cloudflareUrl: 'https://echo-mini.dawn-tunnel.dev',
      lanIp: '192.168.87.67',
      tailscaleIp: '100.64.165.27',
      port: 4042,
    });
    expect(out).toEqual([
      { kind: 'tailscale', url: 'http://100.64.165.27:4042' },
      { kind: 'lan', url: 'http://192.168.87.67:4042' },
      { kind: 'cloudflare', url: 'https://echo-mini.dawn-tunnel.dev' },
    ]);
  });
  it('omits absent ropes (cloudflare-only when no lan/tailscale)', () => {
    const out = computeSelfMeshEndpoints({ cloudflareUrl: 'https://x.dev', lanIp: null, tailscaleIp: null, port: 4042 });
    expect(out).toEqual([{ kind: 'cloudflare', url: 'https://x.dev' }]);
  });
  it('omits tailscale when tailscaleEnabled=false', () => {
    const out = computeSelfMeshEndpoints({
      cloudflareUrl: null,
      lanIp: '10.0.0.5',
      tailscaleIp: '100.64.0.9',
      port: 4042,
      tailscaleEnabled: false,
    });
    expect(out.map((e) => e.kind)).toEqual(['lan']);
  });

  it('lets an operator-known advertisedAddress replace auto-detection for that kind', () => {
    const out = computeSelfMeshEndpoints({
      cloudflareUrl: 'https://x.dev',
      lanIp: '192.168.1.4',
      tailscaleIp: null,
      advertisedAddress: '100.101.95.10',
      port: 4042,
    });
    expect(out).toContainEqual({ kind: 'tailscale', url: 'http://100.101.95.10:4042' });
    expect(out).toContainEqual({ kind: 'lan', url: 'http://192.168.1.4:4042' });
  });

  it('rejects an invalid/public-http advertisedAddress override', () => {
    const out = computeSelfMeshEndpoints({
      cloudflareUrl: null, lanIp: null, tailscaleIp: null,
      advertisedAddress: 'http://8.8.8.8:4042', port: 4042,
    });
    expect(out).toEqual([]);
  });
});

describe('advertiseSelfMeshEndpoints', () => {
  function mkRecorder(): MeshUrlRecorder & { written: MeshEndpoint[] | undefined } {
    let stored: MeshEndpoint[] | undefined;
    return {
      written: undefined,
      getMachineUrl: () => null,
      updateMachineUrl: () => {},
      getMachineEndpoints: () => stored,
      updateMachineEndpoints(_id, eps) {
        stored = eps;
        (this as { written?: MeshEndpoint[] }).written = eps;
      },
    };
  }
  const eps: MeshEndpoint[] = [{ kind: 'tailscale', url: 'http://100.64.0.1:4042' }];

  it('writes on first advertise, returns true', () => {
    const r = mkRecorder();
    expect(advertiseSelfMeshEndpoints(r, 'self', eps)).toBe(true);
    expect(r.written).toEqual(eps);
  });
  it('is idempotent (no re-write when unchanged)', () => {
    const r = mkRecorder();
    advertiseSelfMeshEndpoints(r, 'self', eps);
    expect(advertiseSelfMeshEndpoints(r, 'self', eps)).toBe(false);
  });
  it('no-op when the recorder does not support endpoints (un-upgraded)', () => {
    const r: MeshUrlRecorder = { getMachineUrl: () => null, updateMachineUrl: () => {} };
    expect(advertiseSelfMeshEndpoints(r, 'self', eps)).toBe(false);
  });
  it('endpointsEqual is order-independent', () => {
    expect(endpointsEqual([eps[0], { kind: 'lan', url: 'http://10.0.0.1:4042' }], [{ kind: 'lan', url: 'http://10.0.0.1:4042' }, eps[0]])).toBe(true);
    expect(endpointsEqual(eps, [])).toBe(false);
  });
});

describe('resolveMeshBindHost (1.3.630 bind-inert regression)', () => {
  // THE regression: loadConfig ALWAYS defaults host to '127.0.0.1', so a mesh-active
  // agent with no explicit host MUST still bind 0.0.0.0 — the bug was that the
  // loopback default shadowed the mesh default, leaving the server on 127.0.0.1.
  it('mesh-active + defaulted loopback host ⇒ 0.0.0.0 (the bug)', () => {
    expect(resolveMeshBindHost({ configHost: '127.0.0.1', meshBindActive: true })).toBe('0.0.0.0');
  });
  it('mesh-active + undefined host ⇒ 0.0.0.0', () => {
    expect(resolveMeshBindHost({ configHost: undefined, meshBindActive: true })).toBe('0.0.0.0');
  });
  it("mesh-active + 'localhost'/'::1' treated as loopback ⇒ 0.0.0.0", () => {
    expect(resolveMeshBindHost({ configHost: 'localhost', meshBindActive: true })).toBe('0.0.0.0');
    expect(resolveMeshBindHost({ configHost: '::1', meshBindActive: true })).toBe('0.0.0.0');
  });
  it('NOT mesh-active (single machine) ⇒ 127.0.0.1 (never newly exposed)', () => {
    expect(resolveMeshBindHost({ configHost: '127.0.0.1', meshBindActive: false })).toBe('127.0.0.1');
    expect(resolveMeshBindHost({ configHost: undefined, meshBindActive: false })).toBe('127.0.0.1');
  });
  it('explicit NON-loopback host wins over the mesh default', () => {
    expect(resolveMeshBindHost({ configHost: '192.168.1.50', meshBindActive: true })).toBe('192.168.1.50');
    expect(resolveMeshBindHost({ configHost: '0.0.0.0', meshBindActive: false })).toBe('0.0.0.0');
  });
  it('meshTransport.bindHost is the escape hatch (force loopback on a mesh agent)', () => {
    expect(resolveMeshBindHost({ configHost: '127.0.0.1', meshBindActive: true, meshBindHostOverride: '127.0.0.1' })).toBe('127.0.0.1');
  });
  it('explicit non-loopback host outranks bindHost override', () => {
    expect(resolveMeshBindHost({ configHost: '10.1.2.3', meshBindActive: true, meshBindHostOverride: '0.0.0.0' })).toBe('10.1.2.3');
  });
});

describe('announceAgainWhenAddressAppears', () => {
  const LAN: NetIfaces = { en0: [{ address: '192.168.1.5', family: 'IPv4', internal: false }] };
  const BOTH: NetIfaces = { ...LAN, utun4: [{ address: '100.64.0.9', family: 'IPv4', internal: false }] };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => {
    announceAgainWhenAddressAppears({ missing: { tailscale: false, lan: false }, announce: () => {} });
    vi.useRealTimers();
  });

  it('announces once when the Tailscale address appears after the start', () => {
    let now = LAN;
    const announce = vi.fn();
    announceAgainWhenAddressAppears({ missing: { tailscale: true, lan: false }, announce, readIfaces: () => now });
    vi.advanceTimersByTime(MISSING_ADDRESS_LOOK_MS * 40);
    expect(announce).not.toHaveBeenCalled();
    now = BOTH;
    vi.advanceTimersByTime(MISSING_ADDRESS_LOOK_MS * 3);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('announces when the LAN address was the missing one', () => {
    const announce = vi.fn();
    announceAgainWhenAddressAppears({ missing: { tailscale: true, lan: true }, announce, readIfaces: () => LAN });
    vi.advanceTimersByTime(MISSING_ADDRESS_LOOK_MS);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('does nothing when nothing was missing, and a complete announcement ends a pending look', () => {
    const announce = vi.fn();
    announceAgainWhenAddressAppears({ missing: { tailscale: true, lan: false }, announce, readIfaces: () => BOTH });
    announceAgainWhenAddressAppears({ missing: { tailscale: false, lan: false }, announce, readIfaces: () => BOTH });
    vi.advanceTimersByTime(MISSING_ADDRESS_LOOK_MS * 3);
    expect(announce).not.toHaveBeenCalled();
  });

  it('a newer announcement replaces the pending look', () => {
    const older = vi.fn();
    const newer = vi.fn();
    announceAgainWhenAddressAppears({ missing: { tailscale: true, lan: false }, announce: older, readIfaces: () => BOTH });
    announceAgainWhenAddressAppears({ missing: { tailscale: true, lan: false }, announce: newer, readIfaces: () => BOTH });
    vi.advanceTimersByTime(MISSING_ADDRESS_LOOK_MS);
    expect(older).not.toHaveBeenCalled();
    expect(newer).toHaveBeenCalledTimes(1);
  });
});
