# BEYOND 2.0 — Foundation Build 0.2

A self-hostable detective mystery web application. This build preserves the original working starter and begins the modular architecture for the confirmed BEYOND 2.0 product.

## Current build status

Implemented in this increment:
- Existing account registration/login with bcrypt password hashing.
- Per-account investigation saves using SQLite for local development.
- Evidence collection, location visits, private notes and scripted deduction.
- Provider-independent AI adapter for OpenAI-compatible endpoints. Configure provider name, base URL, API key and model without changing mystery logic.
- AI request timeout and deterministic scripted fallback when AI is unavailable.
- Adaptive assistance state and server-side hint endpoint. Hints become more explicit after repeated unsuccessful deductions; canonical truth is not changed.
- Seven-case catalog with exactly seven launch entries. The Forgotten City is the only playable case at this stage; the other six are explicitly marked in development.
- Architecture and build-status documentation.
- Automated tests for the new adapter, adaptive assistance and case catalog.

Not yet implemented:
- The complete illustrated room/hotspot exploration interface.
- Six complete additional mystery dossiers and all their branches/endings.
- Cooperative multiplayer sessions and real-time synchronization.
- Firebase Authentication/Firestore persistence migration.
- Production hardening and live deployment.

This is a foundation increment, not the finished public game. Do not advertise the six in-development cases as playable.

## Requirements

- Node.js 18 or newer
- npm

## Run locally

1. Extract the ZIP.
2. Open a terminal in the `BEYOND_2_0` folder.
3. Install dependencies: `npm install`
4. Copy `.env.example` to `.env`.
5. Set a long random `SESSION_SECRET`.
6. Optionally configure the AI settings below.
7. Start: `npm start`
8. Open `http://localhost:3000`.

## Provider-independent AI settings

```env
AI_PROVIDER=openai-compatible
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=your-server-side-key
AI_MODEL=gpt-4o-mini
```

The adapter targets the common Chat Completions API shape. A provider with a different API contract will need its own adapter implementation. The API key must remain server-side and must never be committed to source control or pasted into a public frontend.

Legacy `OPENAI_API_KEY`, `OPENAI_BASE_URL` and `OPENAI_MODEL` variables remain supported during migration.

## Tests

Run syntax checks: `npm run check`

Run automated tests: `npm test`

The current tests cover adapter configuration, adaptive hint escalation, canonical-truth isolation and the seven-case catalog count.

## Hosting direction

The selected initial Google-compatible route is Firebase Authentication + Firestore + Cloud Run. The current SQLite database and SQLite session store are local-development scaffolding, not the final multi-instance production persistence layer. The migration must be completed before public Cloud Run deployment. Keep credentials in the hosting provider's secret/environment configuration.

See `docs/ARCHITECTURE.md` and `docs/BUILD_STATUS.md` for design boundaries and remaining work.
