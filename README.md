# ClutchCode

Real-time 1v1 and 2v2 competitive programming battles built with Next.js App Router, TypeScript, Tailwind CSS, Supabase, and Judge0. Designed for serverless deployment on Vercel.

## Features

- Email/GitHub/Google auth via Supabase Auth
- 1v1 and 2v2 sprint modes (15/30/45 minute and custom)
- Invite codes, ready checks, team switching, and lobby chat
- Supabase Realtime presence/Postgres Changes for live rooms and battles
- Monaco editor with Python, C++, and Java starter code
- Server-only Judge0 execution through `/api/run` and `/api/submit`
- Hidden test cases readable only by the service role
- Server-authoritative timers, ratings, results, and violations
- Fullscreen integrity guard with persistent strikes and 3-strike disqualification
- Elo ratings (K=40 for first 10 matches per mode, then K=24), profiles, rating charts, and leaderboards
- 408 seeded problems with sample and hidden cases in `data/problems.json`

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from `.env.example` and fill in your Supabase values (Judge0 is no longer required for battles):

   ```bash
   cp .env.example .env.local
   ```

3. Apply the database schema in your Supabase project. Run `supabase/migrations/0001_init.sql` in the Supabase SQL editor (or via the Supabase CLI). The later migrations are compatibility upgrades for older deployments; the current LeetCode judging flow works on the base schema.

4. Seed the problem bank:

   ```bash
   npm run seed:problems
   ```

5. Start the app:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Auth redirects

Add `http://localhost:3000/auth/callback` (and your production `https://<domain>/auth/callback`) as an allowed redirect URL in Supabase Auth. Set `NEXT_PUBLIC_SITE_URL` to the public app origin so invite links and OAuth redirects resolve correctly.

## Auth emails via Resend

ClutchCode sends signup confirmations, confirmation resends, and password reset emails through **Resend** (100 emails/day on the free tier), bypassing Supabase's built-in mailer rate limit. Confirmation links carry a `token_hash` and are verified server-side at `/auth/callback`, so they work even when opened in a different browser or device.

1. Create an API key at [resend.com/api-keys](https://resend.com/api-keys) and set `RESEND_API_KEY` in `.env.local` and in Vercel's environment variables.
2. Verify a sending domain in [resend.com/domains](https://resend.com/domains) (add the requested DNS records) and set `RESEND_FROM_EMAIL` to an address on that domain, e.g. `ClutchCode <noreply@yourdomain.com>`. The default `onboarding@resend.dev` sandbox sender can only email the Resend account owner's address.
3. To also route Supabase-generated emails (e.g. OAuth/invite or security notifications) through Resend, either:
   - Run `npm run smtp:resend` after setting `SUPABASE_ACCESS_TOKEN` (personal token `sbp_...` from [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens)) in `.env.local`, or
   - Open **Supabase Dashboard → Project Settings → Auth → SMTP** and enable Custom SMTP with:
     - Host: `smtp.resend.com`
     - Port: `465` (SSL/TLS)
     - Username: `resend`
     - Password: your Resend API key
     - Sender email: the verified address from step 2
4. Restart the dev server (or redeploy Vercel) after changing env vars. Existing unconfirmed accounts can get a fresh working link with **Resend confirmation email** on the sign-in screen.

## Verification

```bash
npm run lint
npm run typecheck
npm run build
```

`npm run build` is the production check used for Vercel deployments.

## Serverless/security model

- No persistent WebSockets are used. Live updates rely on Supabase Realtime Channels, Presence, and Postgres Changes.
- Untrusted code is never executed on Vercel. All execution is delegated to Judge0 from server-only route handlers.
- `SUPABASE_SERVICE_ROLE_KEY` is only read in server runtime (`src/lib/supabase/admin.ts`) and the seed script. It is never exposed to the browser.
- RLS permits clients to read only non-hidden test cases; hidden cases are fetched server-side for `/api/submit`.
- Ratings, match results, violations, and rate-limit records are written only through server routes using the service role.
- Match timing is derived from UTC `started_at` / `ends_at` stored in the database. Clients only display countdowns.
- `/api/run` and `/api/submit` enforce one request per 3 seconds per user via `api_rate_limits`.

## Deployment

Deploy to Vercel with the repository root as the project directory. Add every variable from `.env.example` to the Vercel project environment. Use the production Supabase URL/keys and a production Judge0 instance with adequate rate limits. After deployment, run `npm run seed:problems` once against the production database (locally with production service-role env, or from a trusted CI job).
