/**
 * Install the native app conversation reply relay `app-reply.sh`
 * (docs/specs/mobile-native-conversations.md §4.3) with the same SHA-provenance rules as the
 * Slack relay: the framework-neutral authority at `<stateDir>/scripts/app-reply.sh`, plus the
 * Claude compatibility mirror in `.claude/scripts/`. Installed on every agent (an inert script
 * outside an app-conversation session), from init, PostUpdateMigrator.migrateScripts (always
 * reconciled to the shipped bytes) and at server boot.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reconcileRelayFile, type SlackRelayInstallResult } from './SlackReplyRelayInstaller.js';

/** Every historical shipped app-reply.sh before the current one. Append-only. */
export const PRIOR_SHIPPED_APP_RELAY_SHA256: ReadonlySet<string> = new Set<string>([
  'a2070b6941b1eb59111fa44345c5dbaf25ed08bbeaae4f79a22543c9fa8241a0',
  // Before message-origin-all-platforms added the origin credential header.
  'a61c426218ecbc4d4d2080c8a5fccdf79360cb544ca678ab8f42b5c578d9d50c',
  // Before the tone-reaction flags (attribution live test, 2026-11-06).
  '4aaa5d366db94eb2282fa1e4bce4e717c0c84618aec8f4c653d56c8c5bb39a39',
  // Shipped 6 to 18 November 2026, before the organization policy refusal had its own answer.
  '989a677291ac3c066d5063e91f5f43dea6a5c105fdec39309e38c6d56fc5b815',
  // Version shipped through v1.3.2230, before the vault fallback for a stale or
  // missing session token and all credential headers on stdin (reply-vault-fallback).
  'c12c2d464a43248b0f1ec0a877b5c56cc67f9ea102d2afc8faec0e15d63307a2',
  // Pre-release copy hand-installed on one machine with the vault fallback,
  // before its fix for the advisory and header tests (reply-vault-fallback r5).
  '4cd8767666d9b084e4e56c9c8dc636c483712a2c43efda0750e1689464806244',
  // Before a private session on Linux could reach the server through its sandbox proxy.
  '94c8d20344c464ebce608dc60a8f742730ba1e43c0dce48131839ef0ef14f651',
  // Before a refused connection counted as not sent.
  '4123113244f20052bfbaaa78b01d03393511ed1abdff11b086c51e5edb630bf9',
]);

/** Every historical shipped app-media-path before the current one. Append-only. */
export const PRIOR_SHIPPED_APP_MEDIA_PATH_SHA256: ReadonlySet<string> = new Set<string>([]);

export type AppRelayInstallResult = SlackRelayInstallResult;

export function ensureAppReplyRelay(params: {
  projectDir: string;
  stateDir: string;
  template: string;
  claudeCompatibility?: boolean;
  /** The app-media-path helper (media spec §4.5), installed beside the relay. */
  mediaPathTemplate?: string | null;
}): AppRelayInstallResult {
  const result: AppRelayInstallResult = { installed: [], current: [], degraded: [], errors: [] };
  reconcileRelayFile(path.join(params.stateDir, 'scripts', 'app-reply.sh'), params.template, PRIOR_SHIPPED_APP_RELAY_SHA256, result);
  if (params.claudeCompatibility !== false) {
    reconcileRelayFile(path.join(params.projectDir, '.claude', 'scripts', 'app-reply.sh'), params.template, PRIOR_SHIPPED_APP_RELAY_SHA256, result);
  }
  const helper = params.mediaPathTemplate === undefined ? packagedScriptTemplate('app-media-path') : params.mediaPathTemplate;
  if (helper) {
    reconcileRelayFile(path.join(params.stateDir, 'scripts', 'app-media-path'), helper, PRIOR_SHIPPED_APP_MEDIA_PATH_SHA256, result);
    if (params.claudeCompatibility !== false) {
      reconcileRelayFile(path.join(params.projectDir, '.claude', 'scripts', 'app-media-path'), helper, PRIOR_SHIPPED_APP_MEDIA_PATH_SHA256, result);
    }
  }
  return result;
}

/** Whether the canonical relay is installed, executable and byte-identical to the template. */
export function appReplyRelayReadiness(stateDir: string, expectedTemplate: string): { ready: true } | { ready: false; reason: string } {
  const destination = path.join(stateDir, 'scripts', 'app-reply.sh');
  try {
    const stat = fs.lstatSync(destination);
    if (!stat.isFile() || stat.isSymbolicLink()) return { ready: false, reason: 'canonical relay is not a regular non-symlink file' };
    if ((stat.mode & 0o111) === 0) return { ready: false, reason: 'canonical relay is not executable' };
    const sha = (b: string) => createHash('sha256').update(b).digest('hex');
    if (sha(fs.readFileSync(destination, 'utf8')) !== sha(expectedTemplate)) return { ready: false, reason: 'canonical relay bytes do not match the packaged template' };
    return { ready: true };
  } catch (err) {
    return { ready: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/** The packaged template bytes (dist or source layout), or null when the asset is absent. */
export function packagedAppReplyRelayTemplate(): string | null {
  return packagedScriptTemplate('app-reply.sh');
}

function packagedScriptTemplate(name: string): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const candidate of [
    path.resolve(here, '..', 'templates', 'scripts', name),
    path.resolve(here, '..', '..', 'src', 'templates', 'scripts', name),
  ]) {
    try { return fs.readFileSync(candidate, 'utf8'); } catch { /* @silent-fallback-ok — try the other packaged/dev layout */ }
  }
  return null;
}
