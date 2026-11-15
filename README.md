# Bunny's Math Quest

A calm pixel-art grid puzzle for kids. The player is a number carried by a bunny, reshaped by operator cells on the way to a target. Campaign, random levels in three difficulties, and a daily level.

- **Play in the browser:** https://bunnys-math-quest.tbjensen.dk/
- **Google Play:** https://play.google.com/store/apps/details?id=dk.tbjensen.bunny.mathquest (free)
- Danish, English and German.

Published by Bluestar Games.

## How it was built

This game was built autonomously on
[claude-fully-autonomous-template](https://github.com/torbenboeck/claude-fully-autonomous-template):
a worker agent implemented the spec in `spec/` task by task, an independent model reviewed every
change before it could be committed, and a human was only brought in when the loop escalated.
The repo keeps that trail on purpose:

- `docs/escalations.md`: what the loop sent to a human, including the resolved entries.
- `docs/decisions.md`: the calls the agent made itself, logged so they could be read afterwards.
- `docs/backlog.md`: what it deferred to keep moving.
- `docs/reviews/`: every reviewer verdict.
- `CLAUDE.md`: the operating contract the agent worked under.

The harness's numbered design decisions and its documented failure modes, several of which
happened in this repo, are in the harness repo under `docs/`.

## Developing

```bash
npm install
npm test          # unit suite
node build.mjs    # builds the single-file game into deploy/
```

See `verification.md` for the acceptance criteria and `tasks.md` for the task queue the loop
worked through.

## License

MIT, see [`LICENSE`](LICENSE). Game art was generated for this project.
