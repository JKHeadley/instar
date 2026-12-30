/**
 * MeshUrlAdvertiser — populate a machine's `lastKnownUrl` so cross-machine
 * routing can actually reach it.
 *
 * THE BUG THIS FIXES (found via real-hardware dogfooding, 2026-05-29):
 * the Multi-Machine Session Pool routes every cross-machine RPC (deliver /
 * transfer / lease) to a peer by reading `registry.machines[id].lastKnownUrl`.
 * But the only writer of that field — `MachineIdentityManager.updateMachineUrl`
 * — had ZERO callers. So in production every peer's URL was null, the peer
 * filters (`!!e.lastKnownUrl`) dropped every peer, and no session could ever be
 * delivered or transferred across machines. The 3-tier tests missed it because
 * they inject peers with mock URLs and never exercise the runtime "where does
 * lastKnownUrl come from" path.
 *
 * A machine's reachable URL is its tunnel URL: a named tunnel's hostname is
 * known from config; a quick tunnel's URL is only known once `tunnel.start()`
 * resolves it. This module turns either into the value to advertise, and writes
 * it into the registry entry — from where the existing git-backed registry sync
 * (RegistrySyncDebouncer) propagates it to peers.
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import type { MeshEndpoint } from './types.js';
import { lastingEndpoints } from './lastingLink.js';
import { hostOf, isPublicHttps, isRfc1918, isTailscaleCgnat } from './PeerEndpointResolver.js';

export interface MeshTunnelConfig {
  enabled?: boolean;
  type?: string;
  hostname?: string;
  token?: string;
  configFile?: string;
}

/**
 * Resolve the URL this machine should advertise to the mesh.
 *
 * Preference order:
 *  1. A concretely-resolved tunnel URL (quick tunnels only know it at runtime;
 *     `tunnel.start()` returns it). This is authoritative when present, except a
 *     throwaway trycloudflare.com name on a machine whose `hostname` is served from
 *     outside the agent (no token, no configFile): that name dies at the next
 *     restart, the hostname stays. With a token or configFile the throwaway tunnel
 *     is the backup for a named one that failed, so its address keeps winning.
 *  2. A named tunnel's deterministic `https://<hostname>`.
 *  3. null — no reachable URL (tunnel disabled / not configured). A machine
 *     with no tunnel is genuinely not reachable cross-machine; advertising
 *     nothing is correct (peers will skip it rather than route to a dead URL).
 */
export function resolveAdvertisedMeshUrl(
  tunnel: MeshTunnelConfig | undefined,
  resolvedTunnelUrl?: string | null,
): string | null {
  const host = tunnel?.enabled !== false ? tunnel?.hostname?.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '') : '';
  const resolved = resolvedTunnelUrl?.trim().replace(/\/+$/, '') ?? '';
  if (/^https?:\/\/\S+$/.test(resolved)) {
    const throwaway = /^https:\/\/[^/]+\.trycloudflare\.com$/i.test(resolved);
    if (!(throwaway && host && !tunnel?.token && !tunnel?.configFile)) return resolved;
  }
  return host ? `https://${host}` : null;
}

/** Minimal slice of MachineIdentityManager this module needs (keeps it testable). */
export interface MeshUrlRecorder {
  getMachineUrl(machineId: string): string | null;
  updateMachineUrl(machineId: string, url: string): void;
  /** multi-transport-mesh-comms — write this machine's advertised endpoint set. */
  getMachineEndpoints?(machineId: string): MeshEndpoint[] | undefined;
  updateMachineEndpoints?(machineId: string, endpoints: MeshEndpoint[]): void;
}

/**
 * Advertise this machine's reachable URL into its own registry entry so peers
 * can route to it. Idempotent (no write when unchanged), and tolerant when the
 * self entry isn't present yet (best-effort — boot ordering can race the
 * registration). Returns true iff it wrote a new value.
 */
export function advertiseSelfMeshUrl(
  recorder: MeshUrlRecorder,
  selfMachineId: string,
  url: string | null,
  log?: (msg: string) => void,
): boolean {
  if (!url || !selfMachineId) return false;
  try {
    if (recorder.getMachineUrl(selfMachineId) === url) return false; // idempotent
    recorder.updateMachineUrl(selfMachineId, url);
    log?.(`  Mesh: advertised self URL → ${url}`);
    return true;
  } catch { // @silent-fallback-ok: registration can race boot; false schedules the existing later lifecycle retry
    // Self entry not present yet — caller may retry on a later lifecycle event.
    return false;
  }
}

// ── multi-transport-mesh-comms (Layer 0) — endpoint discovery + advertisement ──
// This EXTENDS the advertiser above (NOT a second module racing the same registry
// write): computeSelfMeshEndpoints is computed alongside lastKnownUrl and written
// at the same updateMachineUrl write-point. Spec: docs/specs/multi-transport-mesh-comms.md.

/** Candidate macOS/Linux locations for the tailscale CLI (Decision 16 — not on PATH on macOS). */
const TAILSCALE_BIN_CANDIDATES = [
  'tailscale', // PATH (Linux / brew symlink)
  '/Applications/Tailscale.app/Contents/MacOS/Tailscale', // macOS GUI app bundle
  '/usr/local/bin/tailscale',
  '/opt/homebrew/bin/tailscale',
];

/** Resolve the tailscale binary path, or null if none present. */
export function resolveTailscaleBin(candidates: string[] = TAILSCALE_BIN_CANDIDATES, exists = existsSync): string | null {
  for (const c of candidates) {
    if (c === 'tailscale') {
      // PATH form — assume the OS resolves it; only used when absolute paths miss.
      continue;
    }
    if (exists(c)) return c;
  }
  // Fall back to the PATH name (execFile will ENOENT if truly absent → null IP).
  return 'tailscale';
}

export type ExecFileFn = (
  file: string,
  args: string[],
  cb: (err: Error | null, stdout: string) => void,
) => void;

const defaultExecFile: ExecFileFn = (file, args, cb) => {
  execFile(file, args, { timeout: 3000 }, (err, stdout) => cb(err, String(stdout ?? '')));
};

/**
 * Tunnel-device interface names that carry a Tailscale address: macOS assigns the
 * tailnet IP to a `utun<N>` device; Linux/BSD to `tailscale0` (or `ts<N>`). Deliberately
 * NARROW: a carrier-grade-NAT ISP can hand a 100.64/10 address to a real `en0`, and
 * advertising THAT as a tailscale rope would be a false positive.
 */
const TAILSCALE_IFACE_RE = /^(utun\d*|tailscale\d*|ts\d+)$/i;

/**
 * Pick this machine's Tailscale IPv4 from its OWN network interfaces — a non-internal
 * 100.64/10 IPv4 bound to a tunnel device (see TAILSCALE_IFACE_RE). Pure over the
 * supplied interfaces map; null when the machine holds no tailnet address.
 *
 * WHY THIS IS THE PRIMARY SOURCE (found via real-hardware dogfooding, 2026-08-19):
 * `detectTailscaleIp` previously asked a tailscale CLI *binary* whether the machine
 * had an address. On a machine with TWO Tailscale installs (the macOS app bundle AND
 * a standalone/brew copy) the two CLIs talk to DIFFERENT daemons over different
 * sockets. `resolveTailscaleBin` prefers the app bundle; if THAT copy is signed out
 * while the standalone daemon is the one actually up and holding the tailnet address,
 * the CLI answers "logged out" and the machine advertises NO tailscale rope — while
 * the rope is demonstrably working (the operator's laptop, reachable over tailscale
 * from another machine at the very moment its own agent reported the rope absent).
 *
 * The interface table is the machine's own network state rather than one app's opinion
 * of it: if a tailnet address is bound to a tunnel device, the route exists, whichever
 * daemon put it there and whichever CLI copies are installed. It also needs no exec,
 * no binary on disk, and no PATH.
 */
export function pickTailscaleIpFromInterfaces(ifaces: NetIfaces): string | null {
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!TAILSCALE_IFACE_RE.test(name)) continue;
    for (const a of addrs ?? []) {
      const isV4 = a.family === 'IPv4' || a.family === 4;
      if (isV4 && !a.internal && isTailscaleCgnat(a.address)) return a.address;
    }
  }
  return null;
}

/** Read the live interface table, fail-silent to null (never throws into detection). */
function readSelfInterfaces(): NetIfaces | null {
  try {
    return networkInterfaces() as unknown as NetIfaces;
  } catch {
    // @silent-fallback-ok: an unreadable interface table just drops us to the CLI
    // tier below — the SAME behaviour as before this function existed. Nothing hidden.
    return null;
  }
}

/**
 * Detect this machine's Tailscale IPv4, accepting ONLY a well-formed 100.64/10 CGNAT
 * address. Two tiers, in order:
 *
 *  1. The machine's own network interfaces (authoritative — see
 *     `pickTailscaleIpFromInterfaces`). No exec, no binary, no app.
 *  2. `tailscale ip -4` via the resolved bin (Decision 16). Retained as a fallback for
 *     platforms/configurations where the tunnel device is named unconventionally, so
 *     this change can only ADD detections, never remove one that worked before.
 *
 * Bounded 3s on the exec tier, fail-silent → null. Injectable exec + bin + ifaces so
 * unit tests exercise each tier hermetically (pass `ifaces: null` to test tier 2 alone).
 */
export async function detectTailscaleIp(opts?: {
  execFileFn?: ExecFileFn;
  bin?: string | null;
  ifaces?: NetIfaces | null;
}): Promise<string | null> {
  const ifaces = opts?.ifaces === undefined ? readSelfInterfaces() : opts.ifaces;
  if (ifaces) {
    const fromIface = pickTailscaleIpFromInterfaces(ifaces);
    if (fromIface) return fromIface;
  }
  const bin = opts?.bin === undefined ? resolveTailscaleBin() : opts.bin;
  if (!bin) return null;
  const exec = opts?.execFileFn ?? defaultExecFile;
  return new Promise<string | null>((resolve) => {
    let settled = false;
    const done = (v: string | null) => {
      if (!settled) {
        settled = true;
        resolve(v);
      }
    };
    try {
      exec(bin, ['ip', '-4'], (err, stdout) => {
        if (err) return done(null);
        const first = String(stdout).split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? '';
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(first) && isTailscaleCgnat(first)) return done(first);
        return done(null);
      });
    } catch { // @silent-fallback-ok: the CLI could not be started; no address is the same answer as "Tailscale is not here"
      done(null);
    }
  });
}

/** How often a machine that started without one of its own addresses looks for it again. */
export const MISSING_ADDRESS_LOOK_MS = 30_000;

let missingAddressTimer: ReturnType<typeof setInterval> | null = null;

/**
 * A server that starts before Tailscale or Wi-Fi is up announces an incomplete address set, and
 * peers then cannot hear it until its next start. Look at the interface table (no exec) until a
 * missing address is there, then announce once more. Each announcement replaces the pending look,
 * so a look never repeats an older tunnel address.
 */
export function announceAgainWhenAddressAppears(opts: {
  missing: { tailscale: boolean; lan: boolean };
  announce: () => unknown;
  readIfaces?: () => NetIfaces | null;
}): void {
  if (missingAddressTimer) clearInterval(missingAddressTimer);
  missingAddressTimer = null;
  const { missing, announce, readIfaces = readSelfInterfaces } = opts;
  if (!missing.tailscale && !missing.lan) return;
  const timer = setInterval(() => {
    const ifaces = readIfaces();
    if (!ifaces) return;
    if (!(missing.tailscale && pickTailscaleIpFromInterfaces(ifaces)) && !(missing.lan && pickPrimaryLanIp(ifaces))) return;
    clearInterval(timer);
    if (missingAddressTimer === timer) missingAddressTimer = null;
    void announce();
  }, MISSING_ADDRESS_LOOK_MS);
  timer.unref?.();
  missingAddressTimer = timer;
}

/** A minimal os.networkInterfaces()-shaped input (keeps the picker pure/testable). */
export type NetIfaces = Record<string, Array<{ address: string; family: string | number; internal: boolean }> | undefined>;

/**
 * Pick this machine's PRIMARY private IPv4 (Decision: first non-internal RFC-1918
 * IPv4 on an "en", "eth" or wireless interface, including Linux's enp7s0 and wlp2s0
 * style names). Returns null if none. Pure over the
 * supplied interfaces map.
 */
export function pickPrimaryLanIp(ifaces: NetIfaces): string | null {
  // Plain names first, so a machine that already had one keeps advertising the same address.
  for (const nameRule of [/^(en|eth)\d+$/i, /^(en|eth|wl)[a-z0-9]*$/i]) {
    for (const [name, addrs] of Object.entries(ifaces)) {
      if (!nameRule.test(name)) continue;
      for (const a of addrs ?? []) {
        const isV4 = a.family === 'IPv4' || a.family === 4;
        if (isV4 && !a.internal && isRfc1918(a.address)) return a.address;
      }
    }
  }
  return null;
}

/**
 * Compute this machine's advertised endpoint set. Pure assembly over the resolved
 * inputs (cloudflare from the tunnel, lan from os, tailscale from detection). The
 * resolved lastKnownUrl is the cloudflare rope. Ordered cloudflare→lan→tailscale
 * here is irrelevant (the resolver re-orders by priority); the set is what matters.
 */
export function computeSelfMeshEndpoints(inputs: {
  cloudflareUrl: string | null;
  lanIp: string | null;
  tailscaleIp: string | null;
  advertisedAddress?: string;
  port: number;
  tailscaleEnabled?: boolean;
}): MeshEndpoint[] {
  const out: MeshEndpoint[] = [];
  if (inputs.tailscaleEnabled !== false && inputs.tailscaleIp) {
    out.push({ kind: 'tailscale', url: `http://${inputs.tailscaleIp}:${inputs.port}` });
  }
  if (inputs.lanIp) {
    out.push({ kind: 'lan', url: `http://${inputs.lanIp}:${inputs.port}` });
  }
  if (inputs.cloudflareUrl) {
    out.push({ kind: 'cloudflare', url: inputs.cloudflareUrl });
  }
  const override = resolveStaticAdvertisedEndpoint(inputs.advertisedAddress, inputs.port);
  if (override && !(override.kind === 'tailscale' && inputs.tailscaleEnabled === false)) {
    // The explicit operator value wins for its transport class while the
    // other independently-discovered ropes remain available for failover.
    const sameKind = out.findIndex((row) => row.kind === override.kind);
    if (sameKind >= 0) out.splice(sameKind, 1, override);
    else out.unshift(override);
  }
  return out;
}

/** Resolve the spec's one-line manual escape hatch. A bare address inherits
 * the local server port; a full URL is accepted only when it satisfies the
 * same per-kind host rules used at ingest and dial time. */
export function resolveStaticAdvertisedEndpoint(value: string | undefined, port: number): MeshEndpoint | null {
  const raw = value?.trim();
  if (!raw) return null;
  let url = raw;
  if (!/^https?:\/\//i.test(raw)) {
    url = `http://${raw}${/:\d+$/.test(raw) ? '' : `:${port}`}`;
  }
  const host = hostOf(url);
  if (!host) return null;
  if (isTailscaleCgnat(host)) return { kind: 'tailscale', url: url.replace(/\/+$/, '') };
  if (isRfc1918(host)) return { kind: 'lan', url: url.replace(/\/+$/, '') };
  if (isPublicHttps(url)) return { kind: 'cloudflare', url: url.replace(/\/+$/, '') };
  return null;
}

/**
 * multi-transport-mesh-comms (Layer 0.5) — resolve the HTTP server bind host.
 *
 * Precedence: an EXPLICIT non-loopback `configHost` wins → else `meshBindHostOverride`
 * (meshTransport.bindHost) → else the mesh default (`0.0.0.0` when multi-machine +
 * mesh active, `127.0.0.1` otherwise).
 *
 * The load-bearing subtlety (the 1.3.630 bind-inert bug, caught in live-verify):
 * `loadConfig` ALWAYS defaults `host` to '127.0.0.1' when unset, so a naive
 * `configHost || meshBindDefault` can NEVER reach meshBindDefault. We therefore treat
 * a LOOPBACK configHost as NON-explicit (indistinguishable from the default), so the
 * mesh default applies; a genuinely explicit non-loopback host still wins, and
 * meshTransport.bindHost is the escape hatch to force loopback on a mesh agent.
 *
 * Extracted as a pure function precisely because the original inline version was
 * untestable — every mocked-config unit test passed while the real bind stayed
 * 127.0.0.1.
 */
export function resolveMeshBindHost(opts: {
  configHost?: string;
  meshBindActive: boolean;
  meshBindHostOverride?: string;
}): string {
  const { configHost, meshBindActive, meshBindHostOverride } = opts;
  const isLoopback = (h?: string): boolean => h === '127.0.0.1' || h === 'localhost' || h === '::1';
  const explicitHost = configHost && !isLoopback(configHost) ? configHost : undefined;
  const meshBindDefault = meshBindActive ? '0.0.0.0' : '127.0.0.1';
  return explicitHost || meshBindHostOverride || meshBindDefault;
}

/** Shallow value-equality of two endpoint sets (order-independent) — for idempotent writes. */
export function endpointsEqual(a: MeshEndpoint[] | undefined, b: MeshEndpoint[] | undefined): boolean {
  const norm = (x: MeshEndpoint[] | undefined) =>
    (x ?? []).map((e) => `${e.kind} ${e.url}`).sort().join('|');
  return norm(a) === norm(b);
}

/**
 * Advertise this machine's endpoint set into its own registry entry (idempotent).
 * Returns true iff it wrote a new value. No-op when the recorder doesn't support
 * endpoints (un-upgraded) or the set is unchanged.
 */
export function advertiseSelfMeshEndpoints(
  recorder: MeshUrlRecorder,
  selfMachineId: string,
  endpoints: MeshEndpoint[],
  log?: (msg: string) => void,
): boolean {
  if (!selfMachineId || !recorder.updateMachineEndpoints) return false;
  try {
    const current = recorder.getMachineEndpoints?.(selfMachineId);
    if (endpointsEqual(current, endpoints)) return false; // idempotent
    recorder.updateMachineEndpoints(selfMachineId, endpoints);
    log?.(`  Mesh: advertised ${endpoints.length} endpoint(s) [${endpoints.map((e) => e.kind).join(',')}]`);
    return true;
  } catch {
    // @silent-fallback-ok: best-effort advertisement — a registry write race/absence
    // means peers simply keep the prior endpoint set; the next heartbeat retries. Not
    // a degradation (mesh transport degrades gracefully to the remaining ropes).
    return false;
  }
}

/** What this machine can offer a peer that outlives a restart, known with or without a running tunnel. */
export async function computeOwnLastingEndpoints(cfg: {
  port?: number;
  tunnel?: MeshTunnelConfig;
  multiMachine?: { meshTransport?: { tailscaleEnabled?: boolean; advertisedAddress?: string }; observedEndpoints?: { advertisedAddress?: string } };
}): Promise<MeshEndpoint[]> {
  const tailscaleEnabled = cfg.multiMachine?.meshTransport?.tailscaleEnabled !== false;
  return lastingEndpoints(computeSelfMeshEndpoints({
    cloudflareUrl: resolveAdvertisedMeshUrl(cfg.tunnel),
    lanIp: pickPrimaryLanIp(networkInterfaces() as never),
    tailscaleIp: tailscaleEnabled ? await detectTailscaleIp() : null,
    advertisedAddress: cfg.multiMachine?.meshTransport?.advertisedAddress ?? cfg.multiMachine?.observedEndpoints?.advertisedAddress,
    port: cfg.port ?? 4042,
    tailscaleEnabled,
  }));
}
