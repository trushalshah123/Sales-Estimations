# SPEC — GrünERP Field App (POC)

Client: German landscaping, construction and winter maintenance company, 7 field service teams, own web ERP **GrünERP** with an existing **OpenAI integration**.
Goal: mobile employee app that digitizes daily operations; GrünERP stays the central source of business data.
POC = clickable demo with mocked integrations (GrünERP, OpenAI, push, speech, translation, maps hand-off). Mobile app is shown as a responsive mobile web view. UI language: English only (DE/RU shown only as translation output).

## Roles and demo logins (password for all: `demo1234`)
| Role | Login | Surface |
|---|---|---|
| Field Employee | employee@gruen-demo.de (Lukas Becker, Team 1) | Mobile app `/app` |
| Team Leader | teamleader@gruen-demo.de (Anna Schulz, leads Team 1) | Mobile app `/app` |
| Office Staff | office@gruen-demo.de (Petra Wagner) | GrünERP web `/office` |
| Operational Manager | manager@gruen-demo.de (Markus Hoffmann) | GrünERP web `/manager` |
| Administrator | admin@gruen-demo.de (Sven Krüger) | GrünERP web `/admin` |
A Russian-speaking employee (Dmitri Ivanov, language RU) exists to show automatic translation.

## Screens (main flows only)
**Field Employee (mobile, bottom nav: Today · Jobs · Time · Assistant · Messages)**
1. Today — dashboard: today's jobs, clock status, working time today/week, notifications, assigned vehicle and equipment.
2. Jobs — daily/weekly schedule; Job detail: customer address + "Navigate", service positions with planned hours/quantities, customer requirements, project description, special instructions, site photographs, construction drawings, documents; changed-job banner.
3. Time — clock in/out by time type, linked to job + service position; today's entries; request manual correction; week overview (planned vs actual); vacation/absence request.
4. Work report — per job: completed services and quantities per service position, material consumption, machinery usage, waste quantities and disposal documentation, before/after photos, videos, voice notes (voice → transcript), comments, incomplete work, reasons for delays, site conditions, project progress. Employee saves draft; Team Leader submits with customer signature.
5. Report a problem / request — material request, defective machinery / missing tool / damaged equipment, additional work (photos + measurements).
6. Assistant — text and voice (mock speech-to-text) with the brief's example commands; answers from authorized data; actions (material request, office task, work report draft, change-order request, machinery problem) are proposed and need user confirmation.
7. Messages — project / team threads with office, urgent messages, read confirmations, "Translate" (EN/DE/RU).

**Team Leader (mobile)** — everything above, plus:
- Morning checklist (Today card + `/app/checklist`): auto-generated from today's jobs; confirm each item Available/Missing; Missing ⇒ office task + notification.
- Team time: start/stop/break for the whole team in one action.
- Submit work report with customer signature; additional work ⇒ change-order request, show approval status, record customer approval (signature).
- Quality control checklist, report defect/complaint/unfinished work, final project acceptance with customer signature.

**Office Staff (GrünERP web, sidebar)**
1. Inbox dashboard — counts + latest: submitted work reports, time corrections, material requests, missing-item tasks, change orders, unread messages.
2. Work reports — list/filter; detail: correct lines, approve (⇒ PDF + transferred to ERP project) or return with comment.
3. Time approvals — correction requests (approve/reject), team time sheets for the week; audit log per entry.
4. Requests & tasks — material requests (⇒ ERP purchase request), missing items, machinery defects; set status.
5. Change orders — additional work list; prepare request (hours/material), send to customer (mock email), record customer approval/rejection; link ERP quotation.
6. Messages — threads, new message to employee/team/project, urgent flag, read confirmations.

**Operational Manager (GrünERP web)**
1. Dashboard — planned vs actual hours per project, overrun alerts, today's teams status, open issues.
2. Loading checklists — prepare/adjust checklist items per project (category, item, qty).
3. Material & equipment — project material/equipment requirements for upcoming projects, equipment availability and defects.
4. Projects — progress per service position (completed / remaining quantities), quality checks, defects, complaints, follow-up work, acceptance status.
5. Approvals — absence requests, change orders (internal approval), time corrections (shared with office).

**Administrator (GrünERP web)**
1. Employees & teams (synced from GrünERP — read-only roles/permissions, language, location consent).
2. AI settings & usage — monthly budget, allowed AI actions, AI interaction log (traceable).
3. Audit log — all changes to working hours and AI-generated actions.
4. Integrations — GrünERP/OpenAI/push sync log, "Run sync" (mock), location tracking setting.

## Core flows (must click end to end)
F1 Day plan: Office plans in ERP (seeded) ⇒ employee sees today's jobs ⇒ navigate.
F2 Morning checklist: Team Leader confirms items; one Missing ⇒ office task appears in Office inbox + Manager notification.
F3 Time: Team Leader starts team time (Loading ⇒ Travel ⇒ Work on position) ⇒ employee requests correction ⇒ Office approves ⇒ audit log entry.
F4 Work report: employee drafts (voice note ⇒ transcript), Team Leader submits with signature ⇒ Office returns once / approves ⇒ PDF + "transferred to GrünERP" ⇒ project progress updates.
F5 Additional work: Team Leader reports with photo + measurements ⇒ Office prepares change-order request ⇒ customer approval recorded ⇒ status "Customer approved" visible in app.
F6 Material: employee requests material ⇒ Office converts to ERP purchase request ⇒ status visible in app.
F7 Assistant: "What is my next assignment?", "What tools do we need today?", "Report that we need additional materials" (proposes request ⇒ confirm) ⇒ logged in AI log.
F8 Messages: Office sends urgent schedule change to Team 1 ⇒ app notification ⇒ read confirmation visible to office; Translate to Russian.
F9 Planned vs actual: Manager sees project with hours likely to exceed plan (alert).

## Business rules
- GrünERP is the source of customers, projects, employees, teams, materials; the POC stores a synced copy (mock ERP gateway logs every write-back).
- Hours are assigned to project + service position; productive types: WORK; non-productive: PREPARATION, LOADING, TRAVEL, BREAK, DISPOSAL_TRIP, MATERIAL_COLLECTION.
- Any change to recorded working hours goes through a correction (or office edit) and writes an AuditLog entry (before/after, actor, source).
- Overrun alert when actual + remaining scheduled hours > 90% → "likely to exceed" (≥100% "exceeded") of planned hours.
- Additional work is never treated as approved until status = CUSTOMER_APPROVED (customer name + signature + time recorded).
- AI never invents hours, quantities, material consumption or customer approvals: AI answers only from DB data; any AI action is a *proposal* the user confirms; all logged in AiInteraction + AuditLog (source AI).
- Work report: DRAFT ⇒ SUBMITTED (signature required) ⇒ RETURNED | APPROVED. Approved ⇒ quantities added to service positions, PDF generated, ERP transfer logged.
- Missing checklist item ⇒ Task(type MISSING_ITEM) for office + notification to manager.
- Field roles see only their team's jobs/projects; office/manager/admin see all.
- Location: stored on clock-in only if the user's location consent is on (mock coordinates).

## Terminology (use exactly)
GrünERP · Field Employee · Team Leader · Office Staff · Operational Manager · Administrator · job / assignment · daily work schedule · service position · planned working hours · loading checklist · work report · additional work · change-order request · customer approval · customer signature · material request · disposal trip · material collection trip · planned-versus-actual · quality control checklist · final project acceptance · read confirmation · Assistant (existing GrünERP AI).

## Design
Domain: outdoor landscaping/construction. Palette: forest green `#1F4D3A` (primary), moss `#6B8F3A`, sand `#F6F3EC` background, signal orange `#E07A1F` (warnings/urgent), charcoal `#1E2421`. Large touch targets (≥44px) and high contrast in the mobile app (gloves, sunlight). Wordmark "GrünERP Field" with leaf icon (no logo in brief).
