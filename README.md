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

## Google sign-in and signup

The sign-in page uses Supabase OAuth for Google. The same **Continue with Google** button signs in existing users and creates an account for new users; after Google redirects back, `/auth/callback` establishes the session and creates the user's profile.

1. **Create Google OAuth credentials**
   - In [Google Cloud Console](https://console.cloud.google.com/), select or create a project and configure the OAuth consent screen (choose the audience that fits your app).
   - Create an OAuth client ID with application type **Web application**.
   - Add the callback URI shown in your Supabase project's **Authentication → Sign In / Providers → Google** settings as an **Authorized redirect URI**. It normally looks like `https://<project-ref>.supabase.co/auth/v1/callback`. Use the exact URI shown by Supabase, especially if you use a custom Supabase auth domain.
   - Copy the client ID and client secret.
   - While the Google consent screen is in testing mode, add the Google accounts you will use for testing as test users. Publish/verify the consent screen as appropriate before opening sign-in to the public.
2. **Enable Google in Supabase**
   - In Supabase, open **Authentication → Sign In / Providers → Google**, enable the provider, and paste the Google client ID and client secret. Save the settings.
   - In **Authentication → URL Configuration**, set **Site URL** to your app origin, such as `http://localhost:3000` for local development or `https://your-domain.com` in production.
   - Add the app callback URLs to **Redirect URLs**: `http://localhost:3000/auth/callback` and `https://clutch-code-henna.vercel.app/auth/callback` for the deployment shown in your screenshot. Add any other exact app origins you use (for example, a staging domain).
3. **Configure the app environment**
   - Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (or use `NEXT_PUBLIC_SUPABASE_ANON_KEY` for an older Supabase project).
   - Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000` locally. In Vercel, set it to `https://clutch-code-henna.vercel.app` for the shown deployment.
   - No Google client secret or Google-specific environment variable is needed: the Google credentials belong in Supabase's provider settings. Never expose the Google client secret or `SUPABASE_SERVICE_ROLE_KEY` to the browser.
4. Restart the local server or redeploy after changing environment/provider settings, then visit `/auth/login` and test both a new Google account and an existing account.

The Google button is shown when the app has its public Supabase URL and key configured; it works after Google is enabled in Supabase Auth. If clicked before enabling the provider, the app explains that configuration is missing. For `redirect_uri_mismatch`, check the **Google** authorized redirect URI against the callback URI shown in Supabase; it is the Supabase `/auth/v1/callback`, not the app's `/auth/callback`. The app's `/auth/callback` instead belongs in Supabase's allowed **Redirect URLs**. The authorized JavaScript origin (the app origin in your screenshot) does not replace Google's required Supabase callback URI.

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
