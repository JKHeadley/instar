/**
 * Governed by: Verify the State, Not Its Symbol.
 *
 * Verifier fingerprint COMPONENTS (spec docs/specs/test-machine-version-self-heal.md,
 * "Shared: fingerprint components and the lead's signed advert").
 *
 * `verifierVersion` (verifierVersion.ts) is one hash over the verifier's import graph, the
 * Node version, the protected list and the policy hash. Two machines whose hashes differ
 * cannot tell WHICH input differs, so the 2026-11-28 incident (identical files under a
 * different Node) took an afternoon to diagnose. This module computes the same inputs as
 * separately reported components, once per boot, in ONE pass over the verifier file list,
 * so a lead can name the cause set (`instar-version`, `node`, `policy`, `protected-path`,
 * `verifier-files`) instead of "fingerprints differ".
 *
 * Rule: live server only. These values describe the process that computed them; a value
 * computed by any other process is diagnosis, never a skew input.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { computePolicyHash } from '../policy.js';
import { VERIFIER_ROOTS, installedVerifierDir, localImportGraph } from '../verifierVersion.js';

/** The six components the lead compares. Every value fits the advert field alphabet. */
export interface VerifierComponents {
  /** The RUNNING instar version (ProcessIntegrity.runningVersion), never the disk version. */
  instarVersion: string;
  /** `process.version` of the server, which is the Node the run child is spawned with. */
  nodeVersion: string;
  /** The `vh3:` content hash the admission test compares (verifierVersion.ts). */
  verifierVersion: string;
  /** The lane/inventory/harness policy hash (policy.ts). */
  policyHash: string;
  /** sha256 over the protected-path VALUE the server passes the child. */
  protectedHash: string;
  /** sha256 over the verifier import-graph file list and per-file hashes (files only; no Node, policy or protected list). */
  verifierManifestHash: string;
}

export const VERIFIER_COMPONENT_KEYS = Object.freeze([
  'instarVersion', 'nodeVersion', 'verifierVersion', 'policyHash', 'protectedHash', 'verifierManifestHash',
] as const satisfies readonly (keyof VerifierComponents)[]);

/** The cause set a component comparison yields (spec "Cause set"). */
export type SkewCause = 'instar-version' | 'node' | 'policy' | 'protected-path' | 'verifier-files' | 'components-unavailable';

export interface ComputeComponentsInput {
  /** The running instar version. */
  instarVersion: string;
  /** The protected-path list the server passes the child (its VALUE is hashed). */
  protectedList: readonly string[];
  /** The installed verifier directory (the one `runVerifyMain.js` lives in). Defaults to this module's install. */
  verifierDir?: string;
  /** Override for tests; defaults to process.version. */
  nodeVersion?: string;
  /** Override for tests; defaults to computePolicyHash(). */
  policyHash?: string;
}

function rootFile(dir: string, name: string): string | null {
  for (const ext of ['.js', '.ts']) {
    const f = path.join(dir, name + ext);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

const sha256Hex = (data: Buffer | string): string => crypto.createHash('sha256').update(data).digest('hex');

/**
 * Compute every component in one pass over the verifier's file list. Byte-for-byte the same
 * `verifierVersion` as `computeVerifierVersion` (the unit test asserts it), so the component
 * view never disagrees with the admission test it explains. Asynchronous reads: this runs at
 * boot on the server's event loop and the graph is a few dozen files.
 */
export async function computeVerifierComponents(input: ComputeComponentsInput): Promise<VerifierComponents> {
  const dir = input.verifierDir ?? installedVerifierDir();
  const nodeVersion = input.nodeVersion ?? process.version;
  const policyHash = input.policyHash ?? computePolicyHash();
  const roots = VERIFIER_ROOTS.map((n) => rootFile(dir, n)).filter((f): f is string => f !== null);
  const files = localImportGraph(roots);
  const root = path.resolve(dir, '..', '..');

  const version = crypto.createHash('sha256');
  version.update('local-verify-verifier-v3\0');
  const manifest = crypto.createHash('sha256');
  manifest.update('local-verify-verifier-manifest-v1\0');
  for (const f of files) {
    const rel = path.relative(root, f).split(path.sep).join('/');
    const bytes = await fs.promises.readFile(f);
    version.update(`file:${rel}\0`);
    version.update(bytes);
    version.update('\0');
    manifest.update(`${rel}\0${sha256Hex(bytes)}\n`);
  }
  version.update(`node:${nodeVersion}\0`);
  version.update(`protected:${JSON.stringify(input.protectedList)}\0`);
  version.update(`policy:${policyHash}`);

  return {
    instarVersion: input.instarVersion,
    nodeVersion,
    verifierVersion: `vh3:${version.digest('hex').slice(0, 32)}`,
    policyHash,
    protectedHash: sha256Hex(JSON.stringify(input.protectedList)),
    verifierManifestHash: manifest.digest('hex'),
  };
}

/**
 * Compare a peer's components with the lead's. The set names every repairable member and
 * every alarm-only member; the admission test itself stays the equality on
 * `verifierVersion`/`policyHash` (peer.ts). `verifier-files` is named only when the
 * manifest differs while Node, policy, protected list and instar version agree, so a
 * version skew is never double-counted as a files skew.
 */
export function compareVerifierComponents(lead: VerifierComponents | null | undefined, peer: VerifierComponents | null | undefined): SkewCause[] {
  if (!lead || !peer) return ['components-unavailable'];
  const causes: SkewCause[] = [];
  if (lead.instarVersion !== peer.instarVersion) causes.push('instar-version');
  if (lead.nodeVersion !== peer.nodeVersion) causes.push('node');
  if (lead.policyHash !== peer.policyHash) causes.push('policy');
  if (lead.protectedHash !== peer.protectedHash) causes.push('protected-path');
  if (causes.length === 0 && lead.verifierManifestHash !== peer.verifierManifestHash) causes.push('verifier-files');
  return causes;
}

/** Whether the admission test would admit this peer: the SAME equality peer.ts applies. */
export function componentsAdmit(lead: VerifierComponents, peer: VerifierComponents): boolean {
  return lead.verifierVersion === peer.verifierVersion && lead.policyHash === peer.policyHash;
}

/** Every component is a string in the advert alphabet; a foreign shape reads as absent. */
export function parseVerifierComponents(raw: unknown): VerifierComponents | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: Partial<VerifierComponents> = {};
  for (const k of VERIFIER_COMPONENT_KEYS) {
    const v = r[k];
    if (typeof v !== 'string' || !COMPONENT_VALUE_RE.test(v)) return null;
    out[k] = v;
  }
  return out as VerifierComponents;
}

/** One alphabet for every component and advert value field (spec: `[A-Za-z0-9:._-]{1,64}`). */
export const COMPONENT_VALUE_RE = /^[A-Za-z0-9:._-]{1,64}$/;
