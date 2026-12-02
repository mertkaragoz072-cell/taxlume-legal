# Online boards backend (Supabase)

What it does: stores the best score per player for **the daily challenge** (one board per day) and for the
**all-time endless** board, and re-plays every submitted run to check the score before storing it.

```
game ──POST replay + score──▶ edge function submit-score ──re-plays with the game's own code──▶ table scores
game ◀──GET──────────────────  view scores_public (names + numbers only)
```

## Set up

1. Create a Supabase project. In the SQL editor run `schema.sql`.
2. Build the verifier (the game's simulation as one dependency-free module) and deploy the function:
   ```bash
   cd snow-courier
   npm run server:build            # → server/functions/_shared/verify.js (git-ignored)
   supabase functions deploy submit-score --project-ref <ref> --no-verify-jwt   # optional: keep JWT verification on and send the anon key (the game does)
   ```
   The function reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, which Supabase provides to edge functions.
3. Build the game with the project URL and the **anon** key:
   ```bash
   VITE_BOARD_URL=https://<ref>.supabase.co VITE_BOARD_KEY=<anon key> npm run build
   ```

## What is checked

* the run's seed must be the day's seed (daily) and upgrades / companions must be off (daily);
* the claimed score must equal the replayed score within 3 % (engines compute `exp()` slightly differently);
* the day must be yesterday, today or tomorrow in UTC; names are 1–14 characters; log length is capped.

## What is not

* Anything that can drive the controls (a bot, a modified client) produces a valid replay: this checks the score,
  not that a human played. Rate limiting, banning and moderation of names are yours to add.
* The replay and the chosen name are personal-ish data: say so in your privacy policy.
* The function has not been deployed from this repository's CI; the verification logic itself (`src/core/replay.ts`)
  is unit-tested, including rejecting inflated scores.
