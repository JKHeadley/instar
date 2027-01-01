import fs from 'node:fs';

/** Minimum available space for a first install or an update. */
export const MIN_FREE_BYTES = 1.5 * 1024 ** 3;

export function availableBytes(dir: string): number {
  const stat = fs.statfsSync(dir);
  return stat.bavail * stat.bsize;
}
