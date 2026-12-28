# Design work and design reviews use Opus 5.6 on the Claude door

## What Changed

The pinned design model of the Claude door is claude-opus-5-6 instead of claude-fable-5-2, for design sessions and for design reviews. The model escalation, which ships switched off, names the same model twice by default, so it changes nothing until a config names a stronger one.

## What to Tell Your User

Design work and design reviews on Claude now use Opus 5.6. If you chose another model yourself, your choice stays.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The freshness check of the model registry passes with the new entry. Cases: a declared and a recognized design session start on the new model; a review asks for it whatever the override for reviews says; a refused model falls back once and the refusal stays on record; Opus 5.5 and Fable 5.2 are still accepted when an owner names them; as shipped nothing is escalated, and a config that names a stronger model is followed.
