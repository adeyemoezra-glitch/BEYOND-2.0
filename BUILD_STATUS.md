# Build Status — Foundation 0.2

## Audited starter
The supplied ZIP contains a working Express application with account registration/login, bcrypt password hashing, per-user SQLite progress, evidence collection, notes, scripted deduction and optional AI chat. It has one playable case and a responsive but menu/card-led interface.

## Gaps against the confirmed blueprint
1. One case only; six additional case dossiers do not exist yet.
2. Current room navigation is a list of location cards, not illustrated hotspot-based room exploration.
3. One generic solved/incomplete outcome; full branching endings are not implemented.
4. No cooperative session model or real-time synchronization.
5. SQLite and SQLite sessions are not suitable as the final persistence layer for horizontally scaled Cloud Run deployment.
6. AI configuration was tied to OpenAI environment variable names and lacked an explicit request timeout.
7. Production hardening is incomplete: rate limiting, CSRF strategy, account recovery/deletion, observability and database security review remain.

## This build increment
- Added provider-independent AI adapter.
- Added adaptive assistance state and hint progression primitives.
- Added an honest seven-case launch catalog.
- Added architecture and implementation status documents.

## Not yet launch-ready
This increment is a foundation build, not the completed seven-case game or a deployed production service. Firebase credentials, project setup and deployment are intentionally not fabricated or embedded.
