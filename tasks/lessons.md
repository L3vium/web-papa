# Lessons

## Approved multi-phase plans: deliver all of it
- When the user approves a plan that spans several phases, implement every phase in one go.
  Do not stop after phase 0 to ask "start phase 1?". Checkpoints are commits, not pauses.
- Only stop early for things the user must do themselves (accounts, certificates, credentials).

## Firestore data shapes
- Firestore rejects arrays of arrays. Grids (tables, spreadsheets) are stored as
  `rows: { cells: string[] }[]`.
- Values that are incremented atomically per index (stats buckets) must be maps
  (`viewers.12`), not arrays.
- Validate new schemas by running the real seed against the emulator, not only zod.

## Merging parallel agent branches
- Several branches appending to the same file produce "keep both" conflicts. A blind union of
  conflict markers can split declarations mid-structure (seen on models.ts and a test file).
  When one side is a pure append (`git diff merge-base..branch` has no `-` lines), rebuild the
  file as `HEAD version + appended block` instead of unioning markers. Always typecheck after.
- For package-lock.json conflicts: take ours, then `npm install` to re-add the other side's deps.
- Never `git add -A` while agent worktrees live inside the repo: they get added as embedded
  repos. `.claude/` is gitignored for that reason.
- Cue conventions shared between agents (e.g. `SlideCue.slide` = index among non-hidden slides)
  must be written in the shared type's doc comment before parallel work starts.

## Local verification on a busy machine
- Other projects' emulators may hold the default ports: use firebase.local.json (gitignored)
  plus `VITE_EMULATOR_PORT_*` instead of killing processes you did not start.
- The HLS key URL is baked at encode time from PUBLIC_SITE_URL: it must match the dev port.
- Dev proxies must preserve the query string (`/api/video-key?v=…`).

## Static build (free Spark plan)
- With `ssr:false` + `prerender`, a route with a `loader` must have every descendant URL prerendered: dynamic
  children (forum threads) need their own loader-less instance of the layout (routes.ts, STATIC_SITE branch).
- A splat route with a loader (`*` → not-found) is invalid in that mode: swap it for a loader-less variant.
- Check billing before planning a deploy: Functions, Storage default bucket and Identity Platform all need Blaze.
