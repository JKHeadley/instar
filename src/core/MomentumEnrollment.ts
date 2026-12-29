// Only a one-machine pool can establish absence from this machine's log alone.
export function unenrolledPacing(machines: ReadonlyArray<{ machineId: string }> | undefined,
  self: string, hasUnfoldedNode: boolean): null | 'inspect-only' | 'unknown' {
  if (!machines?.some(m => m.machineId === self)) return 'unknown';
  if (machines.length === 1) return null;
  if (hasUnfoldedNode) return 'unknown';
  const ids = new Set(machines.map(m => m.machineId));
  return ids.size === machines.length && !ids.has('') ? 'inspect-only' : 'unknown';
}
