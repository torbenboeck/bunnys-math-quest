// Fake reviewer for tests/codex-review.test.mjs, used as REVIEW_CMD.
// Env:
//   FAKE_REVIEW   the final message to emit (the reviewer's reply)
//   FAKE_EXIT     process exit code (default 0)
//   FAKE_MODE     "stdout" (default): print FAKE_REVIEW on stdout, like `claude -p`;
//                 "file": write it to $REVIEW_LAST_MESSAGE_FILE and print FAKE_NOISE on stdout,
//                 like `codex exec -o` (transcript on stdout, final message in the file)
//   FAKE_NOISE    transcript text for "file" mode
//   FAKE_MARKER   if set, a file touched to prove the reviewer actually ran
//   FAKE_PROMPT_FILE  if set, receives the full prompt + change set the reviewer was sent
//   FAKE_STDERR   text written to stderr (diagnostics the script must surface on failure)
import { readFileSync, writeFileSync } from 'node:fs';

const prompt = readFileSync(0); // drain the prompt + diff from stdin
// FAKE_PROMPT_FILE: save what the reviewer was shown, so tests can assert on the captured change set.
if (process.env.FAKE_PROMPT_FILE) writeFileSync(process.env.FAKE_PROMPT_FILE, prompt);
const review = process.env.FAKE_REVIEW ?? '';
if (process.env.FAKE_MARKER) writeFileSync(process.env.FAKE_MARKER, 'ran');
if (process.env.FAKE_STDERR) process.stderr.write(process.env.FAKE_STDERR);
if (process.env.FAKE_MODE === 'file') {
  writeFileSync(process.env.REVIEW_LAST_MESSAGE_FILE, review);
  process.stdout.write(process.env.FAKE_NOISE ?? '');
} else {
  process.stdout.write(review);
}
process.exit(Number(process.env.FAKE_EXIT ?? 0));
