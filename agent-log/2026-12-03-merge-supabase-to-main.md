# 2026-12-03: Merge the Supabase schema into dev and main

## Asked
Merge the supabase branch into `dev`, then merge `dev` into `main`, so both end up at the same version.

## Done
- Merged PR #12 (`feature/supabase-schema` -> `dev`) at 17:16 UTC.
- A release PR `dev` -> `main` was already open: #9, opened 2026-11-26 for accessibility. Its head is
  `dev`, so it already carried #12. I retitled it, added a comment saying what it now contains, and
  merged it at 17:20 UTC. I did not open a duplicate PR.
- Updated local `dev` and `main` from origin.

## Verified
- `git diff origin/dev origin/main` is empty, so the content is identical, and
  `git log origin/main..origin/dev` is empty.
- `main` has one extra merge commit that `dev` lacks. This is the same pattern as earlier releases.
  Syncing the commit as well would need a direct push to `dev`, which CLAUDE.md forbids.

## Open
- This log file is untracked on `dev`. Commit it with the next feature branch.
- There is no production Supabase project yet, and the backend is not wired to Supabase.
