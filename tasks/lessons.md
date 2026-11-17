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
