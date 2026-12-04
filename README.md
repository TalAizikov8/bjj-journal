# BJJ Journal

A private teaching journal for one Brazilian jiu-jitsu instructor, and the people they choose to let in.

You record a class on a date. You attach techniques from one shared library, in the order you taught them. The same technique can appear in any number of classes and systems. Editing it updates every place it is shown. Removing it from a class does not delete it.

## Start

```bash
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:3000. The first visit asks you to create the administrator. There is no default password.

Anyone can read the example journal at https://bjj-journal-mu.vercel.app. The source is at https://github.com/TalAizikov8/bjj-journal. Saves on that site — techniques, classes, sign-in and videos — stay in a private Vercel Blob store. The free allowance is 1 GB for the journal and the videos together. Notes you add on this computer stay in `data/`. [SETUP.md](SETUP.md) explains the setup, and what is intentionally not connected (email).

The first database can include a labeled example library so the calendar and systems are understandable. Remove it from Admin → Data when you want only your own notes.

## Media in Cloudflare R2

Serving private Vercel Blob videos runs every byte through a Vercel Function, which uses up Fast Origin Transfer on the Hobby plan. With `MEDIA_STORAGE_PROVIDER=s3` the files live in a Cloudflare R2 bucket instead (any S3-compatible bucket works). `/api/media/...` still checks who may see the file, then answers with a `302` to a signed R2 link that lasts one hour. The browser uploads straight to R2 with a signed `PUT`. Video bytes never pass through the app. Seeking works because R2 answers the browser's `Range` requests itself.

Every media row records its own `storage_provider`, so `local`, `blob` and `s3` files can live side by side. Rows that still say `blob` keep playing from Blob until they are migrated. The journal itself can stay on Blob (`JOURNAL_STORE=blob`). It is a small file. It is saved gzip-compressed (a raw SQLite file from older versions still loads), and a save that changes nothing is skipped, to keep Blob transfer low. `scripts/migrate-blob-to-r2.mjs` expects the raw file, so gunzip a downloaded `journal/app.db` first if you point it at the live journal.

R2 is free up to 10 GB-month of storage, 1 million writes and 10 million reads a month, with no egress fee. There is no hard spending cap on R2, so set a budget alert in Cloudflare.

### Environment (Vercel → Project → Settings → Environment Variables)

| Variable | Value |
| --- | --- |
| `MEDIA_STORAGE_PROVIDER` | `s3` |
| `MEDIA_STORAGE_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `MEDIA_STORAGE_BUCKET` | the bucket name, for example `bjj-journal-media` |
| `MEDIA_STORAGE_REGION` | `auto` (the default if empty) |
| `MEDIA_STORAGE_ACCESS_KEY_ID` | R2 API token access key ID (Object Read & Write, this bucket only) |
| `MEDIA_STORAGE_SECRET_ACCESS_KEY` | R2 API token secret access key |
| `MEDIA_SIGNED_URL_TTL_SECONDS` | optional, default `3600` |
| `MEDIA_STORAGE_FORCE_PATH_STYLE` | optional, leave empty |

Keep `BLOB_READ_WRITE_TOKEN` and `JOURNAL_STORE=blob` as they are. The journal still lives on Blob, and older rows still play from Blob until they are migrated.

### Bucket CORS

The browser talks to R2 directly, so the bucket must allow the site's origin. In Cloudflare go to R2 → the bucket → Settings → CORS Policy, and paste:

```json
[
  {
    "AllowedOrigins": ["https://bjj-journal-mu.vercel.app", "http://localhost:3000"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type", "Range"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Range", "Accept-Ranges"],
    "MaxAgeSeconds": 3600
  }
]
```

`PUT` is for uploads. `GET` with CORS lets the edit page read a video frame into a canvas to save it as the still. Add any custom domain to `AllowedOrigins`. Keep the bucket private. Do not turn on the public `r2.dev` URL.

### Moving existing files from Blob to R2

`scripts/migrate-blob-to-r2.mjs` copies every `videos/` and `images/` object from Blob to R2 under the same key. It checks each copy by size, then switches those rows to `storage_provider = 's3'` in the journal. It does a dry run unless you pass `--apply`. Blob files are left in place.

```bash
# .env.migrate (never commit it): BLOB_READ_WRITE_TOKEN plus the MEDIA_STORAGE_* values above
node --env-file=.env.migrate scripts/migrate-blob-to-r2.mjs           # dry run: lists what would move
node --env-file=.env.migrate scripts/migrate-blob-to-r2.mjs --apply   # copy, then update the journal
```

By default it updates the shared journal on Blob (`journal/app.db`) and saves a backup `.db` in the current folder first. It takes the same lock as the site, and it stops if the journal changed while files were copying. Run it when nobody is editing. Use `--db ./data/app.db` to update a local journal instead. Run it again any time: files already in R2 are skipped. Once the site plays everything from R2, you can empty the Blob `videos/` and `images/` folders.

Order: create the bucket and the CORS rule, run the dry run, set the Vercel variables and redeploy (new uploads go to R2), then run `--apply` for the older files.
