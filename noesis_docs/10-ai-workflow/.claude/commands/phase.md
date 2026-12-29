Start or resume Noesis phase: $ARGUMENTS

1. Read CLAUDE.md, docs/handoffs/INDEX.md and the latest handoff file.
2. Read prompts/phase-$ARGUMENTS.md and follow it exactly.
3. Confirm the previous phase's exit gate passed. If not, stop and report what is missing.
4. Use the subagents named in the prompt. Run workstreams in parallel only when they touch different files (separate git worktrees).
5. When the phase is done, or before the session ends early, run the handoff-writer subagent.
