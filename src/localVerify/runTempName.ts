/**
 * Lane temp folders carry the start of their run's attempt token in the name (`lv-tmp-<8 hex>-XXXXXX`),
 * so the orphan sweep can tell a stopped run's folders from a live run's without waiting hours: a run
 * stopped by a signal never reaches its own cleanup (Studio, 18 Dec 2026: four stopped runs left about
 * ten folders each, and 37 were removed by hand). Eight characters keep socket paths under the folder
 * short (104-byte limit); a clash with another live run's token can only keep a folder, never remove one.
 */
export const RUN_TEMP_TOKEN_CHARS = 8;
export const RUN_TEMP_NAME = /^lv-tmp-([0-9a-f]{8})-[A-Za-z0-9]{6}$/;

/** The mkdtemp prefix for this run's lane folders; the plain `lv-tmp-` when there is no valid token. */
export function runTempPrefix(attemptToken: string | undefined): string {
  return attemptToken && /^[0-9a-f]{16,64}$/.test(attemptToken) ? `lv-tmp-${attemptToken.slice(0, RUN_TEMP_TOKEN_CHARS)}-` : 'lv-tmp-';
}
