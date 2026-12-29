/**
 * Small copies of chat pictures, so that a conversation with photos opens fast. Made on this
 * machine with the program macOS ships for it, one at a time and at low priority; elsewhere, or
 * whenever anything goes wrong, there is no small copy and the caller sends the picture itself.
 * Only a cache: the oldest go first, and a purged picture takes its small copy along. Who may see
 * one is not decided here: the download route asks for it after every check of the picture itself.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** Longest side in pixels. */
export const PREVIEW_SIDE = 800;
const PREVIEW_TYPES = new Set(['image/jpeg', 'image/png', 'image/heic', 'image/heif']);
const MAX_FILES = 2000;
/** A larger picture would need too much memory to shrink. */
const MAX_PIXELS = 120_000_000;
const MAX_WAITING = 32;
const OP = 'src/core/AppMediaPreviews.ts';

export class AppMediaPreviews {
  private line: Promise<unknown> = Promise.resolve();
  private readonly making = new Map<string, Promise<Buffer | null>>();
  /** Pictures that have no small copy (small already, or unreadable), so that they are tried once. */
  private readonly without = new Set<string>();
  /** Pictures the program was too slow for, and when they may be tried again. */
  private readonly notBefore = new Map<string, number>();
  /** A reader has waited in vain: nobody waits again until a copy was made in time. */
  private slow = false;
  /** `tool`: how long the program may run. `patience`: how long a reader waits; then the picture itself is sent, and the small copy is there next time. */
  readonly times = { tool: 8_000, patience: 3_000, again: 60_000 };

  constructor(private readonly dir: string, private readonly tool = process.platform === 'darwin' ? '/usr/bin/sips' : null) {}

  private file(sha: string): string { return path.join(this.dir, `${sha}.jpg`); }

  /** The small JPEG of this picture, always fewer bytes than the picture, or null. `original` must exist for as long as it counts. `room`: whether a new copy may be written. */
  async of(sha: string, original: string, mediaType: string, room = true): Promise<Buffer | null> {
    if (!this.tool || !PREVIEW_TYPES.has(mediaType) || this.without.has(sha)) return null;
    try { return await fs.promises.readFile(this.file(sha)); } catch { /* @silent-fallback-ok — not made yet */ }
    const running = this.making.get(sha);
    if (running) return this.inTime(running);
    if (!room || this.making.size >= MAX_WAITING || (this.notBefore.get(sha) ?? 0) > Date.now()) return null;
    const asked = Date.now();
    const made = this.line.then(() => this.make(sha, original)).catch(() => null).then((small) => { // @silent-fallback-ok — no small copy: the picture itself is sent
      this.making.delete(sha);
      if (small && Date.now() - asked < this.times.patience) this.slow = false;
      return small;
    });
    this.making.set(sha, made);
    this.line = made;
    return this.inTime(made);
  }

  private async inTime(made: Promise<Buffer | null>): Promise<Buffer | null> {
    if (this.slow) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => { timer = setTimeout(() => { this.slow = true; resolve(null); }, this.times.patience); });
    return Promise.race([made, late]).finally(() => clearTimeout(timer));
  }

  /** The picture was removed for good. */
  forget(sha: string): void {
    SafeFsExecutor.safeRmSync(this.file(sha), { force: true, operation: `${OP}:forget` });
  }

  private async make(sha: string, original: string): Promise<Buffer | null> {
    const part = `${this.file(sha)}.part`;
    try {
      const said = await this.run(['-g', 'pixelWidth', '-g', 'pixelHeight', original]);
      const [w, h] = ['Width', 'Height'].map((k) => Number(new RegExp(`pixel${k}: (\\d+)`).exec(said)?.[1] ?? 0));
      if (Math.max(w, h) <= PREVIEW_SIDE || w * h > MAX_PIXELS) return this.none(sha);
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      await this.run(['-Z', String(PREVIEW_SIDE), '-s', 'format', 'jpeg', '-s', 'formatOptions', '70', original, '--out', part]);
      const small = await fs.promises.readFile(part);
      if (small.length === 0 || small.length >= fs.statSync(original).size) return this.none(sha);
      fs.chmodSync(part, 0o600);
      // Nothing waits between the look and the rename, so a picture purged meanwhile leaves no copy.
      if (!fs.existsSync(original)) return null;
      fs.renameSync(part, this.file(sha)); /* state-registry: app-media */
      this.prune();
      return small;
    } catch (err) {
      // @silent-fallback-ok — no small copy: the picture itself is sent, as without this cache
      if (!(err as { killed?: boolean }).killed) return this.none(sha);
      if (this.notBefore.size >= MAX_FILES) this.notBefore.clear();
      this.notBefore.set(sha, Date.now() + this.times.again);
      return null;
    } finally {
      SafeFsExecutor.safeRmSync(part, { force: true, operation: `${OP}:part` });
    }
  }

  private none(sha: string): null {
    if (this.without.size >= MAX_FILES) this.without.clear();
    this.without.add(sha);
    return null;
  }

  private prune(): void {
    const names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.jpg'));
    if (names.length <= MAX_FILES) return;
    const oldest = names.map((n) => ({ p: path.join(this.dir, n), at: fs.statSync(path.join(this.dir, n)).mtimeMs })).sort((a, b) => a.at - b.at);
    for (const { p } of oldest.slice(0, Math.ceil(MAX_FILES / 10))) SafeFsExecutor.safeRmSync(p, { force: true, operation: `${OP}:prune` });
  }

  private run(args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile('/usr/bin/nice', ['-n', '10', this.tool!, ...args], { timeout: this.times.tool, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 }, (err, out) => { if (err) reject(err); else resolve(out); });
    });
  }
}
