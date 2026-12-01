# Setup

This is a single Next.js server with a SQLite file and a local uploads folder. It is not a serverless app. The database has to live on a disk that stays attached to the same Node process.

## Requirements

- Node.js 22 or newer (this project uses the built-in `node:sqlite` module)
- npm

## Local setup

```bash
npm install
copy .env.example .env
npm run dev
```

On macOS or Linux, use `cp .env.example .env`.

Then open http://localhost:3000 and create the administrator. Passwords are hashed with scrypt. Sessions are signed cookies.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Data-integrity tests |
| `npm run typecheck` | TypeScript |
| `npm run lint` | Next.js lint |

## Environment

Every variable is listed in `.env.example`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_URL` | No | Public URL, for your own notes |
| `APP_ENV` | No | `development` or `production` |
| `APP_TIMEZONE` | No | IANA zone for “today”. Class dates are stored as `YYYY-MM-DD` and are not shifted through UTC |
| `DATABASE_PATH` | No | SQLite file. Default `./data/app.db` |
| `JOURNAL_STORE` | No | Empty on your computer. `blob` on the public site shares one journal file |
| `AUTH_SECRET` | Yes in production | Signs session cookies. In development, a secret is written to `data/.auth-secret` if this is empty |
| `MEDIA_STORAGE_PROVIDER` | No | `local` (default), `blob` on the public site, or `s3` |
| `MEDIA_LOCAL_DIR` | No | Upload folder when the provider is local |
| `MAX_VIDEO_UPLOAD_MB` | No | Hard ceiling. Settings can choose a lower number, never a higher one |
| `MAX_IMAGE_UPLOAD_MB` | No | Same, for images |
| `MEDIA_STORAGE_*` | Only for S3 | Bucket, endpoint and keys (Cloudflare R2 works). Do not put these in the database |
| `MEDIA_SIGNED_URL_TTL_SECONDS` | No | Lifetime of a signed playback link. Default 3600 |
| `EMAIL_PROVIDER`, `EMAIL_FROM_ADDRESS` | No | Reserved. Mail is not sent |
| `SEED_DEMO` | No | `true` loads the labeled example library once |

If `MEDIA_STORAGE_PROVIDER=s3`, files go to an S3-compatible bucket such as Cloudflare R2. The browser uploads with a signed PUT and plays with a signed GET, so video never passes through the server. If a bucket variable is missing, uploads are refused. They are not quietly saved on local disk. The README has the R2 setup, the CORS rules and the Blob-to-R2 migration script.

## What gets created

- `data/app.db` — classes, techniques, taxonomy, users, settings, audit log
- `data/uploads` — video and image files
- `data/.auth-secret` — only if `AUTH_SECRET` is empty in development

The schema is applied on startup. The position tree (Back, Guard, Half Guard, and the rest) is seeded once when the systems table is empty. You can rename, archive, or extend it in Admin.

## Roles

- **Administrator** — settings, people, taxonomy deletion, permanent deletes, export
- **Instructor** — create and edit classes, techniques, and media
- **Viewer** — read published classes, systems, and techniques

Private class notes and reflections are hidden from viewers. A draft technique is hidden from viewers. An archived technique can still be opened from an old link, and it leaves the normal library.

New accounts are created by an administrator with a password they share directly. There is no email invite.

## Backup

1. Admin → Data → Download journal JSON. This is the records and the storage keys. It is not the video files.
2. Copy `data/uploads`.
3. For a full database file, stop the server and copy `data/app.db` (and the `-wal` / `-shm` files if they exist).

Import reads a format version 1 export. It inserts records whose ids are new and skips anything that already exists. It never overwrites.

## Production

```bash
npm run build
npm start
```

Set `APP_ENV=production`, a long `AUTH_SECRET`, and a persistent `DATABASE_PATH` and `MEDIA_LOCAL_DIR` when you run the server yourself. Put the process behind HTTPS. The app sends `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy`. It does not send a strict content-security policy, because the Next.js runtime needs its own scripts.

On your own computer, leave `JOURNAL_STORE` empty so the journal stays in `data/`. The public site sets `JOURNAL_STORE=blob` and `MEDIA_STORAGE_PROVIDER=blob`. That keeps one shared SQLite file, and the browser sends videos straight to the private Blob store.

## A link other people can open

GitHub Pages only serves static files, so it cannot run this journal. The public site is the same Next.js server, with `PUBLIC_DEMO=true`.

On that host, visitors can read the published example library without an account. `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` create the administrator during startup, which closes `/setup`. Those values stay in the host's environment, not in git.

The live site keeps the journal and the videos in a private Vercel Blob store. Sign-in, techniques, classes and uploads survive a new server. The free allowance is about 1 GB for the journal and the videos together, so a few long class videos can fill it. `BLOB_READ_WRITE_TOKEN` stays in the host environment. The computer you teach from still keeps its own journal in `data/` when you use http://localhost:3000.

## Known limits

- Video formats are MP4 and WebM, checked by file contents. Other formats need to be exported to MP4 first. There is no transcoding service.
- Long notes are Markdown (headings, lists, bold, links), not a word-processor canvas.
- “Position” is the system and category tree. There is no second position list.
- Email notifications are not sent.
- The public site's free store is about 1 GB for the database and videos together.
- S3-compatible storage needs the bucket CORS rules in the README, or browser uploads and still capture fail.
- Playback position is remembered in the browser, not on the server.
