# Handover

The state of www.cobuiltpartners.com at handover (11 December 2026): what runs
where, how to look after it, and what is still open. The other documents in
`docs/` go deeper; this one is the place to start.

## At a glance

| Part | Where | Notes |
| --- | --- | --- |
| Website and admin | Vercel, project `cobuilt` | Deploys itself on every change to `main` |
| Code | GitHub, `Edema-wxd/cobuilt` | Work on a branch, merge to `main` to go live |
| Database | Neon (PostgreSQL) | All content, enquiries, applications, CVs |
| Admin sign-in | Neon Auth | Email address plus an emailed code |
| Uploaded images | UploadThing | Through the media library |
| Domain and edge | Cloudflare in front of Vercel | `cobuiltpartners.com` redirects to `www.` |
| Cache and job queue | Redis | **Not connected yet**, see Open items |
| Email | SendGrid or Mailgun | **Not connected yet**, see Open items |

Make sure at least two trusted people can sign in to each of Vercel, Neon,
UploadThing, GitHub, Cloudflare and the domain registrar. Losing the only
login to any of them is the most expensive mistake a small site can make.

## The admin console

Sign in at https://www.cobuiltpartners.com/admin.

| Section | What it is for |
| --- | --- |
| Overview | Page views, sessions, submissions, newsletter sign-ups, top pages and referrers |
| Submissions | Enquiries from the contact and other forms |
| Projects | Projects and their Project Passport |
| News | Articles, with a search and AI-answer checklist (`docs/news-publishing.md`) |
| Services, Leadership, Videos, Gallery, 3D tours, Downloads | Those parts of the site |
| Media library | Every image on the site; upload once, reuse anywhere, delete safely (`docs/media-library.md`) |
| Homepage, Contact details | Homepage figures and the address, phone and email shown on the site |
| Careers, Applications | Vacancies on `/careers`, and the applications and CVs they receive |
| Users | Who can sign in, and their role |
| Audit log | Who changed what, and when |

**Roles.** An *admin* can do everything, including deleting and managing
users. An *editor* can write and publish content but not delete or manage
users. A *viewer* can only read. Job applications and CVs are admin only by
default, because a CV is sensitive personal data.

**Adding someone.** Users, then add them. If nobody can sign in at all, use
GitHub: Actions, "Invite an admin", Run workflow, with their email and name.
They then register at `/admin/register` with that address and confirm the
emailed code.

## How changes go live

1. A change is merged to `main` on GitHub.
2. Vercel builds and deploys it, usually within two or three minutes. GitHub
   also runs the test suite (the "CI" workflow) on it.
3. If the change needs a database update, run GitHub Actions, "Migrate
   production database", Run workflow, on `main`, with `up`. Choose `status`
   first to see what is pending. Database updates only ever add; they are
   written so the code already live keeps working.

**If a release breaks the site:** in Vercel, open the project's Deployments,
pick the last good one, and choose "Instant Rollback" (or "Promote to
Production"). The database is not rolled back, which is safe because database
updates only add.

**Secrets** live in two places only: Vercel (Project, Settings, Environment
Variables) and GitHub (Settings, Secrets and variables, Actions, where
`PRODUCTION_DATABASE_URL` is kept for the two workflows). Never send a key,
password or connection string by chat or email.

## What runs on its own

Every night at 02:00 UTC (03:00 in Lagos) Vercel calls `/api/cron/nightly`,
which:

- deletes personal data past its retention period (NDPA). The defaults are:
  form enquiries 90 days, investor enquiries 2 years, job applications and CVs
  6 months, page views 30 days. Production may set other values in Vercel;
  the privacy and careers pages state these periods, so change them together;
- rebuilds the search index;
- retries emails and other jobs that failed (once Redis is connected);
- removes media library images deleted more than 24 hours ago, after checking
  once more that nothing uses them.

## Open items

In order of importance:

1. **Connect Redis.** Production's `REDIS_URL` points at `127.0.0.1`, a
   placeholder, so the site has never had a working Redis. The site runs
   without it, but:
   - every email job is dropped, so no email will send even once an email
     service is added;
   - the site's own limits on form submissions are off (Cloudflare's still
     apply);
   - nothing is cached, so the database does more work.

   Fix: add Upstash Redis from the Vercel Marketplace (it has a free tier),
   set `REDIS_URL` to the `rediss://` address it gives, redeploy, then check
   that https://www.cobuiltpartners.com/api/health shows `"redis": true`.
2. **Connect email.** In Vercel set `MAIL_PROVIDER` to `sendgrid` with
   `SENDGRID_API_KEY`, or `mailgun` with `MAILGUN_API_KEY` and
   `MAILGUN_DOMAIN`, and make sure `MAIL_FROM` is an address on a domain
   verified with that service. Optionally set `CAREERS_EMAIL` for who hears
   about job applications (it defaults to `ADMIN_EMAIL`). Until then
   enquiries and applications are saved in the admin, but nobody is told.
3. **Turn on the spam check.** Create a Cloudflare Turnstile widget for
   `www.cobuiltpartners.com`, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and
   `TURNSTILE_SECRET_KEY` in Vercel, then redeploy (the site key is built in).
   It protects the contact form and job applications.
4. **Error reporting (Sentry).** Wired in and off. It sends data to a third
   party, so it needs legal sign-off under the NDPA before `SENTRY_DSN` is set.
   Until then, Vercel's logs are the only record of errors, and the Hobby plan
   keeps them for one hour.
5. **Vercel plan: staying on Hobby (free), decided December 2026.** What
   that means: server logs are kept for one hour, so Sentry (item 4) is the
   only lasting record of errors; and Vercel's terms describe Hobby as for
   personal, non-commercial use, so revisit this if Vercel raises it or the
   site needs Pro features.
6. **Old branches.** Delete these on GitHub (Code, Branches); their useful
   work is already on `main`: `claude/cobuilt-backend-spec-bph5wr`,
   `claude/dazzling-mendel-357ar2`, `claude/gracious-sagan-r0d3d9`,
   `claude/hero-video-image-ratios-6d8912`,
   `claude/launch-readiness-review-var6eb`,
   `claude/noindex-private-surfaces`, `claude/projects-visibility-fixes`.

After 1 to 3, send a test enquiry and a test job application, and check that
both emails arrive.

## Monthly check (15 minutes)

- https://www.cobuiltpartners.com/api/health shows `"status": "ok"`.
  `"search": "not_configured"` and `"cms": "not_configured"` are expected and
  fine: search runs on the database.
- Submissions and Applications have no forgotten entries.
- The Audit log has nothing unexpected. Deleted media shows there as
  `media.image.purged` the night after its 24 hours are up.
- Users: remove anyone who has left.
- The domain and Cloudflare account are paid up.
- Every few months, have a developer update the dependencies
  (`npm outdated`, then the test suite), since security fixes arrive that way.

## Standing rules

- **No investment calls to action** anywhere on the site. The Investor Portal
  stays marked as pending licensing.
- **Investor figures** stay hidden from the public until legal approves them
  per project; editing them withdraws the approval (`docs/runbook.md`).
- **Personal data** follows the retention periods above and the privacy
  policy; requests to see or erase someone's data are handled as in
  `docs/runbook.md`.

## Where to read more

| Document | For |
| --- | --- |
| `docs/runbook.md` | Incidents (site down, database, Redis, email, form floods) and routine procedures |
| `docs/deployment.md` | Hosting, settings and deploys in detail |
| `docs/news-publishing.md` | Writing and publishing articles |
| `docs/media-library.md` | Images, reuse and safe delete |
| `docs/decisions.md` | Why things are built the way they are |
| `docs/design-handover.md` | The design system and page designs |
| `docs/openapi.yaml` | Every API route |
