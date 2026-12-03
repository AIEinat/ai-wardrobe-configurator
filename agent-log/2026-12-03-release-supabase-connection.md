# 2026-12-03: Release the Supabase connection to dev and main

## Asked
Merge `feature/supabase-connection` into `dev`, then `dev` into `main`, and push every branch.

## Done
- PR #15 (`feature/supabase-connection` -> `dev`) merged.
- PR #16 (`dev` -> `main`) opened and merged.
- Local `dev` and `main` were pulled. Every local branch now tracks origin with nothing ahead, so
  there was nothing left to push.

## Verified
- `git diff origin/dev origin/main` is empty and `git log origin/main..origin/dev` is empty.
  `main` has its usual extra merge commit.

## Open
- Production has no `DATABASE_URL` and there is no production Supabase project yet, so production
  keeps drafts in the browser and submission answers 503.
- This log file is untracked on `dev`; commit it with the next feature branch.
