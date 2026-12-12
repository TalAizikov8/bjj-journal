# Development Log

## Current status
- Current phase: 8. Hardening and handoff, with the limits below
- Overall completion: The teaching journal runs end to end on a local Node server. Cloud video storage and email are boundaries, not pretend integrations.
- Last updated: 2026-11-28

## Completed
- [x] Empty repository assessed. No existing framework, database, auth, or storage to preserve.
- [x] Next.js App Router, TypeScript, SQLite via `node:sqlite`, scrypt sessions, local file storage.
- [x] One technique record, reused by classes through `class_techniques` (unique class + technique).
- [x] Class calendar (week, month, list), class editor, technique picker, create-from-picker, reorder, class-only notes.
- [x] Technique pages, relationships, teaching history, systems and categories, search and combined filters.
- [x] Video and image upload with content sniffing, range playback, speed, resume, timestamp notes.
- [x] Roles: administrator, instructor, viewer. Server checks on writes.
- [x] Settings, taxonomy management, people, audit log, JSON export, non-destructive import.
- [x] Labeled example library, removable from Admin → Data.
- [x] Tests for the relational rules, permissions, and the example library.
- [x] Series order: `technique_systems.position` numbers techniques inside each system (migration 6, additive). Series pages list numbered ones first, then the rest oldest first. Set it per ticked system on the technique form ("Order in series") or with ↑/↓ + Save order on Admin → Taxonomy → a system. Migration 7 numbered the series published so far in video order (only empty positions).

- [x] Lesson plans: migration 8 creates the two Half Guard Retention classes (Dec 14 and Dec 21 2026) from `src/lib/planned-classes.ts`, matching techniques by slug. A class note written as a block (time range heading, explanation, coaching points) is shown as a heading and a list.

## In progress
- None.

## Decisions
- Decision: Next.js + SQLite file + local uploads, first-run administrator setup.
- Reason: The folder was empty. A single instructor needs a real database without a paid account. Class dates are stored as calendar dates.
- Alternatives considered: Hosted Postgres and S3. Those need credentials and a vendor. S3 is refused rather than faked. Postgres can replace SQLite later behind the same tables.
- Decision: Markdown for long notes.
- Reason: It stays safe to render and does not add a heavy editor. Steps, details, and mistakes are plain lists.
- Decision: Position filters use the system and category tree.
- Reason: A second position list would duplicate the taxonomy the spec already describes.
- Decision: Example records are marked and can be deleted without touching later notes.
- Reason: An empty journal is hard to understand, and fake classes must not pretend to be the instructor’s history.

## Configuration
- Required environment variables: `AUTH_SECRET` in production. See `.env.example` and SETUP.md for the rest.
- External services: none connected. S3 and email are documented and inactive.
- Database migrations: schema version 1 is applied on startup (`schema_migrations`).
- Storage setup: `MEDIA_STORAGE_PROVIDER=local`, files under `data/uploads`. Deleted files go through `media_deletions` and are removed from disk.

## Tests
- Commands run: `npm test`, `npx tsc --noEmit`, `npx next build`
- Results: 4 tests passed. Typecheck passed. Production build compiled. Lint reported image warnings on local media and no errors after the unused upload variable was removed.
- Known failures: none in the test suite.

## Outstanding issues
- Issue: S3 uploads are not implemented.
- Impact: Choosing `MEDIA_STORAGE_PROVIDER=s3` rejects uploads.
- Next action: Add a real S3 driver behind `src/lib/storage.ts` when a bucket exists.
- Issue: No email delivery.
- Impact: New people must be given their password directly.
- Next action: Connect a mail provider only when `EMAIL_PROVIDER` is set, and do not invent a fake inbox.
- Issue: Pages were checked over HTTP, not in a graphical browser.
- Impact: Dashboard, calendar, class, technique, system, editor, and admin routes returned successfully after two fixes (server actions need the `"use server"` directive, and database rows must be copied into plain objects before they reach client components). A phone-width layout was not clicked through.
- Next action: Open the site once on a narrow window and confirm the bottom navigation and the technique picker.

## Next steps
1. Create the administrator at `/setup` and change `AUTH_SECRET` before any shared deployment.
2. Remove the example library from Admin → Data when real notes should be the only records.
3. Add S3 only with real credentials, without a local fallback.
