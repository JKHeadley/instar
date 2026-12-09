/**
 * threadline-machine-local-pairing-policy, enforcement item 6 — the BOOT WRAPPER's restore hold.
 *
 * `instar-boot.cjs` / `instar-boot.sh` restore `shadow-install.previous` when the active install
 * is missing (an interrupted two-rename update). That restore is an activation like any other: on
 * a host restricted by its machine-local pairing policy, a predecessor that does not declare the
 * `machine-local-pairing-policy` capability must not be promoted.
 *
 * The wrappers are plain CJS / bash and run before any install, so they cannot import the
 * TypeScript policy module (at that moment the only build on disk may be the incapable
 * predecessor itself). They carry a tiny self-contained predicate instead, generated here from
 * the policy module's own constants so names cannot drift, and kept honest by a parity test
 * against `isHostRestricted` (tests/unit/boot-wrapper-policy-hold.test.ts).
 *
 * THE PREDICATE IS A FAIL-CLOSED SUPERSET of `isHostRestricted`:
 *   - "clear" only when the host shows the never-enrolled shape the policy module's own fast path
 *     accepts: both policy folders absent or real directories holding none of the five policy
 *     files (three host files, the audit, a numbered observation);
 *   - anything else (any policy file present, a symlink or non-directory on the way, an
 *     unreadable folder, any error) counts as restricted.
 * So whenever `isHostRestricted` says restricted, this says restricted. The one deliberate
 * divergence: a host that was enrolled and has since been cleanly unenrolled (or holds an
 * allowing policy-only file) is unrestricted to the policy module but restricted here. That only
 * costs liveness in a narrow case (that host's active install vanishes mid-update AND its
 * predecessor is incapable): the wrapper holds and a build is installed from the host shell,
 * exactly the recovery the spec names. Mirroring the full evaluation (observation history,
 * audit witness, generations) in CJS would be far more fragile than this over-restriction.
 */

import {
  AUDIT_FILE,
  HOST_FILES,
  MACHINE_LOCAL_STATE_DIR_PARTS,
  MACHINE_POLICY_DIR_PARTS,
  OBSERVATION_FILE_RE,
  POLICY_CAPABILITY,
} from '../threadline/MachineLocalPairingPolicy.js';

/** Present in both generated wrappers once they apply the hold. The migration and promotion checks look for it. */
export const BOOT_PAIRING_POLICY_HOLD_MARKER = 'pairing-policy restore hold (machine-local-pairing-policy)';

/** Default pause before the wrapper exits while holding, so launchd/systemd do not spin. Mirrors the supervisor's 60 s re-check. */
export const BOOT_POLICY_HOLD_SLEEP_SEC = 60;

/** Plain words for the stderr log and the durable incident line. No codes. */
export const BOOT_POLICY_HOLD_MESSAGE =
  "This machine's server is being held stopped. Its active install is missing, and the earlier build " +
  "that would normally be put back does not carry this machine's Threadline pairing policy, so starting " +
  'it would release that policy. Nothing on this machine starts until a build that carries the policy ' +
  'is installed from the machine itself.';

/**
 * Self-contained CJS source defining:
 *   pairingPolicyHostMayBeRestricted(stateDir) -> boolean   (fail-closed superset of isHostRestricted)
 *   pairingPolicyBuildMarker(packageJsonPath)  -> { capable, version }
 *   pairingPolicyRestoreDecision(stateDir, shadowDir) -> { action: 'none'|'promote'|'hold', buildPackageJson?, buildVersion? }
 *   pairingPolicyRecordHold(stateDir, decision, message) -> void  (deduped JSONL line in logs/)
 * It expects `fs` and `path` in scope (the wrapper requires both) and requires nothing itself.
 */
export function bootPairingPolicyCjsSource(): string {
  const consts =
    `var PAIRING_POLICY_CAPABILITY = ${JSON.stringify(POLICY_CAPABILITY)};\n` +
    `var PAIRING_POLICY_MACHINE_PARTS = ${JSON.stringify([...MACHINE_POLICY_DIR_PARTS])};\n` +
    `var PAIRING_POLICY_LOCAL_PARTS = ${JSON.stringify([...MACHINE_LOCAL_STATE_DIR_PARTS])};\n` +
    `var PAIRING_POLICY_HOST_FILES = ${JSON.stringify([...HOST_FILES])};\n` +
    `var PAIRING_POLICY_AUDIT_FILE = ${JSON.stringify(AUDIT_FILE)};\n` +
    `var PAIRING_POLICY_OBSERVATION_RE = new RegExp(${JSON.stringify(OBSERVATION_FILE_RE.source)});\n`;
  const body = String.raw`
// Fail-closed superset of isHostRestricted (see src/core/bootPairingPolicyHold.ts).
function pairingPolicyHostMayBeRestricted(stateDir) {
  try {
    var root;
    try {
      root = fs.realpathSync.native(stateDir);
    } catch (e) { // @silent-fallback-ok (fail-closed): unresolvable state dir counts as restricted
      if (e && e.code === 'ENOENT') root = path.resolve(stateDir);
      else return true;
    }
    // true = the folder chain is absent, or real directories holding no policy file.
    function clear(parts, isPolicyName) {
      var chain = [root];
      for (var i = 0; i < parts.length; i++) chain.push(path.join(chain[chain.length - 1], parts[i]));
      for (var j = 0; j < chain.length; j++) {
        var st;
        try {
          st = fs.lstatSync(chain[j]);
        } catch (e) { // @silent-fallback-ok (fail-closed): an unreadable folder is not clear
          if (e && e.code === 'ENOENT') return true;
          return false;
        }
        if (st.isSymbolicLink() || !st.isDirectory()) return false;
      }
      var names;
      try {
        names = fs.readdirSync(chain[chain.length - 1]);
      } catch (e) { // @silent-fallback-ok (fail-closed): an unlistable folder is not clear
        return false;
      }
      for (var k = 0; k < names.length; k++) if (isPolicyName(names[k])) return false;
      return true;
    }
    var machineClear = clear(PAIRING_POLICY_MACHINE_PARTS, function (n) { return PAIRING_POLICY_HOST_FILES.indexOf(n) !== -1; });
    if (!machineClear) return true;
    var localClear = clear(PAIRING_POLICY_LOCAL_PARTS, function (n) { return n === PAIRING_POLICY_AUDIT_FILE || PAIRING_POLICY_OBSERVATION_RE.test(n); });
    return !localClear;
  } catch (e) {
    return true;
  }
}

// Whether a build's package.json declares the policy capability. Unreadable = lacking.
function pairingPolicyBuildMarker(packageJsonPath) {
  try {
    var pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    var caps = pkg && pkg.instar && pkg.instar.capabilities;
    return {
      capable: Array.isArray(caps) && caps.indexOf(PAIRING_POLICY_CAPABILITY) !== -1,
      version: pkg && typeof pkg.version === 'string' ? pkg.version : null,
    };
  } catch (e) {
    return { capable: false, version: null };
  }
}

// The interrupted-update restore, decided. 'none': nothing to restore. 'promote': restore as today.
// 'hold': restricted host and an incapable predecessor; do not promote, do not reinstall, do not start.
function pairingPolicyRestoreDecision(stateDir, shadowDir) {
  if (fs.existsSync(shadowDir) || !fs.existsSync(shadowDir + '.previous')) return { action: 'none' };
  var pkg = path.join(shadowDir + '.previous', 'node_modules', 'instar', 'package.json');
  var marker = pairingPolicyBuildMarker(pkg);
  if (marker.capable || !pairingPolicyHostMayBeRestricted(stateDir)) {
    return { action: 'promote', buildPackageJson: pkg, buildVersion: marker.version };
  }
  return { action: 'hold', buildPackageJson: pkg, buildVersion: marker.version };
}

// One durable line per distinct hold (same file and shape the supervisor writes, source: boot-wrapper).
function pairingPolicyRecordHold(stateDir, decision, message) {
  try {
    var logDir = path.join(stateDir, 'logs');
    var file = path.join(logDir, 'pairing-policy-hold.jsonl');
    try {
      var lines = fs.readFileSync(file, 'utf-8').trim().split('\n');
      var last = JSON.parse(lines[lines.length - 1]);
      if (last && last.source === 'boot-wrapper' && last.stage === 'restore'
        && last.buildPackageJson === decision.buildPackageJson && last.buildVersion === decision.buildVersion) return;
    } catch (e) { /* no prior line, or unparseable: record */ } // @silent-fallback-ok (fail-closed): a missing or unreadable last line records anew
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(file, JSON.stringify({
      severity: 'security', kind: 'machine-pairing-policy-hold', stage: 'restore', source: 'boot-wrapper',
      buildPackageJson: decision.buildPackageJson, buildVersion: decision.buildVersion,
      at: new Date().toISOString(), message: message,
    }) + '\n');
  } catch (e) { /* the stderr line above is the fallback record */ } // @silent-fallback-ok: the stderr line is the record
}
`;
  return `// ── ${BOOT_PAIRING_POLICY_HOLD_MARKER} — threadline-machine-local-pairing-policy item 6 ──\n` + consts + body;
}

/**
 * Bash equivalents for instar-boot.sh (manual use, Linux systemd). Defines:
 *   pairing_policy_host_may_be_restricted ROOT_STATE_DIR   (exit 0 = restricted)
 *   pairing_policy_build_marker PACKAGE_JSON                 (prints "capable VERSION" or "lacking VERSION")
 * The capability read uses node when one is found; without node the build counts as lacking
 * (fail-closed). Every directory on the way must be traversable, so an unreadable parent can
 * never be mistaken for an absent folder.
 */
export function bootPairingPolicyBashSource(): string {
  const hostTests = HOST_FILES.map(f => `    if [ -e "$PAIRING_POLICY_DIR/${f}" ] || [ -L "$PAIRING_POLICY_DIR/${f}" ]; then return 0; fi`).join('\n');
  const machineParts = MACHINE_POLICY_DIR_PARTS.join(' ');
  const localParts = MACHINE_LOCAL_STATE_DIR_PARTS.join(' ');
  // Built by concatenation: the bash below uses $VAR forms only (no brace expansions), and the
  // regex is passed through a variable, so nothing here is reinterpreted by the TS template.
  return [
    `# ── ${BOOT_PAIRING_POLICY_HOLD_MARKER} — threadline-machine-local-pairing-policy item 6 ──`,
    '# Fail-closed superset of isHostRestricted (see src/core/bootPairingPolicyHold.ts).',
    'pairing_policy_chain_clear() {',
    '  # $1 = root, then folder parts. Return 0 = absent or a clear real directory (sets PAIRING_POLICY_DIR',
    '  # when present), 1 = a symlink, non-directory or untraversable folder on the way.',
    '  local p="$1"',
    '  shift',
    '  PAIRING_POLICY_DIR=""',
    '  if [ -L "$p" ] || [ ! -d "$p" ] || [ ! -x "$p" ]; then return 1; fi',
    '  local c',
    '  for c in "$@"; do',
    '    p="$p/$c"',
    '    if [ -L "$p" ]; then return 1; fi',
    '    if [ ! -e "$p" ]; then return 0; fi',
    '    if [ ! -d "$p" ] || [ ! -x "$p" ]; then return 1; fi',
    '  done',
    '  if [ ! -r "$p" ]; then return 1; fi',
    '  PAIRING_POLICY_DIR="$p"',
    '  return 0',
    '}',
    'pairing_policy_host_may_be_restricted() {',
    '  local root f n',
    `  local re='${OBSERVATION_FILE_RE.source}'`,
    '  if [ -e "$1" ] || [ -L "$1" ]; then',
    '    root="$(cd "$1" 2>/dev/null && pwd -P)" || return 0',
    '    [ -n "$root" ] || return 0',
    '  else',
    '    # An absent state folder holds no policy (mirrors the ENOENT root case).',
    '    return 1',
    '  fi',
    `  pairing_policy_chain_clear "$root" ${machineParts} || return 0`,
    '  if [ -n "$PAIRING_POLICY_DIR" ]; then',
    hostTests,
    '  fi',
    `  pairing_policy_chain_clear "$root" ${localParts} || return 0`,
    '  if [ -n "$PAIRING_POLICY_DIR" ]; then',
    `    if [ -e "$PAIRING_POLICY_DIR/${AUDIT_FILE}" ] || [ -L "$PAIRING_POLICY_DIR/${AUDIT_FILE}" ]; then return 0; fi`,
    '    for f in "$PAIRING_POLICY_DIR"/threadline-pairing-observed.*.json; do',
    '      if [ ! -e "$f" ] && [ ! -L "$f" ]; then continue; fi',
    '      n="$(basename "$f")"',
    '      if [[ "$n" =~ $re ]]; then return 0; fi',
    '    done',
    '  fi',
    '  return 1',
    '}',
    'pairing_policy_build_marker() {',
    '  local node_bin cand',
    '  node_bin="$(command -v node 2>/dev/null || true)"',
    '  if [ -z "$node_bin" ]; then',
    '    for cand in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do',
    '      if [ -x "$cand" ]; then node_bin="$cand"; break; fi',
    '    done',
    '  fi',
    '  if [ -z "$node_bin" ]; then echo "lacking"; return 0; fi',
    `  "$node_bin" -e 'var fs=require("fs");try{var p=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));var c=p&&p.instar&&p.instar.capabilities;var v=p&&typeof p.version==="string"?p.version.replace(/[^0-9A-Za-z.+-]/g,""):"";process.stdout.write((Array.isArray(c)&&c.indexOf(process.argv[2])!==-1?"capable":"lacking")+" "+v)}catch(e){process.stdout.write("lacking")}' "$1" ${JSON.stringify(POLICY_CAPABILITY)} 2>/dev/null || echo "lacking"`,
    '}',
    '',
  ].join('\n');
}
