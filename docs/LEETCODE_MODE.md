# LeetCode-link mode

Hybrid mode lets DSA Arena handle rooms, teams, timers, ratings, and scoring while **LeetCode owns the problem statement and judging**.

## 1. Apply the database migration

Open the Supabase SQL Editor and run:

```sql
-- paste the full contents of supabase/migrations/0004_leetcode_mode.sql
```

This adds:

- `problems.leetcode_slug`, `problems.leetcode_url`
- `rooms.judge_mode`, `matches.judge_mode`
- `match_problem_results.verification_method`, `match_problem_results.leetcode_submission_id`

## 2. Fetch and seed LeetCode problems

```bash
npm run fetch:leetcode
npm run seed:leetcode
```

The fetcher pulls the first 408 free `algorithms` problems from LeetCode public GraphQL data. Override the count with `LEETCODE_PROBLEM_COUNT`.

## 3. Set your LeetCode username

Sign in and open `/settings`. Enter your LeetCode username and save.

You can paste a full profile URL such as `https://leetcode.com/u/lee215/`; it will be normalized to `lee215`.

## 4. Create a LeetCode battle

1. Go to `/lobby`.
2. Choose **LeetCode links** under **Judging mode**.
3. Create or join the room.
4. In the arena, open the assigned problem on LeetCode.
5. Submit until LeetCode shows **Accepted**.
6. Return to DSA Arena and click **Verify solve**.

The server checks LeetCode public recent-accepted submissions for your username and only accepts solves whose LeetCode timestamp falls inside the match window.

## Limits and caveats

- Only **recent accepted** submissions are visible through LeetCode public data.
- Premium-only/private submissions cannot be verified.
- Submissions outside the match window are rejected.
- This is an unofficial hybrid integration: LeetCode may change or restrict public endpoints.
- Judge0 is not needed for LeetCode-link battles, but is still required for **Arena judge** battles.

## Files involved

- `supabase/migrations/0004_leetcode_mode.sql`
- `scripts/fetch-leetcode-problems.ts`
- `scripts/seed-leetcode-problems.ts`
- `src/app/api/matches/leetcode-verify/route.ts`
- `src/app/settings/page.tsx`
