#!/usr/bin/env python3
"""
Playbook HMAC Signing & Verification

Provides cryptographic integrity for Playbook context files:
- context-manifest.json (signed per-write)
- context-history.jsonl (HMAC-chained entries)
- context-governance.json (signed, human-only writes)

Key management:
- Keys stored in macOS Keychain under service 'playbook-hmac'
- Current key: 'playbook-hmac-v1' (rotated quarterly)
- Keys are NEVER stored in env vars, .env files, or repo files

Usage:
  python3 .claude/scripts/playbook-hmac.py init
  python3 .claude/scripts/playbook-hmac.py sign <file>
  python3 .claude/scripts/playbook-hmac.py verify <file> <hmac>
  python3 .claude/scripts/playbook-hmac.py chain-sign <json_str> <prev_hmac>
  python3 .claude/scripts/playbook-hmac.py chain-verify <json_str> <prev_hmac> <expected_hmac>
  python3 .claude/scripts/playbook-hmac.py rotate
  python3 .claude/scripts/playbook-hmac.py key-info
"""

import hashlib
import re
import tempfile
import hmac as hmac_mod
import json
import os
import subprocess
import sys
import time


KEYCHAIN_SERVICE = "playbook-hmac"
KEYCHAIN_ACCOUNT_PREFIX = "playbook-hmac-v"
KEY_VERSION_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "playbook-key-version.json")


def _run_security_cmd(args):
    cmd = ["/usr/bin/security"] + args
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=None if "-w" in args else 10)
        return proc.returncode, proc.stdout.strip(), proc.stderr.strip()
    except (OSError, subprocess.TimeoutExpired, UnicodeError):
        return 1, "", ""


def _versions():
    try:
        with open(KEY_VERSION_FILE, "r") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def _get_current_key_version():
    return _versions().get("current_version", 1)


def _save_versions(data):
    with tempfile.NamedTemporaryFile("w", dir=os.path.dirname(KEY_VERSION_FILE), delete=False) as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    os.replace(f.name, KEY_VERSION_FILE)


def _set_key_version(version, rotated_at=None, previous=None):
    data = _versions()
    data["current_version"] = version
    data["rotated_at"] = rotated_at or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    data.setdefault("version_history", []).append({
        "version": version, "created_at": data["rotated_at"],
    })
    if previous is not None:
        data["first_use_fallback"] = previous
    _save_versions(data)


def get_key(version=None):
    current = version is None
    if current:
        version = _get_current_key_version()
    account = f"{KEYCHAIN_ACCOUNT_PREFIX}{version}"
    rc, stdout, _ = _run_security_cmd([
        "find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", account, "-w",
    ])
    valid = rc == 0 and re.fullmatch(r"[0-9a-fA-F]{64}", stdout)
    if current:
        data = _versions()
        if data.get("current_version") == version and "first_use_fallback" in data:
            prior = data.pop("first_use_fallback")
            if not valid:
                data["current_version"] = prior
            _save_versions(data)
            if not valid:
                print("Could not read the new key. Instar restored the previous version.", file=sys.stderr)
                sys.exit(1)
        if data.get("current_version", 1) != version:
            print("The active playbook version changed. Try again.", file=sys.stderr)
            sys.exit(1)
    if not valid:
        print("Could not read the playbook key. Check keychain access and try again.", file=sys.stderr)
        sys.exit(1)
    return bytes.fromhex(stdout)


# `security -i` reads at most 4096 bytes per line. A longer line is not refused: it is split, the first part
# runs as its own command and stores a truncated item, and only the rest fails (measured on macOS, SEC-155).
KEYCHAIN_STDIN_MAX_LINE = 4096


def _keychain_add_line(service, account, secret, target):
    """The one `security -i` input line that adds the key, never trusting any app (-T "").

    SEC-171: the key goes on standard input, hex-encoded behind -X (the same bytes -w stored), never in the
    process arguments, which `ps` shows to every account on the Mac.
    """
    for name in (service, account, target):
        if not name or any(c in name for c in '"\\$`') or any(ord(c) < 32 or ord(c) == 127 for c in name):
            raise ValueError("keychain name cannot be passed safely")
    line = f'add-generic-password -s "{service}" -a "{account}" -X "{secret.encode("utf-8").hex()}" -T "" "{target}"\n'
    if len(line.encode("utf-8")) > KEYCHAIN_STDIN_MAX_LINE:
        raise ValueError("key too long for a safe stdin write")
    return line


def store_key(key_hex, version):
    account = f"{KEYCHAIN_ACCOUNT_PREFIX}{version}"
    rc, answer, _ = _run_security_cmd(["default-keychain"])
    match = re.fullmatch(r'"(/[^"]+)"', answer)
    if rc or not match or not os.path.isfile(match[1]):
        print("Error storing key. No default keychain is available.", file=sys.stderr)
        sys.exit(1)
    target = match[1]
    try:
        line = _keychain_add_line(KEYCHAIN_SERVICE, account, key_hex, target)
    except ValueError as e:
        print(f"Error storing key: {e}", file=sys.stderr)
        sys.exit(1)
    query = ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", account]
    status = _run_security_cmd(query)[0]
    if status != 44:
        if status == 0 and version == 1:
            print("An initial key exists. Restore the version record before using it. No key was replaced.", file=sys.stderr)
        else:
            print("Error storing key. The version already exists or could not be checked.", file=sys.stderr)
        sys.exit(1)
    try:
        proc = subprocess.run(["/usr/bin/security", "-i"], input=line, capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.TimeoutExpired, UnicodeError):
        print("Error storing key. The keychain did not respond.", file=sys.stderr)
        sys.exit(1)
    # The creator is explicitly untrusted. Confirm presence only to avoid prompting.
    if proc.returncode != 0 or _run_security_cmd(query + [target])[0] != 0:
        print("Error storing key. Could not confirm the new entry.", file=sys.stderr)
        sys.exit(1)


def generate_key():
    return os.urandom(32).hex()


def canonical_json(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def sign_content(content, key):
    if isinstance(content, str):
        content = content.encode("utf-8")
    return hmac_mod.new(key, content, hashlib.sha256).hexdigest()


def verify_content(content, key, expected):
    actual = sign_content(content, key)
    return hmac_mod.compare_digest(actual, expected)


def sign_file(file_path):
    key = get_key()
    with open(file_path, "rb") as f:
        content = f.read()
    return sign_content(content, key)


def verify_file(file_path, expected):
    key = get_key()
    with open(file_path, "rb") as f:
        content = f.read()
    return verify_content(content, key, expected)


def chain_sign(json_str, prev_hmac):
    key = get_key()
    chained = prev_hmac + json_str
    return sign_content(chained, key)


def chain_verify(json_str, prev_hmac, expected):
    key = get_key()
    chained = prev_hmac + json_str
    return verify_content(chained, key, expected)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    cmd = sys.argv[1]

    if cmd == "init":
        if os.path.exists(KEY_VERSION_FILE):
            print("The playbook has already been initialized.", file=sys.stderr)
            sys.exit(1)
        version = 1
        key_hex = generate_key()
        store_key(key_hex, version)
        _set_key_version(version)
        print(f"HMAC key v{version} generated and stored in macOS Keychain.")
        print(f"Service: {KEYCHAIN_SERVICE}, Account: {KEYCHAIN_ACCOUNT_PREFIX}{version}")

    elif cmd == "sign":
        if len(sys.argv) < 3:
            print("Usage: playbook-hmac.py sign <file>", file=sys.stderr)
            sys.exit(1)
        print(sign_file(sys.argv[2]))

    elif cmd == "verify":
        if len(sys.argv) < 4:
            print("Usage: playbook-hmac.py verify <file> <hmac>", file=sys.stderr)
            sys.exit(1)
        if verify_file(sys.argv[2], sys.argv[3]):
            print("VALID")
        else:
            print("INVALID", file=sys.stderr)
            sys.exit(1)

    elif cmd == "chain-sign":
        if len(sys.argv) < 4:
            print("Usage: playbook-hmac.py chain-sign <json_str> <prev_hmac>", file=sys.stderr)
            sys.exit(1)
        print(chain_sign(sys.argv[2], sys.argv[3]))

    elif cmd == "chain-verify":
        if len(sys.argv) < 5:
            print("Usage: playbook-hmac.py chain-verify <json_str> <prev_hmac> <expected>", file=sys.stderr)
            sys.exit(1)
        if chain_verify(sys.argv[2], sys.argv[3], sys.argv[4]):
            print("VALID")
        else:
            print("INVALID", file=sys.stderr)
            sys.exit(1)

    elif cmd == "rotate":
        old_v = _get_current_key_version()
        data = _versions()
        if "first_use_fallback" in data:
            print("Use the current playbook key before rotating it again.", file=sys.stderr)
            sys.exit(1)
        new_v = max([old_v] + [entry["version"] for entry in data.get("version_history", [])]) + 1
        # An earlier add could have succeeded before confirmation or publication failed.
        for _ in range(16):
            rc, _, _ = _run_security_cmd(["find-generic-password", "-s", KEYCHAIN_SERVICE,
                                          "-a", f"{KEYCHAIN_ACCOUNT_PREFIX}{new_v}"])
            if rc == 44:
                break
            if rc != 0:
                sys.exit("Could not check for a free playbook version.")
            new_v += 1
        else:
            sys.exit("Could not find a free playbook version. Check the version history.")
        key_hex = generate_key()
        store_key(key_hex, new_v)
        _set_key_version(new_v, previous=old_v)
        print(f"Rotated: v{old_v} -> v{new_v}")
        print("Old key retained. Re-sign all active manifest items with new key.")

    elif cmd == "key-info":
        version = _get_current_key_version()
        account = f"{KEYCHAIN_ACCOUNT_PREFIX}{version}"
        rc, _, _ = _run_security_cmd(["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", account])
        print(f"Version: v{version} | Status: {'FOUND' if rc == 0 else 'MISSING'}")
        if os.path.exists(KEY_VERSION_FILE):
            with open(KEY_VERSION_FILE, "r") as f:
                data = json.load(f)
                for h in data.get("version_history", [])[-3:]:
                    print(f"  v{h['version']} created {h['created_at']}")

    elif cmd == "canonical-json":
        data = json.load(sys.stdin)
        print(canonical_json(data))

    else:
        print(f"Unknown command: {cmd}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    # Serialize the first-use decision with rotation, across CLI processes.
    if sys.platform == "darwin":
        import fcntl
        with open(__file__, "rb") as script:
            fcntl.flock(script, fcntl.LOCK_EX)
            main()
    else:
        main()
