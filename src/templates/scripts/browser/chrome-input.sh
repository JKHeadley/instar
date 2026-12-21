#!/bin/bash
# chrome-input.sh — one REAL OS-level click, key press or short line of text for one profile's normal Chrome (macOS).
# Usage:
#   chrome-input.sh <profile> click <x> <y> <expected-origin> [--reviewed-page <fp> --review-reason <reason>]
#   chrome-input.sh <profile> key <name> <expected-origin>    [--reviewed-page <fp> --review-reason <reason>]
#   chrome-input.sh <profile> type <expected-origin>          [--reviewed-page <fp> --review-reason <reason>]   (ONE line of text on stdin)
#   chrome-input.sh <profile> check <expected-origin>         (read-only: could input be sent now? clears the latch)
# <x> <y> are whole screen points (the coordinates window.screenX/screenY use; negative on a display left of
# or above the main one). Key names: enter return tab shift+tab escape space backspace delete up down left
# right home end pageup pagedown cmd+a cmd+z.
#
# The JavaScript tools (chrome-js.sh, chrome-mainworld.sh) cannot give a page user activation. This tool
# posts real input events (CGEventPost at the HID tap): the same class of input as the Windows driver's
# SendInput and the Linux driver's XTEST, so a menu or a "Sign in with Google" popup that opens only on a
# person's click opens on it. It is for an action the operator asked for, never for making a withheld
# control enable, and never for answering a CAPTCHA or any other human check.
#
# Guards, in the order they run (each refusal sends nothing):
#   platform (exit 2) -> arguments (64) -> profile jail (64, the same jail chrome-js.sh applies) ->
#   unknown-outcome latch (2) -> Accessibility permission, read-only via AXIsProcessTrusted (2) ->
#   the operator idle for 30 s (2) -> the page on the expected origin, read with chrome-js.sh in the same
#   evaluation as the window geometry (3 wrong origin, 2 account-action review or page zoom) -> the typed
#   text (one line, 64/2) -> one input call at a time on this Mac (2) -> permission and idle read again ->
#   the bound window brought to the front and verified frontmost (2) -> just before posting, the on-screen
#   window list: the front window is this profile's Chrome and the one whose page was checked, the point
#   lies in its page area and nothing covers it (2).
# Text arrives only on stdin and is never printed, logged or measured aloud. One content-free activity line
# per call goes to .instar/logs/normal-chrome-browser.jsonl (time, profile, command, origin, exit code:
# never the coordinates, key, text or page content).
# Exit codes: 0 sent, 1 NO_PID / error / outcome unknown, 2 refused (nothing sent), 3 wrong origin, 64 bad input.
# "Sent" is not proof: reload and read the page (the skill's section 4).
# This guards against mistakes, like the other platforms' wrappers; it does not stop a caller who edits it.
# NC_INPUT_FAKE_OS (tests only): a JSON file standing in for the OS (permission, idle time, window list);
# events are recorded to a file instead of posted, and the activity line says "fake": true.
# macOS only. Installed by instar into .instar/scripts/browser/, overwritten on every update.
# See the /normal-chrome-browser skill for the method and its safety rules.
if [ "$(uname -s)" != "Darwin" ]; then
  echo "ERR macos-only: chrome-input.sh posts macOS input events; it does not run on $(uname -s). On Linux use xdrive.sh, on Windows ndrive.sh, in this same folder." >&2
  exit 2
fi
USAGE="usage: chrome-input.sh <profile> click <x> <y> <origin> | key <name> <origin> | type <origin> (text on stdin) | check <origin>"
[ -z "$1" ] || [ -z "$2" ] && { echo "$USAGE" >&2; exit 64; }
# Resolve the profile to a canonical user-data-dir STRICTLY INSIDE this agent's home (the jail chrome-js.sh
# applies, copied here so a refusal happens before anything else runs).
AGENT_HOME="$(cd "$(dirname "$0")/../../.." && pwd -P)"
case "$AGENT_HOME" in *[[:space:]]*) echo "ERR agent-home-has-spaces: $AGENT_HOME (the exact process match needs a path without spaces; these tools cannot be used from this agent home)" >&2; exit 64 ;; esac
case "$1" in
  /*) RAW="$1" ;;
  */*|.*) echo "ERR bad-profile-id: use a profile id from GET /playwright-profiles or an absolute directory inside this agent's home" >&2; exit 64 ;;
  *) printf '%s' "$1" | grep -Eq '^[a-z0-9-]{1,64}$' || { echo "ERR bad-profile-id: ids are lowercase letters, digits and dashes (the profile registry's rule)" >&2; exit 64; }
     RAW="$AGENT_HOME/.instar/state/playwright-profiles/$1" ;;
esac
case "$RAW" in *[[:space:]]*) echo "ERR bad-profile-path: no spaces or tabs in a profile path (the process match could pick another profile)" >&2; exit 64 ;; esac
P="$(/usr/bin/python3 -I -c 'import os, sys; print(os.path.realpath(sys.argv[1]))' "$RAW")" || { echo "ERR profile-resolve-failed: $RAW" >&2; exit 64; }
case "$P" in
  "$AGENT_HOME"/?*) ;;
  *) echo "ERR profile-outside-agent-home: $RAW (browser profiles must live under $AGENT_HOME)" >&2; exit 64 ;;
esac
case "$P/" in
  "$HOME/Library/Application Support/Google/Chrome/"*) echo "ERR profile-reserved-folder: $P is the operator's own Chrome" >&2; exit 64 ;;
  "$AGENT_HOME/.instar/state/playwright-profiles/"?*) ;;
  "$AGENT_HOME/.instar/"*|"$AGENT_HOME/.claude/"*) echo "ERR profile-reserved-folder: $P is an agent config folder, not a browser profile" >&2; exit 64 ;;
esac
case "$P" in *[[:space:]]*) echo "ERR bad-profile-path: $P resolves to a path with spaces or tabs" >&2; exit 64 ;; esac

S="$(cd "$(dirname "$0")" && pwd)"
CMD="$2"; shift 2
X=""; Y=""; KEY=""; ORIGIN=""
case "$CMD" in
  click) X="$1"; Y="$2"; ORIGIN="$3"; shift 3 2>/dev/null || shift $# ;;
  key) KEY="$1"; ORIGIN="$2"; shift 2 2>/dev/null || shift $# ;;
  type|check) ORIGIN="$1"; shift 1 2>/dev/null || shift $# ;;
  *) echo "ERR bad-argument: unknown command (click, key, type or check). $USAGE" >&2; exit 64 ;;
esac
# Whatever is left may only be the account-action review pair, passed through to chrome-js.sh unchanged.
REVIEW=()
if [ "$#" -gt 0 ]; then
  if [ "$CMD" = "type" ] && [ "${1:-}" != "--reviewed-page" ]; then
    echo "ERR bad-argument: type reads its text from stdin, never from an argument (the argument is not echoed)" >&2; exit 64
  fi
  [ "$CMD" != "check" ] && [ "$#" -eq 4 ] && [ "$1" = "--reviewed-page" ] && [ "$3" = "--review-reason" ] && [ -n "$2" ] && [ -n "$4" ] \
    || { echo "ERR bad-argument: only --reviewed-page <fingerprint> --review-reason <nonsecret-reason> may follow the origin. $USAGE" >&2; exit 64; }
  REVIEW=("$1" "$2" "$3" "$4")
fi
if [ "$CMD" = "click" ]; then
  printf '%s' "$X" | grep -Eq '^-?[0-9]{1,5}$' && printf '%s' "$Y" | grep -Eq '^-?[0-9]{1,5}$' \
    || { echo "ERR bad-argument: click takes whole-number screen coordinates <x> <y> then the expected origin" >&2; exit 64; }
fi
if [ "$CMD" = "key" ]; then
  case "$KEY" in
    enter|return|tab|shift+tab|escape|space|backspace|delete|up|down|left|right|home|end|pageup|pagedown|cmd+a|cmd+z) ;;
    *) echo "ERR bad-key: allowed keys are enter, return, tab, shift+tab, escape, space, backspace, delete, up, down, left, right, home, end, pageup, pagedown, cmd+a, cmd+z" >&2; exit 64 ;;
  esac
fi
# The expected origin is required for every command: input never lands on a page that was not checked.
printf '%s' "$ORIGIN" | grep -Eq '^https?://[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:[0-9]{1,5})?$' \
  || { echo "ERR bad-origin: pass the expected origin as https://host (lowercase, no path), e.g. https://accounts.google.com" >&2; exit 64; }

# Stdin: only `type` reads it, through fd 3, so no helper (ps, chrome-js.sh, osascript) can swallow the text.
if [ "$CMD" = "type" ]; then exec 3<&0 0</dev/null; else exec 3</dev/null 0</dev/null; fi

STATE="$AGENT_HOME/.instar/state/chrome-input"
mkdir -p "$STATE" 2>/dev/null; chmod 700 "$STATE" 2>/dev/null
PKEY="$(PROFILE="$P" /usr/bin/python3 -I -c 'import hashlib, os; print(hashlib.sha256(os.environ["PROFILE"].encode()).hexdigest()[:16])')"
LATCH="$STATE/latch-$PKEY"
LOG="$AGENT_HOME/.instar/logs/normal-chrome-browser.jsonl"

finish() { # finish <exit> [message for stdout]
  [ -n "$2" ] && printf '%s\n' "$2"
  { mkdir -p "$(dirname "$LOG")" && HOMEDIR="$AGENT_HOME" PROFILE="$P" C="$CMD" O="$ORIGIN" RC="$1" FAKE="${NC_INPUT_FAKE_OS:+1}" /usr/bin/python3 -I -c '
import json, os, time
e = os.environ
row = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "script": "chrome-input.sh",
       "profile": os.path.relpath(e["PROFILE"], e["HOMEDIR"]), "cmd": e["C"], "origin": e["O"], "exit": int(e["RC"])}
if e.get("FAKE"): row["fake"] = True
print(json.dumps(row))' >> "$LOG"; } 2>/dev/null || echo "warning: could not write the activity line to $LOG" >&2
  exit "$1"
}

# The OS side, in the system Python (ctypes; no new dependency). Stage "precheck" only reads (permission,
# idle time); stage "pagecheck" applies the page rule alone; stage "post" validates the text, takes the
# per-agent input lock, re-reads permission and idle, brings the window forward (osascript, NSRunningApplication),
# checks the on-screen window list against the geometry the page reported and only then posts. Exit codes: 0 sent / ready, 1 error before
# anything was sent, 2 refused, 64 bad text, 5 stopped after input began (outcome unknown).
IFS= read -r -d '' OSPY <<'PY'
import ctypes, fcntl, json, os, signal, sys, time
E = os.environ
STAGE, CMD, STATE = E["NCI_STAGE"], E["NCI_CMD"], E["NCI_STATE"]
FAKE = E.get("NC_INPUT_FAKE_OS") or ""
IDLE_MIN = 30.0
SHIFT, COMMAND = 0x20000, 0x100000
KEYS = {"enter": (36, 0), "return": (36, 0), "tab": (48, 0), "shift+tab": (48, SHIFT), "escape": (53, 0),
        "space": (49, 0), "backspace": (51, 0), "delete": (117, 0), "up": (126, 0), "down": (125, 0),
        "left": (123, 0), "right": (124, 0), "home": (115, 0), "end": (119, 0), "pageup": (116, 0),
        "pagedown": (121, 0), "cmd+a": (0, COMMAND), "cmd+z": (6, COMMAND)}
posting = False

def done(rc, msg=None):
    if msg: print(msg)
    sys.stdout.flush()
    os._exit(rc)

def on_alarm(signum, frame):
    if posting: done(5, "ERR unknown-outcome: the input call ran past its limit after input began; read the page before any more input")
    done(2, "ERR busy: the input call ran past its limit before anything was sent; nothing was sent")
signal.signal(signal.SIGALRM, on_alarm)
signal.alarm(45)

# ---- pure rules (no OS calls) ----
def page_rule(g):
    """The geometry the page reported (with the origin check, in one evaluation)."""
    try:
        sx, sy, ow, oh, iw, ih = (float(g[k]) for k in ("sx", "sy", "ow", "oh", "iw", "ih"))
        vs = float(g.get("vs", 1))
    except Exception:
        return "ERR page-unreadable: the page did not report its window geometry; nothing was sent"
    if ow <= 0 or oh <= 0 or iw <= 0 or ih <= 0 or ih > oh:
        return "ERR page-unreadable: the page reported an impossible window size (minimized or still loading?); nothing was sent"
    if abs(ow - iw) > 2 or abs(vs - 1) > 0.01:
        return "ERR page-zoom: the page is zoomed (or a side panel is open), so page coordinates do not map to the screen; set the zoom to 100% and close side panels, then read the page again; nothing was sent"
    return None

def inside(w, x, y):
    return w["x"] <= x < w["x"] + w["w"] and w["y"] <= y < w["y"] + w["h"]

CURSOR_LEVEL = 2147483630   # kCGCursorWindowLevel: the pointer image, never an obstruction
SCREEN_SAVER_LEVEL = 1000   # kCGScreenSaverWindowLevel; the lock shield sits higher still

def system_shell(w, front):
    """True for a window macOS keeps on screen that takes no input meant for the page: the pointer image,
    and the Dock's and Notification Center's transparent full-display windows (layers 20 and 21) that
    cover the whole bound window on every Mac. A smaller window at those levels (a banner, a panel) is
    not a shell and still counts as covering."""
    layer = int(w.get("layer", 0))
    if layer == CURSOR_LEVEL and w["w"] <= 128 and w["h"] <= 128:
        return True
    return layer in (20, 21) and w["x"] <= front["x"] and w["y"] <= front["y"] and \
        w["x"] + w["w"] >= front["x"] + front["w"] and w["y"] + w["h"] >= front["y"] + front["h"]

def window_rule(windows, pid, g, cmd, point):
    """windows: the on-screen window list, front to back: {pid, layer, alpha, x, y, w, h}."""
    vis = [w for w in windows if w.get("alpha", 1) > 0 and w.get("w", 0) > 0 and w.get("h", 0) > 0]
    front = next((w for w in vis if w.get("layer") == 0), None)
    if front is None or front.get("pid") != pid:
        return "ERR not-frontmost: this profile's Chrome window is not the front window; nothing was sent"
    if any(abs(float(front[a]) - float(g[b])) > 2 for a, b in (("x", "sx"), ("y", "sy"), ("w", "ow"), ("h", "oh"))):
        return "ERR window-mismatch: the front Chrome window is not the one whose page was checked (another window or popup of this profile moved in front, or the window moved); read the page again; nothing was sent"
    if cmd == "click":
        x, y = point
        top = front["y"] + (float(g["oh"]) - float(g["ih"]))
        if not (front["x"] <= x < front["x"] + front["w"] and top <= y < front["y"] + front["h"]):
            return "ERR point-outside-page: the point is not inside the page area of the bound window (the tab strip, toolbar and other windows are out of reach); nothing was sent"
        hit = next((w for w in vis if inside(w, x, y) and not system_shell(w, front)), None)
        if hit is not front:
            return "ERR point-covered: another window covers that point (a notification, a panel, another app); nothing was sent"
    else:
        for w in vis:
            if w is front: break
            layer = int(w.get("layer", 0))
            overlaps = not (w["x"] + w["w"] <= front["x"] or front["x"] + front["w"] <= w["x"] or
                            w["y"] + w["h"] <= front["y"] or front["y"] + front["h"] <= w["y"])
            if w.get("pid") == pid or not overlaps or system_shell(w, front):
                continue
            if layer >= SCREEN_SAVER_LEVEL:
                # A screen saver or the lock screen's shield: keystrokes would reach it (a lock screen's
                # password field), not the page.
                return "ERR screen-shielded: a screen saver or the lock screen covers the display; keystrokes would go to it; nothing was sent"
            if 0 < layer < 20:
                return "ERR window-covered: another app's panel sits over the bound window and could take the keystrokes; nothing was sent"
    return None

def idle_rule(idle, now, last_post):
    """Operator active = input in the last 30 s that this tool did not send itself."""
    if idle >= IDLE_MIN: return None
    if last_post is not None and abs((now - idle) - last_post) <= 2.0: return None
    return "ERR operator-active: this Mac saw keyboard or mouse input in the last 30 seconds; a person may be using it, so no input is sent now (try again when it has been idle)"

def text_rule(raw):
    if b"\0" in raw: return None, "ERR bad-text: the text contains a NUL byte; nothing was sent"
    try: s = raw.decode("utf-8")
    except UnicodeDecodeError: return None, "ERR bad-text: the text on stdin is not UTF-8; nothing was sent"
    if s.endswith("\r\n"): s = s[:-2]
    elif s.endswith("\n"): s = s[:-1]
    if s == "": return None, "ERR empty-text: nothing arrived on stdin (an empty line is never typed into a field); nothing was sent"
    if len(s) > 512 or any(ord(c) < 0x20 or ord(c) == 0x7f for c in s):
        return None, "ERR bad-text: type takes one line of at most 512 characters without control characters; nothing was sent"
    return s, None

if STAGE == "pagecheck":
    try: g = json.loads(E["NCI_GEOM"])
    except Exception: done(2, "ERR page-unreadable: the page did not report its window geometry")
    m = page_rule(g)
    done(2, m) if m else done(0)

# ---- the OS layer: real (ctypes) or the test stand-in ----
class FakeOS:
    def __init__(self, path):
        with open(path) as h: self.d = json.load(h)
        self.sent = 0
    def trusted(self): return bool(self.d.get("trusted", True))
    def idle(self):
        # lastInputAt (epoch seconds) pins the moment of the last input, so a test's timing does not depend on
        # how long the machine takes to start this script; idleSeconds is a fixed idle time.
        if "lastInputAt" in self.d: return max(0.0, time.time() - float(self.d["lastInputAt"]))
        return float(self.d.get("idleSeconds", 600))
    def windows(self):
        # windowsAfter: {"calls": n, "windows": [...]} switches the list after n reads (a focus change mid-call).
        self.reads = getattr(self, "reads", 0) + 1
        after = self.d.get("windowsAfter")
        if after and self.reads > int(after["calls"]): return after["windows"]
        return self.d.get("windows", [])
    def post(self, ev):
        limit = self.d.get("failAfterEvents")
        if limit is not None and self.sent >= int(limit): raise RuntimeError("simulated failure")
        with open(self.d["record"], "a") as h: h.write(json.dumps(ev) + "\n")
        self.sent += 1

class RealOS:
    def __init__(self):
        vp = ctypes.c_void_p
        self.CG = CG = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
        self.AS = AS = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices")
        self.CF = CF = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
        class CGPoint(ctypes.Structure): _fields_ = [("x", ctypes.c_double), ("y", ctypes.c_double)]
        class CGSize(ctypes.Structure): _fields_ = [("width", ctypes.c_double), ("height", ctypes.c_double)]
        class CGRect(ctypes.Structure): _fields_ = [("origin", CGPoint), ("size", CGSize)]
        self.CGPoint, self.CGRect = CGPoint, CGRect
        AS.AXIsProcessTrusted.restype = ctypes.c_bool; AS.AXIsProcessTrusted.argtypes = []
        CG.CGEventSourceSecondsSinceLastEventType.restype = ctypes.c_double
        CG.CGEventSourceSecondsSinceLastEventType.argtypes = [ctypes.c_int32, ctypes.c_uint32]
        CG.CGWindowListCopyWindowInfo.restype = vp; CG.CGWindowListCopyWindowInfo.argtypes = [ctypes.c_uint32, ctypes.c_uint32]
        CG.CGRectMakeWithDictionaryRepresentation.restype = ctypes.c_bool
        CG.CGRectMakeWithDictionaryRepresentation.argtypes = [vp, ctypes.POINTER(CGRect)]
        CG.CGEventCreateMouseEvent.restype = vp; CG.CGEventCreateMouseEvent.argtypes = [vp, ctypes.c_uint32, CGPoint, ctypes.c_uint32]
        CG.CGEventCreateKeyboardEvent.restype = vp; CG.CGEventCreateKeyboardEvent.argtypes = [vp, ctypes.c_uint16, ctypes.c_bool]
        CG.CGEventSetFlags.restype = None; CG.CGEventSetFlags.argtypes = [vp, ctypes.c_uint64]
        CG.CGEventSetIntegerValueField.restype = None; CG.CGEventSetIntegerValueField.argtypes = [vp, ctypes.c_uint32, ctypes.c_int64]
        CG.CGEventKeyboardSetUnicodeString.restype = None
        CG.CGEventKeyboardSetUnicodeString.argtypes = [vp, ctypes.c_ulong, ctypes.POINTER(ctypes.c_uint16)]
        CG.CGEventPost.restype = None; CG.CGEventPost.argtypes = [ctypes.c_uint32, vp]
        CF.CFArrayGetCount.restype = ctypes.c_long; CF.CFArrayGetCount.argtypes = [vp]
        CF.CFArrayGetValueAtIndex.restype = vp; CF.CFArrayGetValueAtIndex.argtypes = [vp, ctypes.c_long]
        CF.CFDictionaryGetValue.restype = vp; CF.CFDictionaryGetValue.argtypes = [vp, vp]
        CF.CFStringCreateWithCString.restype = vp; CF.CFStringCreateWithCString.argtypes = [vp, ctypes.c_char_p, ctypes.c_uint32]
        CF.CFNumberGetValue.restype = ctypes.c_bool; CF.CFNumberGetValue.argtypes = [vp, ctypes.c_int, vp]
        CF.CFRelease.restype = None; CF.CFRelease.argtypes = [vp]
        self.keys = {k: CF.CFStringCreateWithCString(None, k.encode(), 0x08000100)
                     for k in ("kCGWindowOwnerPID", "kCGWindowLayer", "kCGWindowAlpha", "kCGWindowBounds")}
    def trusted(self): return bool(self.AS.AXIsProcessTrusted())
    def idle(self):
        # kCGEventSourceStateHIDSystemState, kCGAnyInputEventType
        return float(self.CG.CGEventSourceSecondsSinceLastEventType(1, 0xFFFFFFFF))
    def _num(self, d, key, kind):
        v = self.CF.CFDictionaryGetValue(d, self.keys[key])
        if not v: return None
        buf = ctypes.c_double() if kind == 13 else ctypes.c_int64()
        return buf.value if self.CF.CFNumberGetValue(v, kind, ctypes.addressof(buf)) else None
    def windows(self):
        arr = self.CG.CGWindowListCopyWindowInfo(1 | 16, 0)  # on-screen only, desktop elements excluded; front to back
        if not arr: raise RuntimeError("no window list")
        out = []
        try:
            for i in range(self.CF.CFArrayGetCount(arr)):
                d = self.CF.CFArrayGetValueAtIndex(arr, i)
                r = self.CGRect()
                b = self.CF.CFDictionaryGetValue(d, self.keys["kCGWindowBounds"])
                if not b or not self.CG.CGRectMakeWithDictionaryRepresentation(b, ctypes.byref(r)): continue
                alpha = self._num(d, "kCGWindowAlpha", 13)
                out.append({"pid": self._num(d, "kCGWindowOwnerPID", 4), "layer": self._num(d, "kCGWindowLayer", 4) or 0,
                            "alpha": 1.0 if alpha is None else alpha,
                            "x": r.origin.x, "y": r.origin.y, "w": r.size.width, "h": r.size.height})
        finally:
            self.CF.CFRelease(arr)
        return out
    def post(self, ev):
        CG = self.CG
        if ev["ev"] in ("move", "down", "up"):
            kind = {"move": 5, "down": 1, "up": 2}[ev["ev"]]  # kCGEventMouseMoved, LeftMouseDown, LeftMouseUp
            e = CG.CGEventCreateMouseEvent(None, kind, self.CGPoint(ev["x"], ev["y"]), 0)
            if not e: raise RuntimeError("event create failed")
            if kind != 5: CG.CGEventSetIntegerValueField(e, 1, 1)  # kCGMouseEventClickState = 1
            CG.CGEventSetFlags(e, 0)
        else:
            e = CG.CGEventCreateKeyboardEvent(None, ev.get("code", 0), ev["ev"].endswith("down"))
            if not e: raise RuntimeError("event create failed")
            CG.CGEventSetFlags(e, ev.get("flags", 0))
            if "units" in ev:
                arr = (ctypes.c_uint16 * len(ev["units"]))(*ev["units"])
                CG.CGEventKeyboardSetUnicodeString(e, len(ev["units"]), arr)
        CG.CGEventPost(0, e)  # kCGHIDEventTap
        self.CF.CFRelease(e)

def responsible_app():
    """Best effort: the first .app in this process's parent chain (the app macOS asks Accessibility for)."""
    try:
        import subprocess
        rows = subprocess.run(["/bin/ps", "-axo", "pid=,ppid=,comm="], capture_output=True, text=True, timeout=5).stdout.splitlines()
        table = {}
        for line in rows:
            parts = line.strip().split(None, 2)
            if len(parts) == 3 and parts[0].isdigit() and parts[1].isdigit(): table[int(parts[0])] = (int(parts[1]), parts[2])
        pid, seen = os.getppid(), 0
        while pid in table and seen < 40:
            ppid, comm = table[pid]
            if ".app/" in comm: return comm.split(".app/")[0].rsplit("/", 1)[-1]
            pid, seen = ppid, seen + 1
    except Exception:
        pass
    return None

def last_post():
    try:
        with open(os.path.join(STATE, "last-post")) as h: return float(h.read().strip())
    except Exception: return None

try:
    osl = FakeOS(FAKE) if FAKE else RealOS()
except Exception:
    done(1, "ERR input-unavailable: could not load the macOS input frameworks from the system Python; nothing was sent")

def gate():
    if not osl.trusted():
        app = responsible_app()
        who = ("the app \"%s\"" % app) if app else "the app this agent runs under (its terminal, or the app that started tmux)"
        done(2, "ERR accessibility-not-granted: posting a real click or key needs the macOS Accessibility permission for %s. It is not granted, and this tool never changes it: the operator turns it on once on this Mac in System Settings > Privacy & Security > Accessibility. Nothing was sent." % who)
    msg = idle_rule(osl.idle(), time.time(), last_post())
    if msg: done(2, msg)

if STAGE == "precheck":
    gate()
    done(0)

# STAGE == "post"
text = None
if CMD == "type":
    raw = b""
    while True:
        chunk = os.read(3, 4096)
        if not chunk: break
        raw += chunk
        if len(raw) > 4096: done(64, "ERR bad-text: type takes one line of at most 512 characters; nothing was sent")
    text, err = text_rule(raw)
    raw = None
    if err: done(2 if "empty-text" in err else 64, err)

try:
    geom = json.loads(E["NCI_GEOM"])
except Exception:
    done(2, "ERR page-unreadable: the page did not report its window geometry; nothing was sent")
msg = page_rule(geom)
if msg: done(2, msg)

# One input call at a time on this Mac, across every agent: they share one keyboard and pointer.
LOCK_PATH = os.path.join(STATE, "input.lock") if FAKE else "/private/tmp/instar-chrome-input.lock"
import stat

def input_lock(name):
    flags = os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK
    try:
        fd = os.open(name, flags | os.O_CREAT | os.O_EXCL, 0o600)
        created = True
    except FileExistsError:
        fd = os.open(name, flags)
        created = False
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise OSError("invalid lock")
        if created:
            if info.st_uid != os.geteuid():
                raise OSError("unexpected lock owner")
            os.fchmod(fd, 0o666)
        return fd
    except BaseException:
        os.close(fd)
        raise

def check_lock(fd, name):
    info = os.fstat(fd)
    if info.st_nlink != 1 or not os.path.samestat(info, os.lstat(name)):
        raise OSError("lock changed")

try:
    lock = input_lock(LOCK_PATH)
except OSError:
    done(2, "ERR busy: input lock unavailable; nothing was sent")
deadline = time.time() + 30
while True:
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB); break
    except OSError:
        if time.time() > deadline: done(2, "ERR busy: another input call is running on this Mac; nothing was sent")
        time.sleep(0.2)

try:
    check_lock(lock, LOCK_PATH)
except OSError:
    done(2, "ERR busy: input lock changed; nothing was sent")
gate()
pid = int(E["NCI_PID"])
# Real focus of the bound window is allowed (faking presence is not): bring this profile's Chrome to the
# front, then confirm macOS made it the frontmost app. If not, nothing is sent.
ACTIVATE = r'''// chrome-input:activate
ObjC.import('AppKit');
var env = $.NSProcessInfo.processInfo.environment;
var pid = parseInt(ObjC.unwrap(env.objectForKey('NCI_PID')));
var app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
var out = 'none';
if (!app.isNil()) {
  app.activateWithOptions(2); // NSApplicationActivateIgnoringOtherApps
  delay(0.4);
  out = String($.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier);
}
out
'''
try:
    import subprocess
    front = subprocess.run(["osascript", "-l", "JavaScript"], input=ACTIVATE, capture_output=True, text=True, timeout=15,
                           env=dict(E, NCI_PID=str(pid))).stdout.strip()
except Exception:
    front = ""
if front != str(pid):
    done(2, "ERR focus-failed: macOS did not bring this profile's Chrome to the front; nothing was sent")
point = (int(E["NCI_X"]), int(E["NCI_Y"])) if CMD == "click" else None
try:
    wins = osl.windows()
except Exception:
    done(1, "ERR window-list-unavailable: could not read the on-screen window list; nothing was sent")
msg = window_rule(wins, pid, geom, CMD, point)
if msg: done(2, msg)

if CMD == "click":
    events = [{"ev": "move", "x": point[0], "y": point[1]}, {"ev": "down", "x": point[0], "y": point[1]}, {"ev": "up", "x": point[0], "y": point[1]}]
elif CMD == "key":
    code, flags = KEYS[E["NCI_KEY"]]
    events = [{"ev": "keydown", "code": code, "flags": flags}, {"ev": "keyup", "code": code, "flags": flags}]
else:
    events = []
    for ch in text:
        b = ch.encode("utf-16-le")
        units = [int.from_bytes(b[i:i + 2], "little") for i in range(0, len(b), 2)]
        events += [{"ev": "unicode-down", "code": 0, "flags": 0, "units": units}, {"ev": "unicode-up", "code": 0, "flags": 0, "units": units}]
    text = None

def still_front():
    """While typing: the bound window must still be the front window before each character."""
    vis = [w for w in osl.windows() if w.get("alpha", 1) > 0 and w.get("w", 0) > 0 and w.get("h", 0) > 0]
    front = next((w for w in vis if w.get("layer") == 0), None)
    return front is not None and front.get("pid") == pid and all(
        abs(float(front[a]) - float(geom[b])) <= 2 for a, b in (("x", "sx"), ("y", "sy"), ("w", "ow"), ("h", "oh")))

class FocusLost(Exception):
    pass

posting = True
try:
    for ev in events:
        if ev["ev"] == "unicode-down" and not still_front():
            raise FocusLost()
        if FAKE and "units" in ev:
            ev = {k: v for k, v in ev.items() if k != "units"}  # the test record never holds typed characters
            osl.post(ev)
        else:
            osl.post(ev)
        time.sleep(0.05 if ev["ev"] == "down" else 0.012)
except FocusLost:
    done(5, "ERR focus-lost: the bound window stopped being the front window while typing, so typing stopped; the page may have received part of the text. Run chrome-input.sh <profile> check <origin> and read the page before any more input")
except BaseException:
    done(5, "ERR unknown-outcome: input stopped partway; the page may have received part of it. Run chrome-input.sh <profile> check <origin> and read the page before any more input")
finally:
    try:
        with open(os.path.join(STATE, "last-post"), "w") as h: h.write("%.3f" % time.time())
    except Exception:
        pass
posting = False
done(0)
PY

run_os() { # run_os <stage>
  NCI_STAGE="$1" NCI_CMD="$CMD" NCI_STATE="$STATE" NCI_PID="${PID:-0}" NCI_X="$X" NCI_Y="$Y" NCI_KEY="$KEY" NCI_GEOM="${GEOM:-}" \
    /usr/bin/python3 -I -c "$OSPY"
}

# Unknown-outcome latch: after a call that stopped partway, input waits until `check` has read the page.
# Escape is let through (it can only cancel, and a dialog can hide the page).
if [ "$CMD" != "check" ] && [ -e "$LATCH" ] && ! { [ "$CMD" = "key" ] && [ "$KEY" = "escape" ]; }; then
  finish 2 "ERR unknown-outcome-unchecked: the last input call for this profile stopped partway; run chrome-input.sh <profile> check <origin> and read the page first. Nothing was sent."
fi

# Read-only gates first: permission and the operator idle. Nothing has moved yet. (check runs them after
# its page read, so it can clear the latch even while a person is at the Mac.)
if [ "$CMD" != "check" ]; then
  OUT="$(run_os precheck)"; RC=$?
  [ "$RC" -eq 0 ] || finish "$RC" "$OUT"
fi

# The browser main process for this profile (the line chrome-js.sh uses).
PID=$(ps -axo pid=,args= | K="--user-data-dir=$P" awk '/MacOS\/Google Chrome / && index($0" ", ENVIRON["K"]" ") && !/--type=/ { print $1; exit }')
[ -z "$PID" ] && finish 1 "NO_PID"

# The page: the origin check and the window geometry in ONE evaluation, through chrome-js.sh (its envelope,
# its account-action review signal and its activity line). Window 1 is the window the input will reach.
GEOM_JS='JSON.stringify({sx:screenX,sy:screenY,ow:outerWidth,oh:outerHeight,iw:innerWidth,ih:innerHeight,vs:(window.visualViewport?visualViewport.scale:1)})'
GEOM="$(NC_CALLER_SCRIPT=chrome-input.sh "$S/chrome-js.sh" "$P" "$GEOM_JS" "$ORIGIN" "${REVIEW[@]}" 3<&-)"; RC=$?
case "$RC:$GEOM" in
  0:'{"kind":"account-action-review"'*) printf '%s\n' "$GEOM"; finish 2 "ERR account-action-review: this page needs an account-action review before input (see the JSON above); read it with chrome-js.sh --read-page, then pass --reviewed-page <fingerprint> --review-reason <reason>. Nothing was sent." ;;
  0:'{"sx":'*) ;;
  3:*) finish 3 "$GEOM" ;;
  *) [ "$RC" -eq 0 ] && finish 2 "ERR page-unreadable: the page did not report its window geometry; nothing was sent"; finish 1 "$GEOM" ;;
esac

if [ "$CMD" = "check" ]; then
  # A clean read of the page on the expected origin is what clears the latch.
  rm -f "$LATCH"
  OUT="$(run_os precheck)" || finish 2 "not-ready: ${OUT#ERR }"
  OUT="$(run_os pagecheck)" || finish 2 "not-ready: ${OUT#ERR }"
  finish 0 "ready: permission granted, the operator idle, the page on $ORIGIN (focus was not moved)"
fi

OUT="$(run_os post 3<&3)"; RC=$?
case "$RC" in
  0) "$S/chrome-ledger.sh" touch "$P" 2>/dev/null
     finish 0 "sent: $CMD (sent is not proof: reload and read the page)" ;;
  1|2|64) finish "$RC" "$OUT" ;;
  *) : > "$LATCH"
     [ -n "$OUT" ] || OUT="ERR unknown-outcome: the input call ended without a clean result; run chrome-input.sh <profile> check <origin> and read the page before any more input"
     finish 1 "$OUT" ;;
esac
