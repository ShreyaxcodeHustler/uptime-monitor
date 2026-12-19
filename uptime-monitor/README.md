# Uptime Monitor with Automatic Incident Lifecycle

> TODO: one paragraph. The problem: small teams learn a service is down from users,
> and nobody records what happened. What this does about it.

## Features
- TODO

## Tech stack
MongoDB, Express, React, Node.js. Zod, Mongoose, Jest, Supertest.

## Architecture
TODO: Mermaid diagram of worker -> MongoDB -> API -> React, and the incident state machine.

## Setup
1. `cd server && npm install`
2. Copy `.env.example` to `.env` (Windows: `copy .env.example .env`) and set `MONGODB_URI`.
3. `npm run seed` registers the demo service.
4. `npm run dev`

## Running the tests
`cd server && npm test`

## Demo
TODO: screenshots in `docs/screenshots/` and a short video link.

## AI development experience (Code0)
TODO: see DEVLOG.md. Summarise the five activities, what you verified and what you changed.
Disclose other tools: Claude was used for planning, learning and review; all code was read, run and understood by me.

## Known limitations
- Worker runs in the API process; no queue or horizontal scaling
- No authentication; single user; no notifications
- A soft-deleted service keeps its URL, so the same URL cannot be re-registered
- Concurrent edits to one incident are last-write-wins
- TODO: add what you actually find

## Future work
Signals become incidents; next steps connect them to deploys, cost data and access workflows.
