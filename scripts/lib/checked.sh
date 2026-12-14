# checked.sh: shell checks whose failure always stops the script.
#
# Source it (". scripts/lib/checked.sh") in bash. Every decision is a RETURN CODE, never printed text, and every
# error that is not a definite answer STOPS the calling script with "STOP: ..." on stderr and a non-zero exit.
#
# CALL THE FUNCTIONS DIRECTLY, never inside $(...), a pipeline or any other sub-shell: an exit there ends only
# the sub-shell, so a stop would be lost. Nothing in this file can force a caller's shell to stop from a child;
# direct calls are the contract, and kit-lint flags a chk_* call inside $(...).
#
# Why: a plain shell test ([ -e p ], [ -f p ], [ -s p ]) is false for a missing path AND for a path it could not
# read (permission, I/O error, dangling link, a file where a folder was expected). Scripts then record "absent"
# or "no run in flight" for something that may be there. Seven such checks held or broke kits on 14 Dec 2026.
#
#   chk_exists PATH          0 = present (a dangling link counts as present), 1 = definitely absent (ENOENT);
#                            any other result, including a failed or unexpected probe, stops.
#   chk_present PATH [LABEL] stops unless PATH is present.
#   chk_absent PATH [LABEL]  stops unless PATH is definitely absent.
#   chk_regular PATH [LABEL] stops unless PATH is a regular file that is not a link.
#   chk_hash PATH VAR        sets the caller's VAR to the sha256 of PATH (a regular non-link file): exactly 64
#                            lowercase hex, assigned and read back; anything else stops. VAR may not start with
#                            __chk_ (reserved) and must be assignable.
#   chk_hash_is PATH PIN [LABEL]  stops unless PATH's sha256 equals PIN (PIN must be 64 hex itself).
#   chk_same_hash A B        0 = same bytes, 1 = different; both go through chk_hash, so a failed hash stops and
#                            can never compare equal.
#   chk_step LABEL CMD...    runs CMD; if its exit status is not 0 the script stops with that same status. It checks
#                            only the command's final exit status: a shell FUNCTION passed as CMD runs with errexit
#                            suppressed (bash rule for a command in a || list), so the function must stop itself on
#                            its own inner failures.
#   chk_die MESSAGE [CODE]   prints "STOP: MESSAGE" on stderr and exits with CODE (1-255, default 1).
#
# Needs bash and a python3 found on PATH as a file (a shell function or alias named python3 is never used).

chk_die() {
  local __chk_code="${2:-1}"
  [[ "$__chk_code" =~ ^[0-9]+$ ]] && [ "$__chk_code" -ge 1 ] && [ "$__chk_code" -le 255 ] || __chk_code=1
  printf 'STOP: %s\n' "$1" >&2
  exit "$__chk_code"
}

__chk_python() {
  # The python3 FILE on PATH: `type -P` ignores functions, aliases and builtins.
  __chk_py=$(type -P python3) && [ -n "$__chk_py" ] && [ -x "$__chk_py" ] || chk_die "python3 not found on PATH"
}

chk_exists() {
  [ "$#" -eq 1 ] && [ -n "$1" ] || chk_die "chk_exists needs one non-empty path"
  local __chk_py __chk_out __chk_rc=0
  __chk_python
  # The probe must finish (exit 0) AND print exactly PRESENT or ENOENT; anything else stops.
  __chk_out=$("$__chk_py" -I -c 'import os,sys
try:
    os.lstat(sys.argv[1])
except FileNotFoundError:
    print("ENOENT")
except OSError as e:
    print("ERROR %s" % e.strerror)
else:
    print("PRESENT")' "$1" 2>/dev/null) || __chk_rc=$?
  if [ "$__chk_rc" -eq 0 ] && [ "$__chk_out" = PRESENT ]; then return 0; fi
  if [ "$__chk_rc" -eq 0 ] && [ "$__chk_out" = ENOENT ]; then return 1; fi
  chk_die "cannot tell whether $1 exists (${__chk_out:-probe failed, exit $__chk_rc})"
}

chk_present() {
  if chk_exists "$1"; then return 0; fi
  chk_die "${2:-path} $1 is absent"
}

chk_absent() {
  if chk_exists "$1"; then chk_die "${2:-path} $1 exists"; fi
  return 0
}

chk_regular() {
  [ "$#" -ge 1 ] && [ -n "$1" ] || chk_die "chk_regular needs a path"
  local __chk_py __chk_out __chk_rc=0
  __chk_python
  __chk_out=$("$__chk_py" -I -c 'import os,stat,sys
try:
    st = os.lstat(sys.argv[1])
except OSError as e:
    print("ERROR %s" % e.strerror)
else:
    print("REGULAR" if stat.S_ISREG(st.st_mode) else "OTHER")' "$1" 2>/dev/null) || __chk_rc=$?
  [ "$__chk_rc" -eq 0 ] && [ "$__chk_out" = REGULAR ] || chk_die "${2:-path} $1 is not a regular non-link file (${__chk_out:-probe failed, exit $__chk_rc})"
}

chk_hash() {
  [ "$#" -eq 2 ] && [ -n "$1" ] || chk_die "chk_hash needs a path and a variable name"
  [[ "$2" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] && [[ "$2" != __chk_* ]] || chk_die "chk_hash: '$2' is not a usable variable name"
  __chk_hash_into "$1" "$2"
}

__chk_hash_into() { # internal: the name check is done by the caller
  chk_regular "$1" "hash input"
  local __chk_py __chk_out __chk_rc=0
  __chk_python
  __chk_out=$("$__chk_py" -I -c 'import hashlib,os,sys
fd = os.open(sys.argv[1], os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
h = hashlib.sha256()
with os.fdopen(fd, "rb") as f:
    for chunk in iter(lambda: f.read(1 << 20), b""):
        h.update(chunk)
print(h.hexdigest())' "$1" 2>/dev/null) || __chk_rc=$?
  [ "$__chk_rc" -eq 0 ] && [[ "$__chk_out" =~ ^[0-9a-f]{64}$ ]] || chk_die "cannot hash $1"
  printf -v "$2" '%s' "$__chk_out" 2>/dev/null || chk_die "chk_hash: cannot assign $2"
  [ "${!2}" = "$__chk_out" ] || chk_die "chk_hash: $2 did not take the value"
}

chk_hash_is() {
  [[ "${2:-}" =~ ^[0-9a-f]{64}$ ]] || chk_die "chk_hash_is: the pin for $1 is not 64 hex"
  local __chk_got=''
  __chk_hash_into "$1" __chk_got
  [ "$__chk_got" = "$2" ] || chk_die "${3:-file} $1 does not match its pin"
}

chk_same_hash() {
  local __chk_a='' __chk_b=''
  __chk_hash_into "$1" __chk_a
  __chk_hash_into "$2" __chk_b
  [ "$__chk_a" = "$__chk_b" ]
}

chk_step() {
  [ "$#" -ge 2 ] || chk_die "chk_step needs a label and a command"
  local __chk_label="$1" __chk_rc=0
  shift
  "$@" || __chk_rc=$?
  [ "$__chk_rc" -eq 0 ] || chk_die "$__chk_label failed with exit $__chk_rc" "$__chk_rc"
}
