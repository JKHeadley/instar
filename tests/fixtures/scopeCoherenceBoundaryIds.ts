/**
 * Shared non-ASCII boundary session ids for the scope-coherence id contract
 * (docs/specs/scope-coherence-per-session.md item 2): every implementation — the
 * Python session-start hooks, the JS hooks and the server route — measures UTF-8
 * bytes and hashes the same bytes.
 */
export const BOUNDARY_IDS = {
  /** 256 four-byte emoji = exactly 1,024 bytes: tracked. */
  emoji1024: '😀'.repeat(256),
  /** 1,025 bytes: not tracked by hooks, refused by routes. */
  over: '😀'.repeat(256) + 'x',
  /** Mixed scripts, well under the limit. */
  mixed: 'sess-ü-東京-' + 'a'.repeat(50),
  /**
   * A lone surrogate (invalid UTF-16). JS encodes it as 3 bytes (U+FFFD); Python must use
   * encode('utf-8', 'surrogatepass') (also 3 bytes) or its length check raises.
   */
  loneSurrogate: 'sess-\ud800-x',
};
