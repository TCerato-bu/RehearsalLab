# RehearsalLab

Playwright regression test management platform. Upload scripts, run them on demand or on a schedule, view results, and get AI-powered failure diagnostics.

## Tech Stack

- **Web:** Express + EJS + HTMX
- **Queue:** BullMQ + Redis
- **Database:** PostgreSQL via Prisma ORM
- **Storage:** S3-compatible (Bucketeer on Heroku)
- **AI:** Claude (Haiku) via Anthropic SDK
- **Email:** Nodemailer (SMTP)

## Local Development

```bash
cp .env.example .env
# Fill in DATABASE_URL, REDIS_URL, SESSION_SECRET at minimum

npm install
npx prisma db push
npx ts-node prisma/seed.ts   # creates admin user

# In one terminal:
npm run dev

# In another terminal (optional, for running jobs):
npm run dev:worker
```

## Project Structure

```
src/
  server.ts          — Express app entry point
  worker.ts          — BullMQ worker entry point
  config/            — env, db, redis, S3 singletons
  middleware/        — requireAuth, validateApiKey, errorHandler
  routes/            — auth, dashboard, suites, scripts, runs, API
  services/          — queue, runner, artifacts, email, ai
  jobs/              — runSuiteJob.ts (13-step execution flow)
  views/             — EJS templates
scripts/
  enqueueScheduled.ts — Run by Heroku Scheduler every 10 min
prisma/
  schema.prisma      — All DB models
```

## Heroku Deployment

**Required add-ons:**
- `heroku-postgresql` — Primary DB
- `heroku-redis` or `rediscloud` — BullMQ queue
- `bucketeer` — Script + artifact storage
- `heroku-scheduler` — Scheduled run triggers

**Buildpacks (in order):**
1. `heroku/nodejs`
2. `https://github.com/mxschmitt/heroku-playwright-buildpack`

**Deploy:**
```bash
heroku create rehearsal-lab
heroku addons:create heroku-postgresql:essential-0
heroku addons:create heroku-redis:mini
heroku addons:create bucketeer:hobbyist

heroku buildpacks:add heroku/nodejs
heroku buildpacks:add https://github.com/mxschmitt/heroku-playwright-buildpack

heroku config:set SESSION_SECRET=$(openssl rand -hex 32)
heroku config:set APP_URL=https://rehearsal-lab.herokuapp.com
heroku config:set ADMIN_EMAIL=admin@yourcompany.com ADMIN_PASSWORD=yourpassword
# ... set SMTP_*, ANTHROPIC_API_KEY

git push heroku main
heroku run npx ts-node prisma/seed.ts  # or: heroku run node -e "require('./dist/prisma/seed')"
```

**Heroku Scheduler:** Add task `node dist/scripts/enqueueScheduled.js` every 10 minutes.

## Webhook Trigger

```bash
curl -X POST https://your-app.herokuapp.com/api/run-suite \
  -H "X-API-Key: <suite.webhookKey>" \
  -H "Content-Type: application/json" \
  -d '{"environment":"staging"}'
```

Returns `202 { runId, status: "PENDING" }`.

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `REDIS_URL` | ✅ | Redis connection string |
| `SESSION_SECRET` | ✅ | Session signing secret |
| `BUCKETEER_AWS_*` | For artifacts | S3 credentials |
| `SMTP_HOST/PORT/USER/PASS` | For email | SMTP config |
| `ANTHROPIC_API_KEY` | For AI summaries | Claude API key |
| `APP_URL` | ✅ | Public URL (used in emails) |
| `ADMIN_EMAIL/PASSWORD` | Seed only | Initial admin credentials |
