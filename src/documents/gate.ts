/** The routes and the old-link guarantee read the same setting on every request. */
export function isDocumentsEnabled(config: unknown): boolean {
  const enabled = (config as { documents?: { enabled?: boolean } } | null)?.documents?.enabled;
  return enabled === undefined || enabled === true;
}
