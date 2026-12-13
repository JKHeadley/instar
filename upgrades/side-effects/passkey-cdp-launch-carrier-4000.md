# Side-Effects Review — carrier for #4000: the first CDP command after a Chrome spawn waits on the launch budget

**Version / slug:** `passkey-cdp-launch-carrier-4000`

**Change class:** correction — corrects: observed: tests/integration/passkey-browser-fixture.test.ts failed with cdp-timeout on the first real Chrome start of the file 4 times in about 10 days on the Studio verify line, including main checks adc2966c (10 Dec) and again on 12 Dec, while every later launch in the same file was fast — surface: ChromeCdpReloginBrowser.send timeout for Target.setAutoAttach

## What this carries
Pull request #4000 (branch fix/passkey-fixture-cold-chrome-launch, opened 26 Nov), brought to current main as one carrier. The change is the PR's own, byte for byte: in `ChromeCdpReloginBrowser.openPipe` the first command after spawn (`Target.setAutoAttach`) waits up to `launchTimeoutMs` instead of `operationTimeoutMs`; `send()` gains an optional per-call timeout that defaults to `operationTimeoutMs`, so every other call is unchanged; the passkey fixture test launches and closes one warm-up browser in `beforeAll`. The PR's own record, `upgrades/side-effects/passkey-fixture-cold-chrome-launch.md`, rides unchanged and holds the full review. The PR and its branch are not edited; the PR is closed in favour of the carrier only after the carrier lands, with a comment linking it.

The PR was 118 commits behind main. A dry merge onto main 565af746 is clean, and nothing of it was already on main.

## Why now
Ranked first of the open causes in this week's red main checks (Chief, 12:19 Sat 12 Dec): real-Chrome start in the passkey tests, 4 failures in about 10 days. It likely also explains the passkey cold proof that answered 'unknown' on a53ed93f, which now names its reason on a miss.

## Self-action
unbounded-self-action: not applicable. A timeout value for one call.

## Rollback cost
Revert the carrier commit.

## Seen before

Searched: cdp-timeout Target.setAutoAttach | passkey-browser-fixture | launchTimeoutMs (open PRs, this week's red main checks, the eight-reds read)
Found: #4000 itself (open since 26 Nov, never landed) and the CI shard history in its record (13 failures 19-24 Nov)
Differs: nothing new in the code. This record only carries #4000 onto current main and adds this week's Studio evidence.

## Push check (12 Dec 2026, 14:37 PT)

The PR's own record, upgrades/side-effects/passkey-fixture-cold-chrome-launch.md, had no Change class line, which the publisher requires. The carrier adds one under its title, taken from that record's own evidence (13 CI failures, 19-24 Nov). Nothing else in it changed, and the PR branch itself is untouched.

## Second-pass review

**Reviewer:** Identity and Security Levels (echo-identity-and-security-levels), an independent session that wrote none of this, 12 Dec 2026 12:20 PT: CONCUR on exact tree bfebbe9d.

> Against dry-merge tree 3495261f the carrier adds only its side-effects record. Only the pipe's initial Target.setAutoAttach uses launchTimeoutMs; later operations keep operationTimeoutMs and the next readiness phase still has its own bound. The warm-up's failure does not supply any test verdict. The 30-second cap does not cover the entire observed cold-start tail, so use real Chrome screen evidence and report any remaining cold-start failure. Static read and diff check only.

Follow-up taken from this read: the screen must run the real-Chrome passkey file, and any cold-start failure that remains is reported, not folded in.
