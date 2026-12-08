# Deploying the client demo

## Live now: video and user guide on GitHub Pages (free)

| What | URL |
|---|---|
| Overview | https://trushalshah123.github.io/Sales-Estimations/mobile_app/ |
| Walkthrough video | https://trushalshah123.github.io/Sales-Estimations/mobile_app/video/ |
| User guide | https://trushalshah123.github.io/Sales-Estimations/mobile_app/user-guide/ |

- Served from the `gh-pages` branch, folder `mobile_app/` (other projects can add their own folders).
- No password; not listed in search engines (`noindex`). GitHub Pages on a free account needs the repo to be public.
- Update after changing `docs/`: `bash deploy/docs-site/publish-gh-pages.sh` (builds and pushes `gh-pages`; Pages redeploys in about a minute).

## Later: working POC on Render

The Render Blueprint below is ready but not deployed yet (paid starter plans, about $20 / month;
a free variant is possible with trade-offs). It also defines a docs site, which is not needed while
GitHub Pages serves the docs: remove `mobile-app-demo-docs` from `render.yaml` before applying, or keep it as a backup.

Everything runs on Render from one Blueprint, [`render.yaml`](render.yaml), on demo data only.

| What | Render service | URL (expected) |
|---|---|---|
| Working POC | `mobile-app-demo-web` (+ `mobile-app-demo-api`, `mobile-app-demo-db`) | https://mobile-app-demo-web.onrender.com |
| Walkthrough video | `mobile-app-demo-docs` (static site) | https://mobile-app-demo-docs.onrender.com/video/ |
| User guide | `mobile-app-demo-docs` (static site) | https://mobile-app-demo-docs.onrender.com/user-guide/ |

`https://mobile-app-demo-docs.onrender.com/` is an overview page that links all three.

Nothing in the repo holds a real key. Render generates `JWT_SECRET` and the database password itself.

The video and user guide pages have no password (Render static sites cannot ask for one).
They are not listed in search engines (`noindex`), but anyone with the link can open them.

---

## 1. GitHub

1. Make the repo private: GitHub → `trushalshah123/Sales-Estimations` → Settings → General →
   Danger Zone → Change visibility → Private.
2. The project lives on the **`mobile_app`** branch. `main` is only an index.

## 2. Render

1. Sign up at https://render.com with the GitHub account `trushalshah123` (or sign in).
2. When Render asks for GitHub access, allow it for the repo `Sales-Estimations` only.
3. Render dashboard → **New** → **Blueprint** → pick `Sales-Estimations`, branch **`mobile_app`**.
   Render reads `render.yaml` and lists four resources:

   | Resource | Plan | Approx. cost |
   |---|---|---|
   | `mobile-app-demo-db` (Postgres 17) | basic-256mb | about $6 / month |
   | `mobile-app-demo-api` (NestJS) + 1 GB disk | starter | about $7 / month + $0.25 |
   | `mobile-app-demo-web` (Next.js) | starter | about $7 / month |
   | `mobile-app-demo-docs` (video + user guide) | static site | free |

   Check the prices on the screen; Render shows the current ones. Add a payment method when asked.
4. Click **Apply**. The first deploy takes about 5–8 minutes. The API log should show
   `Applying migration`, `Database is empty: seeding demo data`, `Seed complete`.
5. Check the addresses Render gave the services (top of each service page).
   - If they match the table above: nothing to do.
   - If Render added a suffix (the name was taken):
     1. API service → Environment → `WEB_ORIGIN` = the web address, e.g. `https://mobile-app-demo-web-abcd.onrender.com` → Save and deploy.
     2. Web service → Environment → `NEXT_PUBLIC_API_URL` = the API address + `/api` → Save, rebuild and deploy.
     3. If the web address changed, update the "Open the demo app" link in `deploy/docs-site/index.html`
        and push; the docs site redeploys by itself.
6. Check:
   - Web address → sign in as `office@gruen-demo.de` / `demo1234` → dashboard opens.
     Other users: `employee@`, `teamleader@`, `manager@`, `admin@gruen-demo.de`, same password.
   - Docs address `/video/` → video plays, CC button shows English subtitles.
   - Docs address `/user-guide/` → guide opens with screenshots.
7. Send the client the three URLs and the demo logins.

Cheaper option: set the API and web to `plan: free` and remove the `disk:` block. Then they sleep
after 15 minutes idle (about a minute to wake), and uploaded photos, signatures and report PDFs
disappear on every restart, so seeded pictures break too. Free Postgres is deleted after 30 days.
Not recommended for a client demo.

## Updating

- Push to the `mobile_app` branch: Render redeploys only the services whose files changed
  (`buildFilter` in `render.yaml`). Changes in `docs/` only rebuild the docs site.

## Resetting the demo data

API service → Environment → `FORCE_SEED` = `true` → Save and deploy. After the deploy is live,
set it back to `false` (otherwise every restart wipes the data again).
