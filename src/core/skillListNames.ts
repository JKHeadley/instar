/**
 * Claude Code puts the list of all skills, each with its description, at the start of every session,
 * whether a skill is used or not. Here most are listed by name only. A skill opens by its name as before
 * and then brings its whole text. Those below keep their description.
 */
import fs from 'node:fs';
import path from 'node:path';
import { writeConfigJsonOwnerOnly } from '../config/LiveConfig.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

export const SKILLS_LISTED_WITH_TEXT: readonly string[] = [
  // A session should think of these by itself.
  'subscription-signin', 'build', 'instar-dev', 'systematic-debugging', 'normal-chrome-browser', 'autonomous',
  // Their description forbids or warns, and that must be read before the skill is opened. These come with Claude Code,
  // so their text is not on disk: read the description before a name goes into the list below.
  'ship-local', 'steward', 'code-review', 'claude-approvals', 'anthropic-skills:computer-use',
];

/** Installed by Instar. */
const INSTAR_SKILLS = [
  'agent-identity', 'agent-memory', 'agent-passport', 'agent-readiness', 'coherence-audit', 'commit-action', 'credential-leak-detector',
  'degradation-digest', 'evolve', 'feedback', 'gaps', 'git-sync', 'guardian-pulse', 'instar-identity', 'instar-project', 'instar-scheduler',
  'iterative-converging-audit', 'knowledge-base', 'learn', 'memory-hygiene', 'reflect', 'rollback-from-artifact', 'secret-setup',
  'session-continuity-check', 'setup-wizard', 'smart-web-fetch', 'spec-converge', 'state-integrity-check', 'test-as-self', 'triage-findings', 'verify-claim',
];

/** Come with Claude Code or the account. A skill of the owner's own under such a name is left alone. */
const CLAUDE_SKILLS = [
  'dataviz', 'update-config', 'keybindings-help', 'simplify', 'fewer-permission-prompts', 'loop', 'schedule', 'eval-builder',
  'claude-api', 'workflow-authoring', 'run', 'plugin-authoring', 'init', 'security-review',
  ...['android-widget-builder', 'built-in-browser', 'chrome-browser', 'deep-research', 'docs', 'docx', 'google-workspace', 'import-memory',
    'iphone-widget-builder', 'morning', 'pdf', 'pptx', 'skill-creator', 'xlsx'].map((n) => `anthropic-skills:${n}`),
];

/** A description that forbids something, or says who may start the skill, is never shortened away. */
const SETS_A_RULE = /\b(never|must|do not|not for|not user-invocable|only (when|if|for|on|after|the|a|an))\b/i;
function setsARule(skillDir: string): boolean {
  const file = path.join(skillDir, 'SKILL.md');
  return fs.existsSync(file) && SETS_A_RULE.test(fs.readFileSync(file, 'utf-8').split(/^---\s*$/m)[1] ?? '');
}

const MARK = 'skills-listed-by-name';
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Writes the names into the agent's Claude settings, ONCE. The mark in config.json tells "taken out by the
 * owner" from "never written", so no update and no repair brings back what the owner removed. An entry that
 * is there stays, whatever it says. A file that cannot be read stays as it is and gets no mark.
 * To be called after the skills are on disk: what a skill says about itself is read there.
 */
export function listSkillsByNameOnce(projectDir: string, stateDir: string): 'already' | 'written' | 'nothing-to-add' | 'unreadable' {
  const settingsPath = path.join(projectDir, '.claude', 'settings.json');
  const configPath = path.join(stateDir, 'config.json');
  let settings: unknown;
  let config: unknown;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
  } catch {
    // @silent-fallback-ok — told to the caller as 'unreadable'; the next update tries again
    return 'unreadable';
  }
  if (!isObject(config) || !isObject(settings)) return 'unreadable';
  const marks = Array.isArray(config._instar_migrations) ? config._instar_migrations : [];
  if (marks.some((m) => typeof m === 'string' && m.startsWith(MARK))) return 'already';
  const had = settings.skillOverrides;
  if (had !== undefined && !isObject(had)) return 'unreadable';

  const dir = (name: string) => path.join(projectDir, '.claude', 'skills', name);
  const own = (name: string) => fs.existsSync(dir(name));
  const add = [...INSTAR_SKILLS.filter((n) => !setsARule(dir(n))), ...CLAUDE_SKILLS.filter((n) => !own(n))].filter((n) => !had || !Object.hasOwn(had, n));
  if (add.length > 0) {
    settings.skillOverrides = { ...Object.fromEntries(add.map((n) => [n, 'name-only'])), ...had };
    // Through a link to the file behind it: replacing the link would cut the agent off from a shared file.
    const real = fs.realpathSync(settingsPath);
    SafeFsExecutor.atomicWriteFileSync(real, JSON.stringify(settings, null, 2), { operation: 'skillListNames', mode: fs.statSync(real).mode & 0o777 });
  }
  // The mark comes last: if it cannot be written, the next update finds every name there and adds nothing.
  config._instar_migrations = [...marks, `${MARK}-${new Date().toISOString()}`];
  writeConfigJsonOwnerOnly(configPath, JSON.stringify(config, null, 2));
  return add.length > 0 ? 'written' : 'nothing-to-add';
}
