# Osobný web

A private website built with **Next.js (App Router) + React + TypeScript + Tailwind CSS**, with
Google Sheets as the CMS and password access read from the same sheet. Its first part is the
**family chronicle** (Rodinná kronika) at `/rodina`.

The shell (header, footer, homepage, password gate) follows [`DESIGN_SPECS.md`](DESIGN_SPECS.md);
the chronicle has its own paper-and-serif look (the `kr-*` tokens in `globals.css`).

## Rodinná kronika (`/rodina`)

A family tree built by hand from conversations with relatives: who told what, how sure we are,
photos and recordings from Google Drive, a timeline and a map of where everyone lived.

| Route                | What                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `/rodina`            | Tree: hourglass, ancestors, descendants or whole family; side panel; `+` to add relatives in edit mode              |
| `/rodina/ludia`      | Everyone, sortable, with a completeness bar                                                                         |
| `/rodina/osoba/[id]` | Profile: story, life path with sources and competing versions, photos, recordings, family, mini map, open questions |
| `/rodina/os`         | Lifespan lanes with history bands, events by decade                                                                 |
| `/rodina/mapa`       | Map with a year slider and Play; who lived, studied, worked where; routes between places                            |
| `/rodina/rozhovory`  | Interview mode: capture while you talk, confirm drafts into the chronicle afterwards                                |
| `/rodina/otazky`     | Open questions grouped by who could answer, plus automatically found gaps                                           |

### First run

1. Create an empty Google Spreadsheet, share it with the service account (`GOOGLE_SERVICE_ACCOUNT_EMAIL`)
   as **Editor**, and put its ID into `.env.local` as `GOOGLE_SHEET_ID = …`.
2. `npm run setup:sheet` creates all tabs, headers (row 3) and passwords (printed once; they live in
   the `keys` tab). Add `-- --seed` to fill in the invented sample family to play with.
3. For photos and recordings: create one Google Drive folder, share it with the same service account
   (Viewer is enough), and give the service account's Google Cloud project the **Google Drive API**
   (APIs & Services → Enable). Paste a file's Drive link in the chronicle; the site streams it
   through `/rodina/media/<id>` after checking the password, so files never need public sharing.
4. `npm run dev` → `/rodina`.

Without a spreadsheet: add `RODINA_DEMO = 1` to `.env.local` and `npm run dev` runs the chronicle on
the sample family from `src/lib/rodina/seed.json`, in memory; both passwords are `demo`.

### How it fits together

```
src/lib/rodina/
  schema.json        every tab and its columns (Slovak headers) — also read by scripts/setup-sheet.mjs
  schema.ts          types for the rows
  seed.json          the sample family
  store.ts           read all tabs in one call; write a row by ID; delete; changelog (server-only)
  graph.ts           rows → people with parents, partners, children, events, stays, gaps (browser-safe)
  fuzzyDate.ts       „~1938“, „1945 – 1952“, „pred 1950“ ↔ partial ISO dates + precision
  treeLayout.ts      generations, couples and lines of the tree
  drive.ts           Drive file metadata and streaming (server-only)
src/app/rodina/
  actions.ts         server actions: loadFamily (view key), saveChanges / checkDriveLink / searchPlaces (edit key)
  media/[id]/route.ts  the Drive proxy (view key from an httpOnly cookie)
  _lib/FamilyContext.tsx  loads the family once per visit, edit mode, save()
  _components/       TreeView, ProfileView, TimelineView, MapView, interviews, QuestionBoard, editors, fields, ui
```

- **Passwords:** `rodina-view` to see the chronicle, `rodina-edit` for „Upravovať“. Every server
  action checks them again; nothing about the family is in the page code.
- **Writes** go by row ID, only into the site's own columns, so you can add your own columns and
  sort the sheet by hand. Every change is logged to `changelog` (`[web] …`).
- **Dates** are stored as text (`1924-03-14`, `1924-03`, `1924`) plus `Presnosť`; the setup script
  formats the data rows as plain text so Sheets never turns them into date numbers.
- **Places** get coordinates from OpenStreetMap (Nominatim) when created on the site; the map uses
  free OpenFreeMap tiles (MapLibre), no API key.
- **Competing versions** of an event share a `Verzia` value; `Platná = áno` marks the chosen one.

## Getting started

```bash
npm install      # first time only
npm run dev      # start the dev server at http://localhost:3000
```

## Layout

```
DESIGN_SPECS.md                   design system (tokens, components, rules)
src/
  lib/site.ts                     the site's name and description
  lib/navigation.ts               every route: menu label + which password keys view / edit it
  lib/access/                     the password gate
    check.ts                      checks a password against the `keys` tab (server-only)
    actions.ts                    server action the prompt calls
    client.ts                     localStorage + useAccess() / useEditAccess() hooks
  lib/google-sheets/              shared, server-only Google Sheets access
    spreadsheet.ts                the site's spreadsheet ID, links to its tabs
    client.ts                     service-account auth, getValues(), updateValues(), appendValues()
    cells.ts                      header matching and cell helpers
  app/
    layout.tsx                    root layout: <html>, Georama, header, footer, noindex
    globals.css                   Tailwind entry point + design tokens (DESIGN_SPECS.md §11)
    page.tsx                      / — homepage
    not-found.tsx                 404
    robots.ts                     /robots.txt: disallow everything (internal web)
    _components/                  design-system primitives (Button, Section, AccessGate, …)
```

## Access: passwords from the sheet

Which route needs which key is set in one place, [`src/lib/navigation.ts`](src/lib/navigation.ts).
The homepage is public. A path not listed there is locked with `whole-web-view`, so a forgotten
entry hides a page rather than exposing it.

The passwords live in the **`keys`** tab. Rows 1–2 are free for instructions and **row 3 is the
header**: `Key | Value | Note`. A key's `Value` is its password; change it in the sheet and it
applies within a minute. Each route names two keys: `access` to see it (`whole-web-view`) and
`edit` to change what it shows (`whole-web-edit`). To add a key, add a row to the tab and its name
to `accessKeys` in `navigation.ts`.

How it works:

- On a locked page the browser asks for the password once. The server checks it against the sheet,
  and on success it is kept in `localStorage`. Later visits check the stored password with the
  server quietly, and the prompt comes back only if it stopped working.
- The layout only _hides_ locked pages in the browser. What is actually protected is sheet data:
  a server action or route handler that returns protected content must check the password itself
  (`hasAccess` from `src/lib/access/check.ts`). Text written into a page's code ships with it, so
  don't put anything secret there.
- Editable content is read-only until the edit password is entered, e.g. in the `EditUnlock`
  form (`useEditAccess` for the state). The server action that writes to the sheet must check the
  edit password on every change.
- Passwords are stored in plain text in the browser. That is enough for an internal web, not for
  sensitive data.

## Content: Google Sheets as the CMS

Everything is in one spreadsheet
([`src/lib/google-sheets/spreadsheet.ts`](src/lib/google-sheets/spreadsheet.ts)), shared with the
service account (**Viewer** to read, **Editor** if the site writes back). To feed a page from a new tab:

1. Read it server-side with `getValues(spreadsheetId(), ['tab!A1:Z500'])` from
   `src/lib/google-sheets/`.
2. Find columns by header with `columnFinder` and read cells with `cell` (`cells.ts`), so people
   can reorder and rename columns without breaking the site.
3. If the page is locked, return the data from a server action that checks `hasAccess` first.

## Environment

In `.env.local` for local development and in the Netlify site settings for deploys:

```
GOOGLE_SERVICE_ACCOUNT_EMAIL = …@….iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY = -----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----\n
GOOGLE_SHEET_ID = …            # the family spreadsheet
RODINA_DEMO = 1                # optional: sample family in memory, no spreadsheet
```

None of them is `NEXT_PUBLIC_`-prefixed, so none can end up in the browser bundle.

## Deployment

Netlify, via [`@netlify/plugin-nextjs`](https://github.com/opennextjs/opennextjs-netlify), which
maps the App Router's routes, server actions and static assets onto Netlify's own primitives.

## Scripts

```bash
npm run build      # production build (also runs eslint and tsc)
npm run start      # serve the production build
npm run lint       # eslint
npm run lint:fix   # eslint --fix
npm run typecheck  # tsc --noEmit
npm run prettier   # format
npm run setup:sheet  # create / complete the spreadsheet's tabs (add `-- --seed` for the sample family)
```
