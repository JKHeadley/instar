/**
 * outbound-credential-guard — the ONE hard wall left in the outbound path.
 *
 * Operator directive (2026-07-19, topic 33368), approving the advisory
 * migration: *"Every representation and judgment call becomes a nudge I can
 * override, with my reason recorded each time. Exactly one thing stays a hard
 * wall: an actual live credential or password appearing in a message."*
 *
 * WHY THIS IS DETERMINISTIC AND NOT AN LLM RULE
 * A judgment ("is this file path useful context or leaked internals?") is an
 * opinion, and an opinion the agent must be able to overrule — otherwise the
 * disagreement that the decision-quality meter grades can never exist. Credential
 * exposure is not an opinion: it is irreversible (the secret is burned the moment
 * it lands in a chat log), and "let me override it" is the wrong option to offer.
 * So it runs here — before the LLM authority, needing no model, no subprocess,
 * and no availability — beside the localhost-link guard, on the same reasoning.
 *
 * PRECISION OVER RECALL, DELIBERATELY. A false positive here costs the agent a
 * rephrase — the exemption clause's own test ("try again with the right
 * arguments") — but it costs it on the ONE channel the operator hears through,
 * with no override. So the bar is: a match must be a credential VALUE, not a
 * string that mentions one.
 *
 * ONLY PROVIDER-PREFIXED VALUE SHAPES QUALIFY. The admitted kinds all begin with
 * a vendor-assigned literal prefix (`sk-ant-`, `ghp_`, `AKIA`, `xoxb-`, `AIza`,
 * …) or are a structurally unambiguous block (`-----BEGIN … PRIVATE KEY-----`).
 * Three kinds from the shared list are DELIBERATELY EXCLUDED because they match
 * on a LABEL near a long word rather than on the value's own shape, and review
 * demonstrated each of them firing on ordinary technical prose:
 *
 *   - `labeled-secret` — `/(?:token|secret|password|…)["'=:\s]+([A-Za-z0-9._-]{12,})/i`
 *     matches "Disable **password authentication** in the sshd config",
 *     "I tightened the **password requirements**", "the **token** refresh_interval
 *     is 15 minutes". It is also not even a good credential detector in the
 *     direction that matters: a REAL leaked `password: hunter2` does NOT match,
 *     because the value is under the 12-char floor. It blocks English and passes
 *     the credential — the worst of both directions for an unoverridable wall.
 *   - `bearer-token` — `/Bearer\s+[A-Za-z0-9_\-.]{20,}/` matches
 *     "Use the header Authorization: Bearer YOUR_DASHBOARD_TOKEN_HERE", the exact
 *     placeholder shape this project's own docs use.
 *   - `jwt` — three dot-separated base64 runs also describe content hashes and
 *     chained digests, which instar messages legitimately carry.
 *
 * Excluding them is NOT "leaving them unguarded to nothing": they remain subject
 * to the LLM authority as an OVERRIDABLE nudge, and to `scrubForStore` at every
 * durable write. What is honestly true — and stated in the spec rather than
 * glossed — is that for credential shapes outside this list, protection is
 * WEAKER after the migration than before, because the incidental LLM catch
 * became overridable. That is the accepted trade, not a claim of strict
 * improvement.
 *
 * The pattern list is IMPORTED from `durableSecretScrub`, never re-declared: a
 * second copy of a security pattern list is a copy that drifts. `assertHardWallKindsExist`
 * + the pinning test fail the build if an upstream rename silently empties a kind.
 */

import { createHmac, randomBytes } from 'node:crypto';
import { DURABLE_SECRET_PATTERNS, type DurableSecretKind } from '../core/durableSecretScrub.js';

/**
 * The credential kinds that constitute a hard wall. Every entry is
 * provider-prefixed or structurally unambiguous — a match is a credential, not
 * a string that resembles one.
 */
export const HARD_WALL_CREDENTIAL_KINDS: ReadonlySet<DurableSecretKind> = new Set<DurableSecretKind>([
  'anthropic-key',
  'stripe-key',
  'openai-key',
  'github-token',
  'google-api-key',
  'slack-token',
  'aws-access-key',
  'telegram-bot-token',
  'pem-private-key',
  'url-embedded-credential',
]);

/**
 * Kinds the shared list defines that this wall REFUSES to enforce, each with the
 * reason. Exported so the pinning test can assert the exclusion is deliberate
 * rather than an omission — and so a future author adding one back has to delete
 * a line that explains why it is here.
 */
export const HARD_WALL_EXCLUDED_KINDS: Readonly<Record<string, string>> = {
  'labeled-secret': 'label-proximity match — fires on "disable password authentication"; misses a real short password',
  'bearer-token': 'label-proximity match — fires on the documented "Bearer YOUR_TOKEN_HERE" placeholder shape',
  jwt: 'three dot-separated base64 runs also describe content hashes and chained digests',
};

/**
 * Fail the build if a hard-wall kind no longer exists in the shared pattern
 * list. Without this, an upstream rename silently empties part of an
 * unoverridable safety floor and every test still passes — the wall would
 * quietly stop walling. Called by the pinning unit test.
 */
export function assertHardWallKindsExist(): string[] {
  const present = new Set(DURABLE_SECRET_PATTERNS.map((p) => p.kind as string));
  return [...HARD_WALL_CREDENTIAL_KINDS].filter((k) => !present.has(k));
}

export interface OutboundCredentialDetection {
  detected: boolean;
  /**
   * The credential CLASS that matched — never the matched value itself.
   * `oversize-unscannable` is the refusal marker for input past MAX_SCAN_BYTES:
   * not a credential sighting, but a refusal to certify the message as clean.
   */
  kind?: DurableSecretKind | 'oversize-unscannable';
}

/**
 * Detect a live credential in outbound text.
 *
 * NEVER returns the matched substring. The caller writes this into an error
 * body, a log line, and an audit row; a guard that echoes the secret it caught
 * has leaked it into three more places than the message would have.
 *
 * Fails CLOSED-toward-sending on an internal error (returns not-detected): this
 * function runs in front of every outbound message, and a throwing regex must
 * not become an outage. The LLM authority downstream still reviews the message.
 */
/**
 * Input ceiling. The scan is linear (the shared list's pinned linearity
 * contract), but linear over 12 MB is still ~140 ms of synchronous event-loop
 * time, and two outbound routes have no length cap of their own.
 *
 * Over the bound the guard REFUSES rather than passing. Note this is the
 * OPPOSITE fail-direction from a detector fault below, and deliberately so: a
 * throwing regex is an internal failure the LLM authority still backstops,
 * whereas "the message is too big to scan" would otherwise be a trivial bypass
 * of the one unoverridable wall — pad past the bound and walk through.
 */
export const MAX_SCAN_BYTES = 1_000_000;

/**
 * Invisible interleave characters stripped before the wall scans. The `u` flag
 * is load-bearing: without it `\p{Cf}` compiles but silently matches the literal
 * text "p{Cf}". Covers the Unicode format category (zero-width family, U+2060,
 * U+FEFF, directional marks, the soft hyphen U+00AD) plus the two invisible
 * classes that live OUTSIDE Cf in Mn: the combining grapheme joiner U+034F and
 * variation selectors U+FE00-U+FE0F.
 *
 * Only the wall strips. The durable scrubber must NOT: its redaction spans are
 * offsets into the original text, and stripping would corrupt them. The wall
 * returns only a boolean + kind, so it is free to normalise.
 */
const INVISIBLE_INTERLEAVE = /[\p{Cf}\u034F\uFE00-\uFE0F]/gu;

/** A credential span in ORIGINAL-text coordinates (SEC-164). Never carries the matched value. */
export interface WallCredentialSpan {
  kind: DurableSecretKind | 'own-credential';
  start: number;
  end: number;
}

/**
 * Exact-value matcher for the agent's own configured credentials (SEC-164 §2). It never holds a
 * value: only a short prefix, the length, and a keyed hash, confirmed by hashing exactly that length.
 */
export class OwnCredentialMatcher {
  private readonly key = randomBytes(32);
  private readonly entries: Array<{ prefix: string; length: number; hash: string }> = [];
  constructor(values: ReadonlyArray<string | undefined | null>) {
    for (const v of values) {
      if (typeof v !== 'string' || v.length < 12 || /^[-+]?\d+$/.test(v)) continue; // chat ids and other numbers are never matched
      // Keep only a short prefix (6 characters, or 4 for values under 24) to find candidates.
      this.entries.push({ prefix: v.slice(0, v.length >= 24 ? 6 : 4), length: v.length, hash: this.digest(v) });
    }
  }
  get size(): number { return this.entries.length; }
  private digest(v: string): string { return createHmac('sha256', this.key).update(v).digest('hex'); }
  find(text: string): WallCredentialSpan[] {
    const out: WallCredentialSpan[] = [];
    for (const e of this.entries) {
      let at = text.indexOf(e.prefix);
      while (at !== -1) {
        if (at + e.length <= text.length && this.digest(text.slice(at, at + e.length)) === e.hash) {
          out.push({ kind: 'own-credential', start: at, end: at + e.length });
        }
        at = text.indexOf(e.prefix, at + 1);
      }
    }
    return out;
  }
}

export interface WallSpanOptions {
  /** SEC-164: also match the agent's own configured credentials by exact value. Never used by the wall. */
  ownCredentials?: OwnCredentialMatcher | null;
}

/**
 * Strip invisible interleave characters, keeping a map from stripped index to original index.
 * Walks by CODE POINT, so astral invisibles (Unicode tag characters, two UTF-16 units each) are
 * stripped exactly as `text.replace(INVISIBLE_INTERLEAVE, '')` strips them. Returns null when the
 * text holds no invisible character, so clean text costs one regex test.
 */
function stripWithMap(text: string): { stripped: string; map: number[] } | null {
  INVISIBLE_INTERLEAVE.lastIndex = 0;
  const any = INVISIBLE_INTERLEAVE.test(text);
  INVISIBLE_INTERLEAVE.lastIndex = 0;
  if (!any) return null;
  const parts: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)!;
    const width = cp > 0xffff ? 2 : 1;
    const ch = text.slice(i, i + width);
    INVISIBLE_INTERLEAVE.lastIndex = 0;
    if (!INVISIBLE_INTERLEAVE.test(ch)) {
      parts.push(ch);
      for (let k = 0; k < width; k++) map.push(i + k);
    }
    i += width;
  }
  INVISIBLE_INTERLEAVE.lastIndex = 0;
  map.push(text.length);
  return { stripped: parts.join(''), map };
}

/**
 * SEC-164: every credential span of the wall's kinds (and, opt-in, the agent's own credentials) in
 * ORIGINAL-text coordinates, overlaps resolved longest-first. The one shared detection behind the
 * outbound wall, the log wrapper, the inbound mask, the copy scrub and the sweeper.
 * Throws only on an internal fault; callers decide their own fail direction.
 */
export function findWallCredentialSpans(text: string, options: WallSpanOptions = {}): WallCredentialSpan[] {
  if (!text) return [];
  const raw: WallCredentialSpan[] = [];
  const scan = (scanned: string, toOriginal: (i: number) => number) => {
    for (const pattern of DURABLE_SECRET_PATTERNS) {
      if (!HARD_WALL_CREDENTIAL_KINDS.has(pattern.kind)) continue;
      pattern.regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = pattern.regex.exec(scanned)) !== null) {
        if (m[0].length === 0) { pattern.regex.lastIndex++; continue; }
        raw.push({ kind: pattern.kind, start: toOriginal(m.index), end: toOriginal(m.index + m[0].length) });
      }
      pattern.regex.lastIndex = 0;
    }
  };
  scan(text, (i) => i);
  const strip = stripWithMap(text);
  if (strip && strip.stripped !== text) scan(strip.stripped, (i) => strip.map[i]!);
  if (options.ownCredentials) raw.push(...options.ownCredentials.find(text));
  raw.sort((a, b) => (a.start - b.start) || (b.end - a.end));
  const out: WallCredentialSpan[] = [];
  let cursor = -1;
  for (const s of raw) {
    if (s.start >= cursor) { out.push(s); cursor = s.end; }
    else if (s.end > cursor && out.length) { out[out.length - 1]!.end = s.end; cursor = s.end; }
  }
  return out;
}

/** The marker every inbound and log mask writes (SEC-164 §3.2). */
export const CREDENTIAL_REMOVED_MARKER = '[credential removed]';

/** Replace every credential span in `text` with the marker. Returns the text and the kinds found. */
export function maskCredentials(text: string, options: WallSpanOptions = {}): { text: string; kinds: string[] } {
  const spans = findWallCredentialSpans(text, options);
  if (spans.length === 0) return { text, kinds: [] };
  let out = '';
  let last = 0;
  for (const s of spans) { out += text.slice(last, s.start) + CREDENTIAL_REMOVED_MARKER; last = s.end; }
  out += text.slice(last);
  return { text: out, kinds: [...new Set(spans.map((s) => s.kind))] };
}

export function detectOutboundCredential(text: string, options?: { throwOnFailure: boolean; backupObject?: true }): OutboundCredentialDetection {
  if (!text) return { detected: false };
  // The size bound is checked on the RAW length, before normalising, so an
  // oversize input still fails closed exactly as before.
  if (text.length > (options?.backupObject ? 10_000_000 : MAX_SCAN_BYTES)) return { detected: true, kind: 'oversize-unscannable' };
  try {
    // Scan the RAW text and, when it differs, the stripped text. Raw-only would
    // miss a key interleaved with invisible characters; stripped-only would
    // miss a key an invisible character was SEPARATING from a preceding letter
    // (`ENV<ZWSP>ghp_…`: raw has a word boundary, stripped glues it shut).
    const stripped = text.replace(INVISIBLE_INTERLEAVE, '');
    const variants = stripped === text ? [text] : [text, stripped];
    for (const scanned of variants) {
      for (const pattern of DURABLE_SECRET_PATTERNS) {
        if (!HARD_WALL_CREDENTIAL_KINDS.has(pattern.kind)) continue;
        // The shared patterns carry the /g flag, so lastIndex is stateful across
        // calls on a shared RegExp object. Reset before every test.
        pattern.regex.lastIndex = 0;
        if (pattern.regex.test(scanned)) {
          pattern.regex.lastIndex = 0;
          return { detected: true, kind: pattern.kind };
        }
      }
    }
  } catch (error) {
    if (options?.throwOnFailure) throw error;
    // @silent-fallback-ok — a detector fault must never wedge the outbound
    // path; the LLM authority still reviews this message.
    return { detected: false };
  }
  return { detected: false };
}

/**
 * The refusal text handed back to the agent. Names the credential CLASS and the
 * remedy, never the value — and deliberately offers no override, because there
 * is none.
 */
export function credentialGuardMessage(kind: DurableSecretKind | 'oversize-unscannable'): string {
  if (kind === 'oversize-unscannable') {
    return (
      `Message blocked: it is too large to scan for credential exposure (over ${MAX_SCAN_BYTES} bytes), ` +
      `so it cannot be certified clean. Split it, or publish the bulk content as a private view and send the link.`
    );
  }
  return (
    `Message blocked: it contains what looks like a live credential (${kind}). ` +
    `This is the one outbound check with no override — a credential in a chat log is burned the moment it lands. ` +
    `Remove the value and refer to the secret by NAME instead; if the recipient needs it, route it through Secret Drop.`
  );
}
