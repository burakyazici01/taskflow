# TaskFlow

A drag-and-drop Kanban board. Create cards, edit them, and move them between columns; everything is stored in a [Supabase](https://supabase.com) (Postgres) database.

![TaskFlow light mode](docs/screenshot-light.png)
![TaskFlow dark mode](docs/screenshot-dark.png)

**Built with:** [Next.js 16](https://nextjs.org) (App Router) · React 19 · TypeScript · Tailwind CSS 4 · [dnd-kit](https://dndkit.com) · Supabase

## Features

- Three columns (To do / In progress / Done) with a card counter on each
- Drag cards inside a column to reorder them, or into another column, including an empty one
- Touch support (long-press to drag) and mouse support
- Add a card by typing a title and pressing Enter
- Edit a card's title and description, or delete it, from a modal
- Dark mode toggle
- Visible error banner if a database request fails

## Getting started

### 1. Prerequisites

- Node.js 20 or later
- A free Supabase project ([create one](https://supabase.com/dashboard))

### 2. Set up the database

Open **SQL Editor** in the Supabase dashboard and run [`supabase/schema.sql`](supabase/schema.sql). It creates the `columns` and `cards` tables, inserts three default columns and enables Row Level Security with policies for the public (anon) key.

### 3. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in the two values from **Project Settings → API** in Supabase:

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, e.g. `https://xxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The `anon` public key |

### 4. Install and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Other scripts

| Command | What it does |
|---|---|
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Data model

```
columns                         cards
-------                         -----
id        uuid (pk)             id           uuid (pk)
title     text                  title        text
position  integer               description  text (nullable)
                                column_id    uuid -> columns.id (on delete cascade)
                                position     integer
                                created_at   timestamptz
```

`position` is a plain integer (0, 1, 2, …) per column. After every drop the affected columns are renumbered and only the cards whose column or position changed are written back.

## Project structure

```
app/
  page.tsx            Board page: data loading, CRUD, drag-and-drop logic
  layout.tsx          Root layout and metadata
components/
  BoardColumn.tsx     One column (droppable area + sortable card list + add input)
  TaskCard.tsx        One card (drag handle + edit modal)
lib/supabase.ts       Supabase client (validates the environment variables)
supabase/schema.sql   Database schema, default columns and RLS policies
```

## Deploying

The easiest option is [Vercel](https://vercel.com/new): import the repository and add the two `NEXT_PUBLIC_SUPABASE_*` variables in **Project Settings → Environment Variables**.

## Security note

The app has no login. The Row Level Security policies in `schema.sql` allow anyone who has your site URL and anon key to read and edit the board. That is fine for a personal demo, but add [Supabase Auth](https://supabase.com/docs/guides/auth) and per-user policies before storing anything private.

## Troubleshooting

- **"Missing Supabase configuration"**: `.env.local` is missing or the variable names are wrong. Restart `npm run dev` after editing it.
- **Board is empty / "relation does not exist"**: run `supabase/schema.sql`.
- **"permission denied" or "new row violates row-level security policy"**: the RLS policies from `schema.sql` are missing.
- **Page never loads data and requests fail (`ERR_NAME_NOT_RESOLVED`)**: the Supabase project URL no longer exists. Free projects are paused after a week of inactivity and can be restored from the dashboard; a deleted project must be recreated and the new URL and key put into `.env.local`.
