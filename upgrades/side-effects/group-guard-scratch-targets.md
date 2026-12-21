# Side-Effects Review — Group: Checking named cleanup folders

**Version / slug:** group-guard-scratch-targets

**Change class:** correction — corrects: observed: a disk space report next to a cleanup made the guard mistake fourteen named folders for the whole drive — surface: command guard during setup and updates

## What this composition holds

- guard-scratch-targets.md covers the shared classifier, shipped hook and cases for all three installation paths.

## Decision points

The original fourteen-folder input and variants with a root target in each position were classified as text. The full product checks remain required before release.

## Self-action

unbounded-self-action: n/a. This classifier makes one decision on supplied text and schedules no work.

## Signal vs authority

The classifier checks literal absolute targets with the existing path rules. It narrows only the fallback for the root rule on that command. The parsed checks and the fallback on interpreter arguments, substitutions and document bodies remain in force. A parse failure retains the original text. No command is executed by the classifier.

## Multi-machine posture

Setup and update use the same embedded classifier as the shipped template. Each machine checks its own home and protected locations.

## Rollback cost

Revert the change and refresh installed hooks. The previous false refusals can return.

## Seen before

- **Searched:** The guard's earlier document and leading cleanup cases.
- **Found:** Neither covered a list between reports.
- **Differs:** Complete commands are located by the scanner and every operand must qualify.

## Second-pass review

**Reviewer:** No Security Stalls independently checked the classifier and all three guard versions. The original cleanup passed and all 56 protected substitutions were refused. Text sent through an interpreter such as Python that quotes the deletion still receives the conservative refusal.
