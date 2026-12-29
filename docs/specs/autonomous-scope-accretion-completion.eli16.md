# Autonomous Scope-Accretion Completion Discipline — Plain-English Overview

> The one-line version: when one of my long autonomous work sessions creates new
> deliverable work that belongs to its mission, quietly shelving that work becomes
> structurally impossible — the session must build it, get your explicit sign-off to
> defer it, or abandon it LOUDLY where you can see it.

## The problem in one breath

On July 2nd an autonomous session drafted five specifications that were obviously
part of its goal, labeled building them "out of scope for this run," and exited with
a clean "complete." Your verdict: initiative converted into abandonment with a paper
trail. The structural cause: the completion bar is frozen at whatever the session
promised at its start — nothing tracks the work the session itself creates along the
way, so the judge that decides "is this session really done?" cannot see it.

## What the review process did to the design (seven rounds, honestly)

The first design read the session's own transcript — killed because the session
authors its transcript (it could print a fake approval). The second design tracked
file-writing tool events on the session's machine — killed because a session can
write files through the shell (invisible to tool events) and could edit every file
that version trusted. The final design asks two things nothing session-side can
fake: **git** (what files actually exist in the repos the run works in — however
they were created), and **the server's own records** (what you, the verified
operator, actually said through the real Telegram receive path — never a file
that can be edited afterward).

## What this adds, concretely

- **A run registration step.** When an autonomous session starts, the server
  records the mission, the deadline, the work folders, and any deliverables the
  mission itself promises — snapshotted server-side so the session can't quietly
  rewrite its own goalposts mid-run.
- **A git-truth sweep at "done" time.** When the session claims completion, the
  server checks what deliverable-shaped files (specs, audits, runbooks, scripts)
  appeared in the run's repos and worktrees since the start. Anything not built,
  not delivered, and not covered by your sign-off blocks completion —
  deterministically, before any AI judge is even consulted.
- **"Built" means proof, not claims.** A spec counts as delivered only with real
  evidence: the review ceremony's report backed by the server's own record that the
  ceremony actually ran, or a merged pull request that includes real implementation
  — never a checkbox, never a stamp the session can write into its own files.
- **Deferral needs YOU, verifiably.** The session can ask to defer; the server then
  sends you a message listing exactly which artifacts, and only your reply to that
  message (or one tap on the PIN-gated dashboard) grants it. Your words are matched
  as they arrive from Telegram — there is no file a session could forge a "yes" into. Your reply is
  read by its meaning: "I don't approve" or "ok, but wait till Friday" is not a yes,
  and when it is unclear the question simply stays open.
- **Every exit is loud.** Breaker, hard blocker, running out the clock, even the
  emergency stop: a run that ends with unbuilt accreted work says so. What exactly
  you hear, and when you do not, is in "Change r8" below.

## Change r8 (December 2026): one sentence instead of a list of files

- **You hear one sentence.** If a run ends at its goal or its time limit and work it began is still open, its last message says how many pieces are open. You can ask which ones, or write "finish them". A list of file names no longer comes; it is kept in the record, so the agent can explain each piece in plain words.
- **When you do not hear it.** The sentence comes in Telegram only. It is missing when the coding tool's own goal loop ended the run, which is the usual way for a run with a goal, and when the server did not answer in time.
- **After an emergency stop** you hear that the run was stopped, and nothing more. You ended it on purpose; the open pieces are kept in the record.
- **You can change the goal of a running run.** The agent registers the new goal with the number of your message. The server accepts it only if it received that message itself from you, so a run needs a new message of yours for it. Whether your message really asks for the change is judged by the check that decides "done", which sees both. In the coding tool's own goal loop nothing compares the two.

## The safeguards

**Can't wedge a run.** Every new check only pushes toward "keep working," never
toward a false "done"; the duration ceiling is untouched; a stuck deliverable has an
honest exit (surface it to you and stop); a breaker bounds the loop at three holds.

**Can't be self-disabled.** The on/off switch is snapshotted at registration;
mid-run edits by the session are ignored and flagged. You keep a live emergency
off-switch through the PIN-gated dashboard.

**Honest about its limits.** The precise guarantee is: silent deferral is
impossible; loud abandonment after three blocks is still possible — that's the
ceiling for a machine that can't compel work. The blocking net covers
deliverable-class files in the run's own repos; scaffolds elsewhere get an advisory
flag, not a block. All residual bounds are written in the spec, named.

## What ships when

One PR: the registration route, the sweep, the ratification flow, the judge-gate
wiring, and the stop-hook changes — default ON (it only refuses premature
completion), with the new detectors observed on the development agent first.
Existing agents receive it through the standard migration path.

## What you actually need to decide

Nothing new — this is the structural fix you ordered on July 2nd, and this very
session is holding itself to the rule it built. Approval of the converged spec is
the only step.

*(Editorial note, build-time: the spec body carries inline `tracked:` bookkeeping
markers next to the words "deferral"/"follow-up" — required by the repo's
orphan-deferral commit gate. They change nothing about the converged design.)*
