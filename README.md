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

See [SETUP.md](SETUP.md) for the database, uploads, roles, and what is intentionally not connected (cloud video storage and email).

The first database can include a labeled example library so the calendar and systems are understandable. Remove it from Admin → Data when you want only your own notes.
