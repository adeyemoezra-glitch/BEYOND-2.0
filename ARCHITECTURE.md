# BEYOND 2.0 Architecture Baseline

## Product decisions
- Seven cases in the initial collection; no expansion beyond seven before these are implemented and tested.
- Solo and cooperative multiplayer modes are product requirements.
- Adaptive assistance may change hint strength, never canonical truth or evidence.
- Hybrid exploration: room-based illustrated environments, clickable hotspots, connected locations, cinematic evidence inspection and character scenes.
- Scripted case logic owns canonical facts, evidence validity, unlocks, deductions and endings. AI handles dialogue and bounded narrative presentation.
- AI provider integration is configuration-driven and provider-independent.

## Deployment shape
Start with a modular monolith: one Node.js application with clearly separated case definitions, mystery engine, AI adapter, persistence adapter and HTTP API. Do not introduce microservices until measured scale requires them.

## Persistence migration
The current starter uses SQLite for both account data and sessions. This is acceptable for local development only. Before public multi-instance hosting, migrate users, investigations, session membership, decisions, evidence and conversations to a managed persistent database. Firebase Authentication + Firestore is the selected initial Google-compatible target. Keep database access behind repository interfaces so another database can replace it later.

## Multiplayer data ownership
- A solo investigation is owned by one authenticated player.
- A cooperative session has an owner, member list, shared investigation state and ordered event log.
- Private player notes remain private unless explicitly shared.
- Server validates every consequential action and uses a revision/version field to reject stale concurrent updates.
- Session membership must be checked on every read/write. Never rely on client-side visibility alone.

## AI boundary
The AI adapter accepts only the minimum context needed for a character response. The server supplies the character's knowledge boundary and permitted evidence. AI output is dialogue, not game state. The engine validates any structured suggestion before it can affect progression. The client never receives provider credentials or canonical solution data.

## Case package contract
Each case package will eventually define: metadata, canonical solution (server-only), locations, room assets, hotspots, exits, characters, knowledge boundaries, evidence, prerequisites, decision effects, adaptive hints, deduction rules, endings and automated path tests.

## Current implementation status
- Existing Express/SQLite prototype retained as the migration base.
- Provider-independent OpenAI-compatible adapter added; supports configurable base URL, key, model and timeout. Provider-specific adapters can be added later.
- Adaptive hint state and deterministic hint progression added.
- Seven-case catalog added; only The Forgotten City is playable. Cases 02–07 are deliberately marked in development, not falsely represented as complete.
- Firebase Authentication/Firestore migration and cooperative session runtime are not yet implemented.
