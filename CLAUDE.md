# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**RehearsalLab** is a platform for hosting, running, and managing automated Playwright regression test suites. It is currently in the planning/early development phase — the `overview.md.txt` is the canonical product specification.

## Planned Tech Stack

| Component     | Technology                          |
|---------------|-------------------------------------|
| Web App       | Node.js / Express                   |
| Test Runner   | Playwright                          |
| Queue System  | Redis / BullMQ                      |
| Database      | Heroku Postgres (via Prisma ORM)    |
| Storage       | Heroku object storage (S3-compatible: Bucketeer / Cloudcube) |
| Scheduler     | Heroku Scheduler (cron)             |
| Hosting       | Heroku                              |

## Architecture Design (from spec)

### Core Domain Models
- **Suite** – a named collection of Playwright scripts with environment config and scheduling
- **Script** – an individual Playwright test file uploaded by a user, belonging to a suite
- **Run** – an execution instance of a suite; has status, duration, and environment
- **TestResult** – per-script outcome within a run (status, runtime, error message)
- **Artifact** – file attachments per run (screenshots, videos, traces, logs) stored in object storage

### Execution Flow
1. A Run is triggered (manual UI, scheduled cron, or webhook `POST /api/run-suite`)
2. A BullMQ job is enqueued
3. A worker dyno picks up the job, runs the Playwright scripts, and uploads artifacts to object storage
4. Results and artifact links are persisted to Postgres
5. If failures occur, an email notification is sent

### Key API Endpoints (planned)
- `POST /api/run-suite` – webhook trigger (`{ suite, environment }`)
- Dashboard/runs/results served by Express routes

### Parallel Execution
Suites have a configurable `parallelWorkers` setting; BullMQ workers run tests concurrently.

### Notifications
Email-only for MVP. Triggered on suite failure or critical test failure. Include suite name, environment, pass/fail summary, failed test list, and link to run report.

### AI Diagnostics (MVP)
Lightweight AI failure summaries and grouping of similar failures — generated automatically when tests fail.

## Heroku Deployment
- App: use Heroku Postgres, a BullMQ-compatible Redis add-on, and an S3-compatible object storage add-on
- Workers run on separate worker dynos pulling from the BullMQ queue
- Scheduled runs use Heroku Scheduler to enqueue jobs at configured cron times

## Development Notes
- No code exists yet; start by scaffolding the Express app, Prisma schema, and BullMQ worker
- The product spec (`overview.md.txt`) is the source of truth for MVP scope
- Non-goals for MVP: Slack/Teams integrations, visual regression, advanced analytics, multi-region execution, self-healing tests
