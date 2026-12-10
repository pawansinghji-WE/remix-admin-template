# Bloom PowerBid: MVP portal

A private, Bloom-owned bidding portal for owners, GCs and EPCs, built from the *Bloom PowerBid: Project Bidding Portal* deck. It lives in this Remix app under `/` (landing and demo sign-in) and `/portal`.

## Run it

```sh
npm install
npm run dev          # http://localhost:5173
```

You don't need Supabase or any environment variables. On first run, demo data is written to `./.data/powerbid.json`, and uploaded files go to `./.data/uploads/`. To restore the demo data, sign in as the Bloom admin and click **Reset demo data** in the sidebar.

## Deploy a shareable demo on Netlify

1. In Netlify, go to **Add new project → Import an existing project → GitHub** and choose this repository.
2. Set **Branch to deploy** to the branch that contains PowerBid. Leave the build settings alone: `netlify.toml` already sets them (`npm run build`, publish folder `build/client`).
3. Under **Environment variables**, add `SESSION_SECRET` with any long random string. This signs the sign-in cookie. You don't need Supabase.
4. Click **Deploy**. Your demo link is the `https://<name>.netlify.app` URL.

On Netlify, the portal stores its data in the server function's temporary folder, and a banner tells visitors that changes are temporary. Keep in mind:

- **Data resets.** It returns to the demo data whenever Netlify recycles the function: after a period of no traffic, and on every new deploy.
- **Instances don't share data.** Under heavier traffic Netlify can run more than one copy of the function, and each copy has its own data. Someone could then see a project or upload disappear between clicks. For a few people clicking through a demo this is rarely noticeable.

Both problems go away once storage moves to a real database (see *Before production*).

## What the MVP covers (mapped to the deck)

| Deck requirement | Where it is in the portal |
| --- | --- |
| Owners submit a project; Bloom sends the RFP to multiple vetted GCs/EPCs | **Submit a project** → Bloom admin opens **Bidders** and clicks **Send private RFP** |
| Private / invite-only, project NDA | Bidders see only the projects they are invited to (anything else returns 404). Documents and the bid form stay locked until the bidder accepts the project NDA, and each acceptance is recorded with a timestamp. |
| Customizable per project | The admin can edit each project's bid form (SOV line items) and NDA text until the first bid arrives |
| Docs → bid → leveling → award | **Documents** (upload/download) → **Submit bid** (SOV pricing, schedule, exclusions) → **Bid leveling** (line-by-line comparison, low/high highlighting, variance vs. median, historical benchmark) → **Award** |
| Bloom-Led vs. Supply & Consult | Bloom-Led: only certified installers with a signed MSA can be invited, and Bloom awards. S&C: any vetted GC can be invited, and the customer picks the winner (or Bloom records the award for them). |
| Cross-project SOV pricing by AHJ | **Pricing analytics**: $/W by AHJ (range of all bids plus the awarded average), and $/kW per SOV line by AHJ |
| Data ownership / full export | CSV export of every bid line and every project, plus `/portal/export/powerbid.json` for the whole database |
| Every bid captured, even when the customer awards | Non-winning bids are kept and feed the analytics and leveling benchmarks |
| Audit trail | An **Activity** tab on each project |
| Redlines | Not built (the deck puts this in a later phase) |

## Demo walkthrough (about 5 minutes)

1. Sign in as **Elena Novak** (owner) and submit a project. Attach a PDF.
2. Switch to **Jordan Reyes** (Bloom admin) using the "view as" menu in the top bar. Open the project, adjust the bid form if needed, then go to **Bidders** → **Send private RFP**.
3. Switch to **Dana Whitfield** (GC). Open the invitation, accept the NDA, price the SOV and submit. Repeat as **Luis Moreno**.
4. Switch back to Jordan. On the project overview, click **Close bidding & level**, then use **Bid leveling** → **Award project**.
5. Open **Pricing analytics** to see the new bids in the AHJ figures.

Seeded projects show the other stages. *Northwind SJC-03* is in leveling with 3 bids. *Summit Health – Bethesda Tower* is an S&C project out to bid. *Harbor Logistics – Fremont Last-Mile Hub* is waiting for Bloom review.

## Code map

```
app/powerbid/
  types.ts            data model (orgs, users, projects, invites, bids, documents, activity)
  db.server.ts        JSON-file persistence — the only module that touches storage
  seed.ts             demo data + default SOV template
  access.ts           permission rules (invite-only, NDA gate, who can award)
  auth.server.ts      demo persona sign-in (cookie session)
  analytics.server.ts $/kW normalization, AHJ rollups, leveling benchmark
  uploads.server.ts   multipart parsing + document storage
app/routes/
  _index.tsx                      landing + demo sign-in
  portal.tsx                      app shell (sidebar, persona switcher)
  portal.projects.*.tsx           list, new, and project tabs
  portal.contractors.tsx          vetted directory (vetted / certified / MSA flags)
  portal.analytics.tsx            pricing analytics
  portal.export.$file.tsx         CSV / JSON export
  portal.documents.$docId.tsx     access-checked document download
```

## Before production

These are the gaps between this MVP and a deployable system. They line up with the deck's next steps (IT security review, choosing internal or external build resources).

- **Authentication.** Replace the persona picker in `auth.server.ts` with SSO for Bloom staff and invited accounts (magic link or passwordless) for owners and bidders.
- **Database and file storage.** Swap `db.server.ts` for Postgres (the template already includes Supabase) and `uploads.server.ts` for object storage (for example Supabase Storage or Netlify Blobs). Until then, a Netlify deploy keeps its data in temporary storage, which resets.
- **Notifications.** Email bidders when they are invited, when documents change, and when bidding closes.
- **Bid security.** Keep bids sealed until the due date if Bloom's process requires it, add a server-side cutoff at the due date, and add per-document access logs.
- **Legal.** Get the "Bloom PowerBid" name cleared, and replace the placeholder NDA text with Legal's language.
