# GrünERP Field — employee app POC

Clickable proof of concept of the mobile employee app for a landscaping, construction and winter maintenance company with seven field service teams, connected to its ERP **GrünERP**.

- **POC** = clickable demo with mocked integrations (GrünERP, the existing OpenAI integration, speech-to-text, translation, push notifications, maps hand-off). The mobile app is shown as a responsive mobile web view.
- Specification: [SPEC.md](SPEC.md) · API: [API_CONTRACT.md](API_CONTRACT.md) (includes the numbered assumptions) · Status: [PROGRESS.md](PROGRESS.md)

## Stack

| Part | Folder | Tech | Port |
|---|---|---|---|
| API | `mobile_app-backend/` | NestJS 12, Prisma 7, PostgreSQL 17 | 9002 (`/api`) |
| Web (mobile app + GrünERP web) | `mobile_app-web/` | Next.js 16 App Router, TypeScript, Tailwind v4, shadcn/ui | 9003 |
| Database | Docker | `postgres:17-alpine` | 9004 |

## Run locally

Requirements: Docker Desktop running, Node 24, pnpm.

```bash
pnpm install
cp mobile_app-backend/.env.example mobile_app-backend/.env
cp mobile_app-web/.env.example mobile_app-web/.env.local
pnpm db:up && pnpm prisma:seed      # start Postgres, migrate, load demo data
pnpm dev:api                        # terminal 1 → http://localhost:9002/api
pnpm dev:web                        # terminal 2 → http://localhost:9003
```

Open http://localhost:9003 and click a demo login (password `demo1234` for all):

| Role | Login | Opens |
|---|---|---|
| Field Employee | employee@gruen-demo.de | mobile app `/app` |
| Team Leader | teamleader@gruen-demo.de | mobile app `/app` |
| Office Staff | office@gruen-demo.de | GrünERP web `/office` |
| Operational Manager | manager@gruen-demo.de | GrünERP web `/manager` |
| Administrator | admin@gruen-demo.de | GrünERP web `/admin` |

Tip: open the mobile app and the office in two browser windows (or one normal + one private window) to see multi-user flows live.

## Demo data

The seed creates 7 teams, ~25 employees, 12 projects around Bielefeld, jobs from 10 days ago to 7 days ahead, time entries, work reports, material requests, additional work, messages and AI history. Dates are relative: the API shifts all demo dates on start-up (`DEMO_CLOCK=true`) so the seeded "today" is always the real today. To start fresh: `pnpm prisma:seed`.

## Hosted demo

- Walkthrough video: https://trushalshah123.github.io/Sales-Estimations/mobile_app/video/
- User guide: https://trushalshah123.github.io/Sales-Estimations/mobile_app/user-guide/
  (GitHub Pages from the `gh-pages` branch; republish with `bash deploy/docs-site/publish-gh-pages.sh`)

Working POC (not deployed yet): Render Blueprint in [`render.yaml`](render.yaml), Frankfurt:

- Working POC: Postgres + API + web. Migrations run on every start; the demo data is seeded only when the database is empty.
- Walkthrough video (`/video/`) and user guide (`/user-guide/`): free static site built by [`deploy/docs-site/build.sh`](deploy/docs-site/build.sh).
- Setup steps, including every manual account step: [`DEPLOY.md`](DEPLOY.md).

## Mocked integrations (swap points)

All external systems sit behind interfaces in `mobile_app-backend/src/core/integrations/index.ts` and are bound in `src/core/core.module.ts`:

| Token | Mock | Production replacement |
|---|---|---|
| `ERP_GATEWAY` | logs write-backs (work reports, purchase requests, change-order requests, tasks, sync) | GrünERP REST API |
| `AI_PROVIDER` | deterministic intent engine answering from DB data | existing GrünERP OpenAI integration |
| `SPEECH_TO_TEXT` | returns a sample transcript | OpenAI speech-to-text via GrünERP |
| `TRANSLATOR` | phrase substitution + language tag | OpenAI translation via GrünERP |
| `PUSH_PROVIDER` | in-app notification + log | Firebase Cloud Messaging / APNs |

Every mock call is visible in **Administrator → Integrations**.

## Useful scripts

`pnpm typecheck` · `pnpm lint` · `pnpm build` · `pnpm db:reset` (drop + migrate) · `pnpm db:down`.
