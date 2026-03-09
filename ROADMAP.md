# RehearsalLab — Roadmap

> **Current Focus:** Closing v1.1 security & stability gaps before shipping new features.
> See the [v1.1 section](#v11--security--stability) for the active work items.

---

## v1.0 — MVP

### ✅ Shipped

- Project scaffold (Express + EJS + HTMX + Tailwind CDN + Chart.js)
- Full Prisma schema: `User`, `Suite`, `Script`, `Run`, `TestResult`, `Artifact`, `Session`
- Auth: session-based login/logout with bcrypt + connect-pg-simple
- Suite CRUD (create, read, update, delete) with per-suite webhook key
- Script upload to S3 (multer multipart), delete from S3
- BullMQ queue + worker dyno
- 13-step Playwright execution job (download scripts → run → parse results → upload artifacts → notify)
- HTMX live status polling on run detail (3s interval, auto-stops on terminal state)
- `TestResult` + `Artifact` persistence (screenshots, video, trace, logs)
- S3 artifact upload with 7-day pre-signed URLs
- Nodemailer failure email notifications
- `POST /api/run-suite` webhook with per-suite API key auth
- `enqueueScheduled.ts` cron evaluation via Heroku Scheduler (every 10 min)
- Dashboard: pass rate, total runs, avg duration, suite health, failing scripts, Chart.js trend
- AI failure summaries via Claude Haiku (capped at 50 failures, graceful no-op)
- `helmet` CSP headers
- Env var fail-fast validation on startup
- Heroku Procfile (web + worker + release dynos)
- Seed script for admin user

### ⚠️ In Progress / Known Gaps

- Rate limiting on `/login` and `/api` routes (`express-rate-limit` not yet wired)
- CSRF protection on all state-changing forms (`csurf` or double-submit cookie missing)
- Input validation on suite creation (`express-validator` imported but not wired into routes)
- `heroku-postbuild` script so `tsc` compiles before Heroku starts the dyno

---

## v1.1 — Security & Stability

📋 Planned — closes all Phase 8 gaps before new features land.

- [ ] Add `express-rate-limit`: 5 attempts/15 min on `/login`; 100 req/min on `/api`
- [ ] Add CSRF middleware and inject token into all EJS forms
- [ ] Wire `express-validator` rules into suite create/edit routes
- [ ] Add `heroku-postbuild: npm run build` to `package.json`
- [ ] Improve multer error handling (user-facing messages instead of raw 500s)
- [ ] Run cancellation: UI button to cancel a `PENDING` or `RUNNING` run

---

## v1.2 — UX & Observability

📋 Planned

- Re-run button on run detail page (clone run + enqueue)
- Pagination on suite run history (currently shows last 20 inline)
- Per-suite webhook key regeneration UI
- Toast notifications for form success/error (HTMX swap target)
- Log streaming: tail stderr from a running job via SSE or long-poll

---

## v2.0 — Multi-Tenancy & Teams

📋 Planned

- Add `Team` model; suites scoped to teams
- Invite-based user management (email invite flow)
- `VIEWER` role enforcement in UI (read-only, no run trigger)
- Personal notification preferences per user
- Audit log (who triggered what run, when)

---

## v2.1 — Advanced Runner

📋 Planned

- Retry configuration per suite (currently hardcoded to 0)
- Tag-based script filtering (run only `@smoke`-tagged tests)
- Matrix runs: trigger the same suite against multiple environments simultaneously
- Sharding support: split tests across multiple worker dynos

---

## v3.0 — Integrations & Ecosystem

📋 Planned

- Slack / Teams webhook notifications
- GitHub Actions integration: status check posted back to PR
- Visual regression baseline management (screenshot diff view)
- Self-hosted runner support (bring-your-own Docker container)

---

*Future milestones are directional, not commitments. This document is updated as work lands.*
