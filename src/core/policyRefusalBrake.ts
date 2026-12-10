/**
 * The brake on the auto-updater's policy-refusal path (threadline-machine-local-pairing-policy item 6).
 *
 * Governed by: Capacity Safety — No Unbounded Self-Action. The update cycle is self-triggered; a
 * release this machine's pairing policy refuses must not be downloaded, rebuilt and announced again
 * every cycle. The refused version is persisted by the caller, so the brake survives a restart.
 */

/**
 * Skip the install: this exact release was refused already and the host is still restricted.
 * The restriction is read only when the release matches, so an ordinary update never reads it.
 */
export function policyRefusalSkip(refusedVersion: string | null, targetVersion: string, hostRestricted: () => boolean): boolean {
  return refusedVersion === targetVersion && hostRestricted();
}

/** Announce a refusal only the first time this release is refused. */
export function policyRefusalAnnounceDue(refusedVersion: string | null, targetVersion: string): boolean {
  return refusedVersion !== targetVersion;
}
