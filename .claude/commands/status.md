---
description: Render current project state — progress on tasks.md and verification.md.
---

# /status — current project state

Show the user a concise snapshot of where the project is.

## Procedure

1. Read `tasks.md` and count:
   - Total tasks (lines matching `^- \[[ x~]\]`)
   - Completed (`- [x]`)
   - Pending (`- [ ]`)
   - Currently in-progress (`- [~]`)
   - Also check `## Done` section for completed tasks moved there.

2. Read `verification.md` and detect:
   - Is the last non-empty line exactly `DONE`? → project verification complete.
   - Otherwise: count rows by Status cell (✅ pass, ❌ fail, ⏸ skip, empty = unrun).

3. Render the report in this format:

```
# Cipher Quest — status

## tasks.md
- Total: <T>  •  Done: <D>  •  Pending: <P>  •  In-progress: <I>

## verification.md
- Acceptance criteria: <pass>/<total> passing
- Verification status: <DONE | IN PROGRESS>

## Next unchecked task
> <first `- [ ]` line from tasks.md, or "(none)">
```

## Constraints

- **Read-only.** Never modify any file.
- **Honest counts.** If a regex doesn't match, say "could not parse" rather than guessing.
- **No nag.** Don't append "you should now …" suggestions unless the user asks.
