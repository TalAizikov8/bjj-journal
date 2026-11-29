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

Anyone can read the example journal at https://bjj-journal-mu.vercel.app. The source is at https://github.com/TalAizikov8/bjj-journal. Saves on that site — techniques, classes, sign-in and videos — stay in a private Vercel Blob store. The free allowance is 1 GB for the journal and the videos together. Notes you add on this computer stay in `data/`. [SETUP.md](SETUP.md) explains the setup, and what is intentionally not connected (S3 and email).

The first database can include a labeled example library so the calendar and systems are understandable. Remove it from Admin → Data when you want only your own notes.
