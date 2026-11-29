/**
 * What a spawned Slack session may set on its reply. The route lets `metadata` through for the
 * tone-gate reaction only: without it a session could not answer an advisory and would loop on the
 * 422 (live test, 2026-11-06). Anything else is refused, so a session cannot reach `allowDuplicate`,
 * `allowDebugText` or a format override.
 */
const TONE_FIELDS = ['toneAdvisoryAck', 'toneAdvisoryAckReason', 'toneAdvisoryComplied', 'toneAdvisoryDecisionRef'] as const;
/**
 * Access evidence (docs/specs/access-evidence-observe.md §4): the relay script's observe-only
 * `--action-ref` and `--request-kind` ride the metadata. They never change a verdict.
 */
const EVIDENCE_FIELDS = ['actionRef', 'requestKind'] as const;
const ALLOWED_FIELDS: readonly string[] = [...TONE_FIELDS, ...EVIDENCE_FIELDS];

/** False when `metadata` holds anything but the tone reaction. The route answers 400. */
export function slackSessionMetadataAllowed(metadata: unknown): boolean {
  if (metadata === undefined) return true;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return false;
  return Object.keys(metadata).every((key) => ALLOWED_FIELDS.includes(key));
}

export function slackSessionMetadata(body: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  if (Array.isArray(body.nativeReferences)) out.nativeReferences = body.nativeReferences;
  const metadata = body.metadata;
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    for (const field of ALLOWED_FIELDS) {
      const value = (metadata as Record<string, unknown>)[field];
      if (typeof value === 'string') out[field] = value;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
