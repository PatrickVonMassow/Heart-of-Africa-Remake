# Blind half: triage of the open work order and the backlog

You are one of two models that judge this triage blind and in parallel. The other
model gets the identical prompt and the identical files. Do not look for its answer.
Work read-only: change no file except your own output file.

## Inputs (repository root = current directory, commit given in your output)

- `TASKS.md`: every line `- [ ] <N>. <title>` starts an OPEN point; its body runs to
  the next `- [` line. Ignore ticked `- [x]` points. Ignore point 1673 (this triage).
- `docs/backlog.md`: every `## <heading>` starts one backlog entry.
- Read `design.md` and `CLAUDE.md` only as far as needed to judge whether something
  still holds.

## Task

1. OBSOLETE: judge every open point and every backlog entry obsolete or still valid.
   Obsolete means, for example: already delivered elsewhere (check the code/tests or
   `docs/tasks-archive.md` when in doubt), superseded by a later point or decision,
   its subject no longer exists, or it contradicts design.md/CLAUDE.md as they are now.
   Name only the obsolete ones. When unsure, keep it (do not list it).
2. MERGE: among the survivors, name groups that should sensibly be ONE piece of work
   (same mechanism, same files, same defect class, or one only makes sense together
   with the other). A backlog entry may merge into a point.
3. ORDER: give a complete work order of all surviving open points (after merges, a
   merge group appears once under its lowest number). Game tasks tend to come before
   infrastructure tasks, but this is a SOFT rule: infrastructure may come earlier
   for a good reason, e.g. it clearly speeds up working the queue and pays for itself
   quickly, or it clearly reduces token consumption. Every infrastructure point you
   put ahead of a game point names that reason. Points waiting for user input
   (AWAITING-CONFIRMATION) keep their place at the head.

## Output: one JSON file, nothing else in it

```json
{
  "model": "<your model name>",
  "commit": "<git rev-parse --short HEAD>",
  "counts": { "openPoints": 0, "backlogEntries": 0 },
  "entries": [
    { "id": "X1", "file": "TASKS.md#523", "defect": "OBSOLETE: <one-line reason>" },
    { "id": "X2", "file": "docs/backlog.md#<exact heading text>", "defect": "OBSOLETE: <reason>" },
    { "id": "X3", "file": "TASKS.md#200", "defect": "MERGE 200+531+backlog:<heading>: <one-line reason>" }
  ],
  "order": [
    { "point": 1660, "kind": "game|infra", "why": "<only required for infra ahead of game>" }
  ]
}
```

Use your own id letter (A for half A, B for half B) as given in the run instruction.
One entry per obsolete item; one entry per merge group, filed under its lowest point.
