# Crystal Ball FC

The free daily football game at [crystalballfc.com](https://www.crystalballfc.com): Know Ball, Call It, Poll of the Day, Cold Takes, leagues and the weekly crown.

Built with Next.js (hosted on Vercel) and Supabase (database and sign-in by email code or Google). Fixtures and results come from API-Football.

## How it's put together

- **Every rule that decides points lives in the database** (`supabase/migrations`). Members' phones only ask the database to do things; they can't change a score, a clock or a lock.
- **Know Ball's clock is kept by the server.** It starts when a question is served and stops when it's answered. Reloading, pausing or changing the phone's time changes nothing. Each member gets their own question order, their own option order and different questions in the five swap slots.
- **Call It locks at kick-off** in the database. Games are scored from the score at the end of normal time: 10 for the exact score, 3 for the right result. Corrected results are re-scored automatically; postponed games score nothing.
- **A scheduled job** (`/api/cron/sync`, every 10 minutes) pulls fixtures and results, scores finished games, sets each matchweek's crowning time (noon WAT the day after its last game) and crowns the Oracle of the Week.
- **Privacy:** email addresses stay in Supabase's auth system and are never readable by the site. Members can download their data and delete their account from the Me page. Fonts are bundled, so nothing goes to Google unless a member chooses Google sign-in.

## Tests

```
npm install
npm test
```

The tests run the real migrations in an in-memory Postgres with a controlled clock. They check every scoring rule, the Know Ball clock, the kick-off lock, the crown, leagues, the Dressing Room rules, fixture syncing and account deletion.

## Going live: one-time setup

1. **Supabase** (supabase.com): create a project in the EU (Frankfurt) region. In the SQL Editor, run each file in `supabase/migrations` in order, then `supabase/seed.sql`. When a new file is added to `supabase/migrations` later, run just that file.
2. **Sign-in (email code and Google):** members sign in with a code sent to their email, or with Google. Both come back through `/auth/callback`.
   - **Email sender:** Supabase's built-in mailer only sends 2 emails an hour, so codes go out through the Namecheap Private Email account on `crystalballfc.com`, from `login@crystalballfc.com`.
     - `login@crystalballfc.com` is an alias on the `dee@crystalballfc.com` mailbox (the Launch plan has one mailbox). Add or change it in Namecheap → Private Email → Manage. Replies to a login email arrive in the dee@ inbox.
     - Sign in at privateemail.com as dee@. In Settings, under "Connect third-party apps", switch SMTP on. Then Launch Security Center → App passwords → Create new password.
     - Supabase → Authentication → Emails → SMTP Settings: switch on custom SMTP. Host `mail.privateemail.com`, port `465`, username `dee@crystalballfc.com`, password the app password, sender email `login@crystalballfc.com`, sender name `Crystal Ball FC`. Tested on 10 December 2026: mail arrives from login@.
     - Then Supabase → Authentication → Rate Limits: raise the emails-per-hour limit. The mailbox is on a paid plan, which can send 500 an hour, and it shares that with dee@'s own email, so set it to about 400. If sign-ups ever get close to it, move to a dedicated sending service and update `emailProvider` in `src/content/legal.ts`.
   - **Email wording:** Supabase → Authentication → Emails → Templates. Paste the template below into both **Confirm signup** (a member's first email) and **Magic Link** (every email after that). Without `{{ .Token }}` the email carries a link but no code.
   - **Code settings:** Supabase → Authentication → Sign In / Providers → Email: switch it on (it was switched off in the first setup, when sign-in was by phone only), set the code length to 6 and the code expiry to 600 seconds (10 minutes, to match the email).
   - **Where sign-ins may return to:** Supabase → Authentication → URL Configuration: Site URL `https://www.crystalballfc.com`, and add `https://www.crystalballfc.com/**` to Redirect URLs.
   - **Google:** the Google Cloud project is "Crystal Ball FC", owned by the dee@crystalballfc.com Google account. Consent screen: app name Crystal Ball FC, support email dee@crystalballfc.com, home page, privacy and terms links on `www.crystalballfc.com`, authorised domain `crystalballfc.com` only, published to production. OAuth client (Web application): authorised JavaScript origin `https://www.crystalballfc.com`, authorised redirect URI `https://auth.crystalballfc.com/auth/v1/callback`. The client ID and secret are in Supabase → Authentication → Sign In / Providers → Google.
   - **Sign-in address (auth.crystalballfc.com):** Supabase's Custom Domain add-on serves the project at `auth.crystalballfc.com`, so Google's sign-in screen names crystalballfc.com and not a supabase.co address. It depends on two DNS records at Namecheap that must stay: the CNAME `auth` pointing to the project's supabase.co address, and the TXT `google-site-verification` record on `@`, which proves ownership of the domain to Google (Search Console, under dee@). The branding was verified by Google on 15 December 2026. `NEXT_PUBLIC_SUPABASE_URL` in Vercel is `https://auth.crystalballfc.com`. To go back, set it to the project's supabase.co address, redeploy, and add that address's callback to the Google client again.

   Email template (subject: `Your Crystal Ball FC sign-in code`):

   ```html
   <h2>Your Crystal Ball FC sign-in code</h2>
   <p style="font-size:28px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
   <p>Enter this code on the sign-in page. It expires in 10 minutes. Do not share it with anyone.</p>
   <p>On the same phone or computer you started on? <a href="{{ .ConfirmationURL }}">Sign in with one tap</a>.</p>
   <p>If you didn't ask for this, you can ignore this email.</p>
   ```

   Phone numbers are only checked for prize winners, by hand, before a prize goes out. The old text-message login (`/api/hooks/send-sms`, Termii) is still in the code but switched off: nothing calls it unless phone sign-in is turned back on in Supabase. If it ever is, add the text provider back to the Privacy Policy first.
   **Throwaway email addresses.** `supabase/migrations/20261216000008_signup_guard.sql` holds a list of about 11,750 throwaway email services (mailinator, 10-minute mail and the like) and a check that turns them away when a new login is created. After running that file, switch the check on once: Authentication → Hooks → **Before User Created** → Postgres function → schema `public`, function `hook_before_user_created`. Members who already have a login are never checked, and if the check itself ever fails, sign-up goes through. If a real fan is turned away, take their email service off the list in the SQL Editor: `delete from public.blocked_email_domains where domain = 'example.com';`. To block a new one: `insert into public.blocked_email_domains (domain) values ('example.com');`. To switch the whole check off, turn the hook off on the same Hooks page.
3. **API-Football** (api-football.com): subscribe to a paid plan and copy the API key.
4. **Vercel** (vercel.com): import this GitHub repository. Add the environment variables listed in `.env.example`, with real values. Set `CRON_SECRET` to a long random string.
5. **Domain:** Vercel → Project → Domains → add `www.crystalballfc.com` and follow the DNS instructions at your domain registrar.

## Reminders

- **On the site:** signed-in members see a "Still to play today" strip under the header (`src/components/StillToPlay.tsx`, rules in `src/lib/open.ts`). It lists what's open and unplayed: Know Ball, calls to make, the poll and today's Cold Take. It's hidden during Know Ball, on Today (which already lists every game), while joining and in the admin area. It reads the member's own play, so it needs no cookies and sends nothing.
- **Off the site:** not built yet. `profiles.reminders` holds each member's choices, all off until they turn them on (Privacy s.2).

## The admin area (/admin)

Four roles: **member** (everyone), **steward** (reviews reported replies and fair-play flags), **editor** (loads Know Ball, polls, takes and Oracle videos) and **admin** (everything, plus team roles and point corrections). Every admin action is logged.

- **Overview:** the next 14 days of content, with gaps in gold, plus open reports and flags.
- **Know Ball:** 5 fixed slots (2 easy, 3 medium) and 5 swap slots with two versions each (3 hard, 2 home colours), so 15 questions a day. Type the questions in, or paste rows from a spreadsheet. Shows the difficulty mix (2 easy, 3 medium, 3 hard, 2 home colours). A quiz locks once anyone starts it.
- **Numbers** (admins only): weekly players against the goal, sign-ups, how many come back the next day and in their first week, Know Ball completion, leagues, and a day-by-day table. It's counted from the game's own data, so it uses no cookies and no outside analytics tool.
- **Polls**, **Takes & videos** (schedule a take or an Oracle video with its transcript and the Oracle's call), **Moderation** and **Members & log**.
- **Internationals:** paste FIFA's ranking (top first). During international breaks, Super Eagles games are always playable and top-20 v top-20 games switch on by themselves; switch others on to reach 6 to 8 games. Set `API_FOOTBALL_INT_LEAGUES` to the competitions to pull.

To make yourself the first admin, join the site, then run this once in Supabase → SQL Editor (with your handle):

```sql
update public.profiles set role = 'admin' where handle = 'your_handle';
```

After that, give the team their roles from Members & log.

You can still load content by SQL with `supabase/content-template.sql` if you ever need to.

## Still to build before launch

- Final Privacy Policy and Terms text on /privacy and /terms
- Cookie banner and analytics (PostHog, loaded only after Accept)
- The Ten (follows launch)
