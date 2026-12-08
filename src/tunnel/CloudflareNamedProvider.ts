/**
 * CloudflareNamedProvider — Tier-1 persistent Cloudflare named tunnel.
 *
 * Extracted from the original `TunnelManager.startNamedTunnel()` and
 * `startConfigFileTunnel()` so the manager can drive multiple providers
 * through `TunnelProvider`. The named path supports two auth modes,
 * preserved verbatim from the original behavior:
 *
 *   - Token auth: `cloudflared` via `Tunnel.withToken(token)`. The URL
 *     is the configured hostname (passed via `hostname`); cloudflared
 *     surfaces 'connected' rather than 'url'.
 *   - Config-file auth: spawn `cloudflared tunnel --config <file> run`
 *     directly. URL is the configured hostname; we watch stderr for
 *     "Registered tunnel connection" / "Connection registered" to know
 *     the tunnel is up.
 *
 * `isAvailable()` returns false when neither token NOR configFile is
 * configured, so the manager skips this provider on quick-only installs.
 *
 * Like the quick provider, this module owns ONLY spawn + URL emission
 * + teardown. Retry, reconnect, fallback, and notification are owned by
 * the manager per the spec's single-owner mandate.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
// `bin` is deliberately NOT imported: instar is ESM and `cloudflared` is CommonJS, so an imported
// `bin` is a snapshot the package's `use()` never updates. Every use reads `this.binPath`.
import { DEFAULT_CLOUDFLARED_BIN, install, use, Tunnel } from 'cloudflared';
import { CloudflaredCache, type CloudflaredCacheDeps } from '../core/externalCaches.js';
import {
  createExitRelay,
  TunnelProvider,
  TunnelProviderHandle,
  ProviderName,
  ProviderTier,
} from './TunnelProvider.js';

export interface CloudflareNamedProviderOptions {
  /** Cloudflare tunnel token (token-auth mode). */
  token?: string;
  /** Config file path (config-file-auth mode). */
  configFile?: string;
  /** Public hostname for the tunnel (e.g. echo.dawn-tunnel.dev). */
  hostname?: string;
  /** Start timeout in milliseconds (default: 30_000 for token; 15_000 for config-file). */
  startTimeoutMs?: number;
  /**
   * Agent state directory. When set, the token is handed to cloudflared through a 0600 file
   * (`--token-file`) instead of `--token <value>` on the command line, where every process on the
   * machine could read it (`ps`).
   */
  stateDir?: string;
  /** Test seam: overrides for the managed-binary cache (network, probe, timings). */
  cloudflaredCacheDeps?: Partial<CloudflaredCacheDeps>;
}

/** Whether this cloudflared binary accepts `--token-file` (added in 2024; checked once per binary). */
const tokenFileSupport = new Map<string, boolean>();
export function cloudflaredSupportsTokenFile(binary: string): boolean {
  const known = tokenFileSupport.get(binary);
  if (known !== undefined) return known;
  let ok = false;
  try {
    ok = execFileSync(binary, ['tunnel', 'run', '--help'], { encoding: 'utf-8', timeout: 10_000, stdio: ['ignore', 'pipe', 'pipe'] }).includes('--token-file');
  } catch { ok = false; } // @silent-fallback-ok — an unreadable help falls back to the old --token path, which still works
  tokenFileSupport.set(binary, ok);
  return ok;
}

async function pathExists(p: string): Promise<boolean> {
  try { await fs.promises.access(p); return true; } catch { return false; }
}

/** Write the token where only this user can read it; returns the path, or null when that fails. */
export function writeTunnelTokenFile(stateDir: string, token: string): string | null {
  try {
    const dir = path.join(stateDir, 'secrets'); // git-ignored, like every agent secret
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'cloudflared-token');
    fs.writeFileSync(file, token, { mode: 0o600 });
    fs.chmodSync(file, 0o600); // an existing file keeps its old mode on write
    return file;
  } catch {
    return null; // @silent-fallback-ok — falls back to the old --token path rather than leave the tunnel down
  }
}

export class CloudflareNamedProvider implements TunnelProvider {
  readonly name: ProviderName = 'cloudflare-named';
  readonly tier: ProviderTier = 1;

  private readonly token?: string;
  private readonly configFile?: string;
  private readonly hostname?: string;
  private readonly startTimeoutMs?: number;
  private readonly stateDir?: string;
  /** The one cloudflared path: existence checks, install, token-file check and spawn (spec §3). */
  readonly binPath: string;
  private readonly cache: CloudflaredCache | null;

  constructor(opts: CloudflareNamedProviderOptions) {
    this.token = opts.token;
    this.configFile = opts.configFile;
    this.hostname = opts.hostname;
    this.startTimeoutMs = opts.startTimeoutMs;
    this.stateDir = opts.stateDir;
    if (this.stateDir) {
      this.cache = new CloudflaredCache(this.stateDir, {
        install,
        ...opts.cloudflaredCacheDeps,
      });
      this.binPath = this.cache.binPath;
    } else {
      // No state folder: the package default (or the operator's CLOUDFLARED_BIN), unmanaged.
      this.cache = null;
      this.binPath = process.env.CLOUDFLARED_BIN || DEFAULT_CLOUDFLARED_BIN;
    }
  }

  async isAvailable(): Promise<boolean> {
    if (!this.token && !this.configFile) return false;
    if (this.configFile && !fs.existsSync(this.configFile)) return false;
    return typeof this.binPath === 'string' && this.binPath.length > 0;
  }

  start(localPort: number): Promise<TunnelProviderHandle> {
    // Named tunnel doesn't actually use localPort — the hostname is
    // pre-configured in Cloudflare to map to the agent's local port.
    // Accepting the parameter keeps the TunnelProvider signature uniform.
    void localPort;
    if (this.configFile) {
      return this.startConfigFile();
    }
    if (this.token) {
      return this.startWithToken();
    }
    return Promise.reject(new Error('binary-missing: named tunnel requires either a token or a configFile'));
  }

  /**
   * Make the binary ready before anything is spawned. Managed: sweep,
   * install if missing (when allowed), probe + heal once per version. Unmanaged without a state
   * folder: today's install-if-missing into the package default. CLOUDFLARED_BIN: never installed.
   */
  private async ensureBinary(installIfMissing: boolean): Promise<void> {
    if (this.cache?.managed) {
      try {
        await this.cache.prepareForStart({ installIfMissing });
      } catch (err) {
        const msg = (err as Error)?.message ?? '';
        throw new Error(msg.startsWith('binary-missing') ? msg : `binary-missing: cloudflared binary unavailable: ${msg}`);
      }
      return;
    }
    if (await pathExists(this.binPath)) return;
    if (!installIfMissing || this.cache) {
      throw new Error(`binary-missing: cloudflared binary not installed: ${this.binPath}`);
    }
    try { await install(this.binPath); } catch (err) {
      throw new Error(`binary-missing: cloudflared install failed: ${(err as Error).message}`);
    }
  }

  private async startWithToken(): Promise<TunnelProviderHandle> {
    await this.ensureBinary(true);

    return new Promise<TunnelProviderHandle>((resolve, reject) => {
      let tunnel: Tunnel;
      try {
        // Keep the token off the command line (visible to every process via ps) when we can.
        const tokenFile = this.stateDir && cloudflaredSupportsTokenFile(this.binPath) ? writeTunnelTokenFile(this.stateDir, this.token!) : null;
        // The package's Tunnel spawns its own live `bin`; point it at our path first.
        use(this.binPath);
        tunnel = tokenFile ? new Tunnel(['tunnel', 'run', '--token-file', tokenFile]) : Tunnel.withToken(this.token!);
      } catch (err) {
        reject(new Error(`process-exit: failed to spawn cloudflared (token): ${(err as Error).message}`));
        return;
      }

      const hostname = this.hostname;
      const timeoutMs = this.startTimeoutMs ?? 30_000;
      const exitRelay = createExitRelay();
      let resolved = false;
      const timeout = setTimeout(() => {
        if (resolved) return;
        resolved = true;
        try { tunnel.stop(); } catch { /* may already be dead */ }
        reject(new Error('timeout: cloudflared named tunnel did not connect within the start budget'));
      }, timeoutMs);

      const finalize = (url: string): void => {
        resolved = true;
        clearTimeout(timeout);
        resolve({
          url,
          stop: () => this.stopHandle(tunnel),
          onExit: exitRelay.onExit,
        });
      };

      tunnel.once('url', (url: string) => {
        if (resolved) return;
        finalize(url);
      });

      tunnel.once('connected', () => {
        // For token-auth named tunnels, cloudflared often surfaces
        // 'connected' before/instead of 'url'; the public URL is the
        // pre-configured hostname.
        if (resolved) return;
        if (hostname) {
          finalize(`https://${hostname}`);
        }
      });

      tunnel.on('error', (err: Error) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeout);
        const msg = (err?.message ?? '').toLowerCase();
        if (msg.includes('429') || msg.includes('1015') || msg.includes('rate limit')) {
          reject(new Error(`rate-limited: cloudflared named tunnel rate-limited: ${err.message}`));
          return;
        }
        reject(err);
      });

      tunnel.on('exit', (code: number | null) => {
        if (resolved) {
          // The connector died after it was up: report it, the manager decides.
          exitRelay.fire({ code, signal: null });
          return;
        }
        resolved = true;
        clearTimeout(timeout);
        reject(new Error(`process-exit code ${code}: named tunnel exited before URL emit`));
      });
    });
  }

  private async startConfigFile(): Promise<TunnelProviderHandle> {
    const configFile = this.configFile!;
    const hostname = this.hostname;
    const timeoutMs = this.startTimeoutMs ?? 15_000;

    if (!(await pathExists(configFile))) {
      throw new Error(`binary-missing: tunnel config file not found: ${configFile}`);
    }
    // Config-file mode never installed a missing binary; that stays (spawn would fail, so
    // surface binary-missing for consistency).
    await this.ensureBinary(false);
    const binPath = this.binPath;

    return new Promise<TunnelProviderHandle>((resolve, reject) => {
      const child = spawn(binPath, ['tunnel', '--config', configFile, 'run'], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const exitRelay = createExitRelay();
      let resolved = false;
      let stderrBuffer = '';
      const timeout = setTimeout(() => {
        if (resolved) return;
        resolved = true;
        // Config-file tunnels sometimes never log a 'connection registered'
        // line but still come up. If hostname is configured, accept it as
        // the URL — same behavior as the legacy implementation.
        if (hostname) {
          resolve({
            url: `https://${hostname}`,
            stop: () => this.stopChild(child),
            onExit: exitRelay.onExit,
          });
        } else {
          try { child.kill('SIGTERM'); } catch { /* already dead */ }
          reject(new Error('timeout: named config-file tunnel timed out and no hostname configured'));
        }
      }, timeoutMs);

      child.stderr.on('data', (data: Buffer) => {
        const line = data.toString();
        stderrBuffer = (stderrBuffer + line).slice(-500);
        if (resolved) return;
        if (line.includes('Registered tunnel connection') || line.includes('Connection registered')) {
          if (hostname) {
            resolved = true;
            clearTimeout(timeout);
            resolve({
              url: `https://${hostname}`,
              stop: () => this.stopChild(child),
              onExit: exitRelay.onExit,
            });
          }
        }
      });

      child.on('error', (err: Error) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeout);
        reject(new Error(`process-exit: failed to start config-file tunnel: ${err.message}`));
      });

      child.on('exit', (code: number | null, signal: NodeJS.Signals | null) => {
        if (resolved) {
          // The connector died after it was up: report it, the manager decides.
          exitRelay.fire({ code, signal: signal ?? null, detail: stderrBuffer });
          return;
        }
        resolved = true;
        clearTimeout(timeout);
        reject(new Error(`process-exit code ${code}: config-file tunnel exited before connection: ${stderrBuffer}`));
      });
    });
  }

  private async stopHandle(tunnel: Tunnel): Promise<void> {
    const proc = tunnel.process;
    const pid = proc?.pid;
    try { tunnel.stop(); } catch { /* already dead */ }
    if (!pid) return;
    await this.killWithEscalation(pid);
  }

  private async stopChild(child: ReturnType<typeof spawn>): Promise<void> {
    const pid = child.pid;
    try { child.kill('SIGTERM'); } catch { /* already dead */ }
    if (!pid) return;
    await this.killWithEscalation(pid);
  }

  private async killWithEscalation(pid: number, timeoutMs = 5_000): Promise<void> {
    const exited = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), timeoutMs);
      try {
        process.kill(pid, 0);
      } catch {
        clearTimeout(timer);
        resolve(true);
        return;
      }
      const poll = setInterval(() => {
        try {
          process.kill(pid, 0);
        } catch {
          clearInterval(poll);
          clearTimeout(timer);
          resolve(true);
        }
      }, 200);
    });
    if (!exited) {
      try { process.kill(pid, 'SIGKILL'); } catch { /* already dead */ }
    }
  }
}
