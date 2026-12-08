# PROGRESS — mobile_app (GrünERP Field Service & Employee App)

## Done
- Step 1 Proposal: `Mobile_App_Proposal.docx` (from `Proposal_format.docx`, template untouched). Build scripts in `.work/` (diagram.py → figure PNG via Playwright, build_proposal.py).

- Step 1 approved.
- Step 2 Estimation: `Mobile_App_Estimation.xlsx` in EXACT template format (user request): single sheet, # | Task | Hours (AI/Claude-assisted), Total, Timeline. Script `.work/build_estimation_simple.py`. Cells = ROUND(AVERAGE(min,max)*factor); QA 20%, PM 10%, Buffer 15% rows. Total 2,454 h, 14 to 16 weeks. 0 errors (Excel). Traditional equivalent ~3,944 h / 24–26 weeks (not in sheet).

- Step 2 approved.
- Step 3 (POC) foundation: git repo, ports API 9002 / web 9003 / Postgres 9004 (9000-9001 used by another local project), SPEC.md, API_CONTRACT.md, Prisma schema + init migration, backend core (auth, audit, notifier, numbers, hours/overrun, DemoClock date shift, mocked integrations), web foundation (theme, shells, login, lib). Commit d9a7a43.
- Step 3 POC complete: all modules and role screens (9641ea6); click-through of main flows F2–F8 verified in the database, AI settings fix, implementation assumptions 17–33 in API_CONTRACT.md (8016146). Approved.
- Step 4 User guide: `docs/user-guide/index.html`, single self-contained file, by role, 37 real screenshots (bd05f60). Approved.
- Step 5 Walkthrough video: `docs/video/` MP4 5:55 1080p, voice-over, SRT, narration script (76c7e6d). Approved.
- GitHub: https://github.com/trushalshah123/Sales-Estimations, project on branch `mobile_app`, `main` is a README index. Repo is public at the moment (brief asks for private: manual step for the owner).
- Step 6 deploy files (84591f1): `render.yaml` (Postgres + API with 1 GB disk + web, Frankfurt, branch mobile_app), `scripts/render-start.sh` (migrate, seed only when empty, FORCE_SEED to reset), absolute UPLOAD_DIR support, docs static site on Render (`deploy/docs-site/`, video page, user guide, overview page; AWS dropped at the owner's request, so no password on the docs), WebVTT subtitles, DEPLOY.md. Verified locally: first-deploy start on an empty DB (migrate + seed + uploads served + login), second start skips seed, Render build commands on a clean clone, web start, docs site build, YAML parses.

- Video and user guide live on GitHub Pages (gh-pages branch, folder mobile_app/): https://trushalshah123.github.io/Sales-Estimations/mobile_app/video/ and /user-guide/. Checked in a browser: video plays (5:56, 73 subtitle cues), all 37 guide screenshots load. Repo made public by the owner so Pages works on the free plan.

## In progress
- Working POC hosting: postponed by the owner ("POC we will check later"). Options: Render (render.yaml ready, paid or free variant), GitHub Codespaces, Cloudflare tunnel.

## Reference — estimate inputs (done, kept for consistency)
- Timeline: AI-assisted 14–16 weeks; traditional 24–26 weeks. Team 10 people (PM 0.5, BA, UI/UX, Tech Lead, Backend Node, GrünERP/AI dev, 2× React Native, QA, DevOps part-time).
- Draft tasks, traditional min/max hours → AI factor:
  1 BA/Discovery (GrünERP + OpenAI review, API mapping) 100/140 ×0.85
  2 Application Graphics (UI/UX DE/EN/RU, phone+tablet) 140/180 ×0.8
  3 Integration layer & API (ERP auth, employees/teams/permissions, projects, jobs, inventory, purchasing, change orders) 300/400 ×0.6
  4 Offline store, sync, conflict handling 140/200 ×0.7
  5 Employee & team mgmt (dashboard, schedules, working time overview, vacation/absence, vehicles) 120/160 ×0.55
  6 Daily work planning + morning loading checklists 140/190 ×0.55
  7 Digital time tracking (types, team, approvals, audit log, plan vs actual, alerts) 150/210 ×0.55
  8 Digital work reports (media, voice, signature, PDF, ERP transfer) 160/220 ×0.55
  9 Material & equipment mgmt 100/140 ×0.55
  10 Additional work & change orders 80/120 ×0.55
  11 Project progress & quality control 100/140 ×0.55
  12 AI-assisted app (extend existing OpenAI: STT, TTS, translation, structured reports, ERP tasks, guardrails) 180/240 ×0.65
  13 Communication & notifications 100/140 ×0.55
  14 GrünERP office extensions (review/approval, checklist & material prep screens) 140/200 ×0.55
  15 Multilingual DE/EN/RU, GDPR location tracking, security 70/100 ×0.6
  16 Automated testing 80/120 ×0.5
  17 Server architecture setup & config 40/56 ×0.8
  18 Server deployment, backup & recovery 30/40 ×0.8
  19 App Store / Play Store release 16/24 ×1.0
  20 Technical documentation & handover 30/40 ×0.5
  → dev avg 2638 h trad / ~1618 h AI; +QA 20% +PM 10% +buffer 15% ⇒ ~3944 h trad / ~2419 h AI.
- Then steps 3–6 per brief prompt (slug `mobile_app`: folders `mobile_app-backend/`, `mobile_app-web/`).
