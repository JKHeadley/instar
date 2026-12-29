// Only for observation. Never use a sampled screen to authorize an action.
export interface WatchPane {
  pid: string;
  home?: string;
  frame: string;
}
export type WatchRead = (names: string[], lines: number) => Promise<(name: string) => WatchPane | undefined>;

export const paneFormat = '#{session_name}||#{window_active}#{pane_active}#{pane_dead}||#{pane_current_command}||#{=64:pane_start_command}||#{pane_id}||#{pane_pid}||#{window_panes}||#{pane_width}||#{pane_height}||#{CLAUDE_CONFIG_DIR}';

export function paneFacts(stdout: string) {
  const result = new Map<string, { id: string; pid: string; home?: string; width: number; height: number }>();
  const seen = new Set<string>();
  for (const line of stdout.split('\n')) {
    const fields = line.split('||');
    const [name, flags, , , id, pid, count, width, height, home] = fields;
    if (!name || flags !== '110') continue;
    if (seen.has(name)) { result.delete(name); continue; }
    seen.add(name);
    if (fields.length !== 10 || count !== '1' || !/^%\d+$/.test(id) || !/^\d+$/.test(pid)
        || !(Number(width) > 0 && Number(height) > 0)) continue;
    result.set(name, { id, pid, width: Number(width), height: Number(height), home: home.trim() || undefined });
  }
  return result;
}

// Concurrent observers share a pending read even if it is slow. A late result
// cannot extend its own lifetime. An old timer cannot evict a newer request.
export class WatchSample<T> {
  private current?: { at: number; value: Promise<T> };
  async read(fetch: () => Promise<T>) {
    const now = performance.now();
    if (!this.current) {
      const sample = this.current = { at: now, value: fetch() };
      const expire = () => {
        if (this.current === sample) this.current = undefined;
      };
      void sample.value.then(() => {
        const left = 1000 - (performance.now() - now);
        if (left <= 0) expire();
        else setTimeout(expire, Math.ceil(left)).unref?.();
      }, expire);
    }
    const { value, at } = this.current;
    const result = await value;
    return { result, fresh: () => performance.now() - at < 1000 };
  }
}
