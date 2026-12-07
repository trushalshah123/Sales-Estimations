# API CONTRACT — GrünERP Field App POC

Base URL `http://localhost:9002/api` (env `NEXT_PUBLIC_API_URL`). Web `http://localhost:9003`. Postgres `localhost:9004`.
Auth: `Authorization: Bearer <jwt>` (from `/auth/login`). All routes need a token unless marked **public**.
Conventions: JSON; Prisma `Decimal` serialised as `number` (global interceptor); timestamps ISO strings; date-only fields `"YYYY-MM-DD"`; durations in **minutes**; hours as decimal numbers. Lists are plain arrays (no paging). Errors: Nest default `{ statusCode, message }`; 403 for wrong role, 404 unknown id, 400 validation (zod via `StandardSchemaValidationPipe`).
Role codes: `FIELD_EMPLOYEE | TEAM_LEADER | OFFICE_STAFF | OPERATIONAL_MANAGER | ADMINISTRATOR`. FIELD = employee + team leader. BACKOFFICE = office + manager + admin.
Scoping: FIELD users only see their own team's jobs, projects, checklists, threads and their own time/absences (team leader: whole team's time). BACKOFFICE sees all.
Enum values are exactly those in `mobile_app-backend/prisma/schema.prisma`.

## Shared shapes (TypeScript, used by web `src/lib/types.ts`)
```ts
type Ref = { id: string; name: string };
type TeamRef = { id: string; name: string; code: string; color: string };
type ProjectRef = { id: string; name: string; erpNumber: string };
type Me = { id: string; name: string; email: string; role: Role; language: 'EN'|'DE'|'RU'; phone: string|null;
  locationConsent: boolean; team: (TeamRef & { leaderId: string|null }) | null; surface: 'app'|'office'|'manager'|'admin' };
type Attachment = { id: string; kind: AttachmentKind; name: string; url: string; mime: string; createdAt: string };
type PositionPlan = { servicePositionId: string; posNo: string; title: string; unit: string; plannedQty: number; plannedHours: number };
type JobSummary = { id: string; date: string; startTime: string; plannedHours: number; status: JobStatus;
  changedAt: string|null; changeNote: string|null; team: TeamRef;
  project: ProjectRef & { address: string; city: string; lat: number; lng: number };
  customer: { name: string }; positions: PositionPlan[]; reportId: string|null; reportStatus: ReportStatus|null };
type AuditLogDto = { id: string; entity: string; entityId: string; action: string; before: any; after: any;
  source: 'USER'|'AI'|'SYSTEM'; createdAt: string; actor: (Ref & { role: Role }) | null };
type Overrun = 'OK'|'LIKELY'|'EXCEEDED';
```

## Core (built by main session — do not change)
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /auth/login **public** | `{email,password}` | `{token, user: Me}` |
| GET | /auth/me | – | `Me` |
| GET | /auth/demo-accounts **public** | – | `[{role,name,email,password,surface}]` |
| POST | /files | multipart `file` | `{url,name,mime}` (url like `/uploads/<file>`; full URL = API origin + url) |
| GET | /health **public** | – | `{ok, serverTime}` |

Core services available to modules (`src/core`): `PrismaService`, `AuditService.log({actorId,entity,entityId,action,before,after,source})`, `Notifier.notify(userIds, {kind,title,body,link,urgent})` / `notifyRole(role, …)` / `notifyTeam(teamId, …)` (writes Notification + mock push log), `NumberService.next(prefix)` (`WR-2026-0001`, `MR-…`, `CO-…`), `HoursService.projectHours(projectId)` → `{plannedHours, actualHours, scheduledRemainingHours, forecastHours, percent, status: Overrun}`, `Scope` helpers (`isField(user)`, `teamIdOf(user)`, `assertTeamAccess(user, teamId)`), date helpers (`today()`, `toDateOnly()`, `dayRange()`), integrations (`ERP_GATEWAY`, `AI_PROVIDER`, `SPEECH_TO_TEXT`, `TRANSLATOR`, `PUSH_PROVIDER`), `@CurrentUser()`, `@Roles(...)`, `@Public()`.

## M1 Field operations — jobs, projects, checklists, tasks, materials & equipment
| Method | Path | Roles | Body / query | Returns |
|---|---|---|---|---|
| GET | /jobs | all | `?from&to&teamId` (FIELD forced to own team) | `JobSummary[]` sorted date, startTime |
| GET | /jobs/today | FIELD | – | `JobSummary[]` |
| GET | /jobs/:id | all (scoped) | – | `JobDetail` = JobSummary + `{customerRequirements, specialInstructions, navigationUrl, project:{…,description,status,plannedHours,actualHours,overrun}, customer:{name,contactName,phone,email}, attachments: Attachment[] (project+job), additionalWork:[{id,number,status,category}]}` |
| PATCH | /jobs/:id/status | FIELD | `{status}` | `JobSummary` |
| GET | /me/resources | FIELD | – | `{vehicles:[{id,plate,name,type}], equipment:[{id,name,kind,status,serial}]}` (own team) |
| GET | /projects | all (scoped) | `?status` | `ProjectSummary[]` = `{id,erpNumber,name,customerName,city,status,startDate,endDate,plannedHours,actualHours,progressPercent,openIssues,overrun}` |
| GET | /projects/:id | all (scoped) | – | `ProjectDetail` = summary + `{description,address,customer:{name,contactName,phone,email}, positions:[{id,posNo,title,unit,plannedQty,completedQty,remainingQty,plannedHours,actualHours}], checklistItems: ChecklistItem[], materialNeeds:[{id,plannedQty,material:Material}], equipmentNeeds:[{id,date,equipment:{id,name,kind,status}}], attachments: Attachment[], acceptance:{acceptedAt,acceptedBy,remarks}|null}` |
| GET | /checklists/today | FIELD (+BACKOFFICE with `?teamId`) | – | `ChecklistDto` (generated on first read from the checklist items of today's jobs of the team; empty entries if no jobs) |
| GET | /checklists | BACKOFFICE | `?date` (default today) | `ChecklistDto[]` all teams (generate missing) |
| PATCH | /checklists/entries/:id | TEAM_LEADER | `{status:'AVAILABLE'|'MISSING'|'PENDING', note?}` | entry. MISSING ⇒ `Task{type:MISSING_ITEM, assigneeRole:OFFICE_STAFF}` + notify office & manager (once per entry) |
| POST | /checklists/:id/confirm | TEAM_LEADER | – | `ChecklistDto` (400 if any entry PENDING) |
| GET | /projects/:id/checklist-items | BACKOFFICE | – | `ChecklistItem[]` = `{id,category,name,quantity,unit}` |
| POST | /projects/:id/checklist-items | MANAGER | `{category,name,quantity,unit}` | `ChecklistItem` |
| PATCH / DELETE | /checklist-items/:id | MANAGER | partial | `ChecklistItem` / `{ok}` |
| GET | /tasks | BACKOFFICE | `?status&type` | `TaskDto[]` = `{id,type,title,description,status,erpRef,assigneeRole,createdAt,project:ProjectRef|null,createdBy:Ref|null}` |
| PATCH | /tasks/:id | BACKOFFICE | `{status}` | `TaskDto` |
| GET | /materials | all | – | `Material[]` = `{id,erpNo,name,unit,stockQty}` |
| GET | /equipment | all | – | `[{id,erpId,name,kind,serial,status,team:TeamRef|null,openDefects}]` |
| PATCH | /equipment/:id | MANAGER | `{status}` | equipment |
| POST | /projects/:id/material-needs | MANAGER | `{materialId,plannedQty}` | need; DELETE /material-needs/:id |
| POST | /projects/:id/equipment-needs | MANAGER | `{equipmentId,date}` | need; DELETE /equipment-needs/:id |
| GET | /planning/upcoming | BACKOFFICE | – | `[{project:ProjectRef&{startDate}, nextJobDate, teams:TeamRef[], materialNeeds:[{id,material,plannedQty,shortage:boolean}], equipmentNeeds:[{id,equipment,date,available:boolean}]}]` (projects with jobs in next 14 days) |

`ChecklistDto = {id,date,status,team:TeamRef,confirmedBy:Ref|null,confirmedAt, entries:[{id,category,name,quantity,unit,status,note,job:{id,projectName}|null}]}`. Navigation URL: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`.

## M2 Time tracking, absences, planned-versus-actual
| Method | Path | Roles | Body / query | Returns |
|---|---|---|---|---|
| GET | /time/status | FIELD | – | `{active: TimeEntryDto|null, todayMinutes, weekMinutes, weekTargetMinutes, teamActive: boolean}` |
| GET | /time/entries | all | `?from&to&userId` (FIELD: self; TEAM_LEADER may pass team member) | `TimeEntryDto[]` |
| POST | /time/clock-in | FIELD | `{type, jobId?, servicePositionId?, note?}` | `TimeEntryDto` (closes running entry first; projectId from job; productive = type==='WORK'; lat/lng mock if consent) |
| POST | /time/clock-out | FIELD | – | `TimeEntryDto|null` |
| POST | /time/team/switch | TEAM_LEADER | `{type, jobId?, servicePositionId?}` | `{teamBookingId, entries: TimeEntryDto[]}` (all team members without approved absence today; source TEAM) |
| POST | /time/team/stop | TEAM_LEADER | – | `{count}` |
| POST | /time/entries/:id/corrections | FIELD (own / team) | `{newStart,newEnd,newType?,reason}` | `CorrectionDto`; entry status CORRECTION_PENDING; notify office |
| GET | /time/corrections | BACKOFFICE; FIELD sees own | `?status` | `CorrectionDto[]` |
| POST | /time/corrections/:id/decision | OFFICE, MANAGER | `{approve:boolean, note?}` | `CorrectionDto` (approve ⇒ entry updated, status APPROVED, AuditLog before/after; notify requester) |
| PATCH | /time/entries/:id | OFFICE | `{start?,end?,type?,reason}` | `TimeEntryDto` + AuditLog (source USER, action `OFFICE_EDIT`) |
| GET | /time/entries/:id/audit | all (scoped) | – | `AuditLogDto[]` |
| GET | /time/week | BACKOFFICE, TEAM_LEADER | `?weekStart&teamId` (default current Monday) | `[{user:Ref&{team:TeamRef|null}, days:[{date,minutes,productiveMinutes}], totalMinutes, targetMinutes, approved:boolean}]` |
| POST | /time/week/approve | OFFICE, MANAGER | `{weekStart, userIds}` | `{count}` |
| GET | /absences | all | `?status&mine` | `AbsenceDto[]` = `{id,type,from,to,note,status,createdAt,user:Ref&{team:TeamRef|null},decidedBy:Ref|null}` |
| POST | /absences | FIELD | `{type,from,to,note?}` | `AbsenceDto`; notify manager |
| POST | /absences/:id/decision | MANAGER, OFFICE | `{approve}` | `AbsenceDto`; notify user |
| GET | /dashboard/planned-vs-actual | BACKOFFICE | – | `[{project:ProjectRef&{customerName}, plannedHours, actualHours, scheduledRemainingHours, forecastHours, percent, status:Overrun, positions:[{posNo,title,plannedHours,actualHours}]}]` sorted by percent desc |
| GET | /dashboard/teams-today | BACKOFFICE | – | `[{team:TeamRef, leader:Ref|null, members:[{id,name,activeType:TimeType|null,since:string|null}], jobs:[{id,projectName,startTime,status}], checklistStatus:'NONE'|'OPEN'|'CONFIRMED', missingItems:number}]` |

`TimeEntryDto = {id,type,productive,start,end,minutes,source,status,note,user:Ref,job:{id}|null,project:ProjectRef|null,servicePosition:{id,posNo,title}|null,pendingCorrection:CorrectionDto|null}`.
`CorrectionDto = {id,status,reason,newStart,newEnd,newType,createdAt,decidedAt,requestedBy:Ref,decidedBy:Ref|null,timeEntry:{id,type,start,end,user:Ref,project:ProjectRef|null}}`.
On clock-out / team stop: if the project's `HoursService` status becomes LIKELY or EXCEEDED, create (once per project per day) `Task{type:OVERRUN, assigneeRole:OPERATIONAL_MANAGER}` and notify managers ("planned working hours likely to be exceeded").

## M3 Work reports, material requests, defects, additional work, quality
| Method | Path | Roles | Body / query | Returns |
|---|---|---|---|---|
| GET | /work-reports | all (scoped) | `?status&projectId&jobId` | `WorkReportSummary[]` = `{id,number,date,status,progressPercent,actualHours,project:ProjectRef,team:TeamRef,submittedBy:Ref,submittedAt,approvedAt,erpTransferredAt,pdfUrl}` |
| GET | /work-reports/:id | all (scoped) | – | `WorkReportDetail` = summary + all scalar fields of WorkReport + `{job:{id,date,startTime}, lines:[{id,quantity,hours,servicePosition:{id,posNo,title,unit,plannedQty,completedQty}}], materials:[{id,quantity,kind,material:{id,name,unit}}], machines:[{id,hours,equipment:{id,name}}], attachments: Attachment[], reviewer:Ref|null}` |
| POST | /work-reports | FIELD | `{jobId}` | `WorkReportDetail` — returns the job's existing report, else creates DRAFT with one line per job position (quantity 0, hours 0) and `actualHours` = recorded team WORK hours on the job |
| PATCH | /work-reports/:id | FIELD (DRAFT/RETURNED only) | any of `{comments,incompleteWork,delayReasons,siteConditions,additionalNeeds,progressPercent,wasteQty,wasteUnit,disposalNote,actualHours, lines:[{servicePositionId,quantity,hours}], materials:[{materialId,quantity,kind}], machines:[{equipmentId,hours}]}` (arrays replace) | `WorkReportDetail` |
| POST | /work-reports/:id/attachments | FIELD | `{kind,url,name,mime}` | `Attachment` |
| POST | /work-reports/:id/voice | FIELD | `{transcript?: string}` | `{transcript, suggested:{comments?,siteConditions?,incompleteWork?,delayReasons?}}` — mock speech-to-text + AI structuring through `AI_PROVIDER`; NEVER suggests hours, quantities, materials or approvals; sets `voiceTranscript`, `aiDrafted=true`; AuditLog source AI |
| POST | /work-reports/:id/submit | TEAM_LEADER | `{customerName, signatureDataUrl}` | `WorkReportDetail` (SUBMITTED, signedAt, submittedAt; notify office) |
| POST | /work-reports/:id/return | OFFICE | `{note}` | detail (RETURNED; notify team leader) |
| POST | /work-reports/:id/approve | OFFICE | `{lines?:[{servicePositionId,quantity,hours}]}` (office corrections, audited) | detail (APPROVED; adds quantities to `ServicePosition.completedQty`; job DONE; PDF written to `/uploads/reports/<number>.pdf` → `pdfUrl`; `ERP_GATEWAY.transferWorkReport` ⇒ `erpTransferredAt`; AuditLog) |
| GET | /material-requests | all (scoped; FIELD sees team's) | `?status` | `MaterialRequestDto[]` = `{id,number,status,urgent,isAdditional,note,erpPurchaseRef,createdAt,project:ProjectRef,requestedBy:Ref,items:[{id,quantity,material:{id,name,unit,erpNo}}]}` |
| POST | /material-requests | FIELD | `{projectId, items:[{materialId,quantity}], urgent?, isAdditional?, note?}` | dto; Task MATERIAL_REQUEST; notify office |
| PATCH | /material-requests/:id | OFFICE | `{status}` | dto; ORDERED ⇒ `ERP_GATEWAY.createPurchaseRequest` ⇒ `erpPurchaseRef`; notify requester |
| GET | /defects | all (scoped) | `?status` | `[{id,kind,itemName,description,status,createdAt,equipment:Ref|null,reportedBy:Ref}]` |
| POST | /defects | FIELD | `{kind, equipmentId?, itemName?, description}` | defect; machine ⇒ equipment DEFECTIVE; Task DEFECT; notify manager |
| PATCH | /defects/:id | BACKOFFICE | `{status}` | defect (RESOLVED ⇒ equipment AVAILABLE) |
| GET | /additional-work | all (scoped) | `?status&projectId` | `AdditionalWorkDto[]` |
| GET | /additional-work/:id | all (scoped) | – | `AdditionalWorkDto` |
| POST | /additional-work | FIELD | `{projectId, jobId?, category, description, measurements?, estimatedHours?, attachments?:[{url,name,mime}]}` | dto (REPORTED; notify office) |
| POST | /additional-work/:id/prepare | OFFICE | `{estimatedHours, estimatedMaterial?, officeNote?}` | dto (REQUEST_PREPARED; `ERP_GATEWAY.createChangeOrderRequest` ⇒ `erpQuoteRef`) |
| POST | /additional-work/:id/send | OFFICE | – | dto (SENT_TO_CUSTOMER; mock email logged) |
| POST | /additional-work/:id/customer-decision | OFFICE, TEAM_LEADER | `{approved, customerName, signatureDataUrl?}` | dto (CUSTOMER_APPROVED needs status SENT_TO_CUSTOMER or REQUEST_PREPARED and a signature; else REJECTED); notify team + office |
| GET | /projects/:id/quality | all (scoped) | – | `{template:string[], checks:[{id,passed,note,items:[{label,ok,note?}],createdAt,checkedBy:Ref}], issues: IssueDto[], acceptance:{acceptedAt,acceptedBy,remarks,hasSignature}|null}` |
| POST | /projects/:id/quality-checks | TEAM_LEADER, MANAGER | `{items:[{label,ok,note?}], note?}` | check (passed = all ok) |
| POST | /projects/:id/issues | FIELD, BACKOFFICE | `{type, description}` | `IssueDto`; notify manager |
| GET | /issues | BACKOFFICE | `?status` | `IssueDto[]` = `{id,type,description,status,createdAt,project:ProjectRef,reportedBy:Ref}` |
| PATCH | /issues/:id | BACKOFFICE | `{status}` | `IssueDto` |
| POST | /projects/:id/acceptance | TEAM_LEADER | `{customerName, signatureDataUrl, remarks?}` | acceptance (project COMPLETED, acceptedAt; notify manager) |

`AdditionalWorkDto = {id,number,category,description,measurements,estimatedHours,estimatedMaterial,status,officeNote,erpQuoteRef,customerApprovedBy,customerDecisionAt,hasSignature,createdAt,project:ProjectRef&{customerName},job:{id,date}|null,reportedBy:Ref,attachments:Attachment[]}`.
Quality template (fixed): "Site clean and safe", "Surfaces level and compacted", "Edges and joints finished", "Plants watered / lawn rolled", "Drainage works", "Waste removed and disposal documented".

## M4 Messages, notifications, Assistant, admin, office dashboard
| Method | Path | Roles | Body / query | Returns |
|---|---|---|---|---|
| GET | /threads | all (scoped) | – | `[{id,title,kind,project:ProjectRef|null,team:TeamRef|null,lastMessage:{body,createdAt,senderName,urgent}|null,unread:number}]` newest first |
| GET | /threads/:id/messages | all (scoped) | – | `[{id,body,language,urgent,createdAt,sender:Ref&{role},readBy:[{userId,name,readAt}]}]` — marks all as read by me |
| POST | /threads | BACKOFFICE, TEAM_LEADER | `{title, kind, projectId?, teamId?, body, urgent?}` | thread summary |
| POST | /threads/:id/messages | all (scoped) | `{body, urgent?}` | message; notifies audience (team members of thread team/project teams + office staff), urgent ⇒ urgent notification |
| POST | /messages/:id/translate | all | `{target:'EN'|'DE'|'RU'}` | `{text, target}` via `TRANSLATOR` |
| GET | /notifications | all | – | `[{id,kind,title,body,link,urgent,readAt,createdAt}]` last 50 |
| GET | /notifications/unread-count | all | – | `{count}` |
| POST | /notifications/:id/read · /notifications/read-all | all | – | `{ok}` |
| POST | /assistant/ask | FIELD | `{text, mode:'TEXT'|'VOICE'}` | `{interactionId, intent, reply, cards?:[{title,lines:string[],link?}], action?:{type:'MATERIAL_REQUEST'|'OFFICE_TASK'|'WORK_REPORT_DRAFT'|'CHANGE_ORDER'|'DEFECT_REPORT'|'TIME_INSUFFICIENT', summary, payload}}` |
| POST | /assistant/transcribe | FIELD | `{hint?: string}` | `{transcript}` (mock speech-to-text) |
| POST | /assistant/actions/:interactionId/confirm | FIELD | – | `{result, link?}` (executes the proposed action; AuditLog source AI) |
| POST | /assistant/actions/:interactionId/cancel | FIELD | – | `{ok}` |
| GET | /assistant/history | FIELD | – | last 20 interactions `{id,input,inputMode,reply:response,intent,actionStatus,createdAt}` |
| GET | /admin/users | ADMIN, MANAGER | – | `[{id,erpId,name,email,role,language,phone,active,locationConsent,team:TeamRef|null}]` |
| PATCH | /admin/users/:id | ADMIN | `{language?, locationConsent?, active?}` | user (AuditLog) |
| GET | /admin/teams | BACKOFFICE | – | `[{id,erpId,name,code,color,leader:Ref|null,memberCount,vehicles:[{id,plate,name}],equipmentCount}]` |
| GET / PUT | /admin/ai-settings | ADMIN | `{monthlyBudgetEur, allowedActions:string[]}` | `{monthlyBudgetEur, allowedActions, model, monthSpendCents, monthInteractions}` |
| GET | /admin/ai-interactions | ADMIN | – | `[{id,user:Ref,input,inputMode,intent,response,actionStatus,action,costCents,createdAt}]` last 100 |
| GET | /audit | ADMIN, OFFICE, MANAGER | `?entity&source` | `AuditLogDto[]` last 200 |
| GET | /admin/integrations | ADMIN | – | `{systems:[{system,label,status:'MOCK_CONNECTED',lastActivityAt}], logs:[{id,system,operation,reference,status,createdAt,payload}], settings:{locationTracking:boolean}}` |
| POST | /admin/integrations/sync | ADMIN | – | `{employees,projects,materials,syncedAt}` (mock GrünERP sync, logged) |
| PUT | /admin/settings | ADMIN | `{locationTracking}` | settings |
| GET | /dashboard/office | BACKOFFICE | – | `{counts:{reportsSubmitted,correctionsPending,materialRequestsOpen,tasksOpen,changeOrdersOpen,unreadMessages,absencesPending,issuesOpen}, latest:[{kind,title,subtitle,link,createdAt,urgent}]}` (latest 12 across those sources) |

Assistant intents (deterministic mock behind `AI_PROVIDER`, answers only from DB): `NEXT_ASSIGNMENT`, `TOOLS_TODAY` (checklist TOOL/MACHINERY/PPE), `MATERIALS_FOR_PROJECT`, `TRANSLATE` ("translate … into Russian/German"), `WORK_REPORT_FROM_VOICE` (action WORK_REPORT_DRAFT), `REQUEST_MATERIAL` (action MATERIAL_REQUEST), `TIME_INSUFFICIENT` (action OFFICE_TASK), `CONSTRUCTION_INSTRUCTIONS` (special instructions + drawings), `PREPARE_ADDITIONAL_WORK` (action CHANGE_ORDER), `DOCUMENT_TODAY` (summary of today's time + report status), `MACHINE_PROBLEM` (action DEFECT_REPORT), `SHOW_DRAWINGS`, `UNFINISHED_TASKS`, `UNKNOWN` (asks for missing information). Every call writes `AiInteraction` (tokens/cost simulated) and checks `allowedActions` + monthly budget.

## Web routes
`/` login (demo accounts listed) · `/app` (FIELD, mobile frame) · `/office` · `/manager` · `/admin`. After login redirect by `Me.surface`.

## Assumptions
1. GrünERP master data (employees, teams, customers, projects, service positions, materials, equipment) is represented by a seeded synced copy; every write-back to GrünERP goes through a mock `ErpGateway` and is visible in the integration log.
2. The existing GrünERP OpenAI integration is simulated by a deterministic intent engine (`AI_PROVIDER`); speech-to-text, translation and push notifications are mocks behind interfaces.
3. Each team has exactly one Team Leader; the Team Leader submits work reports, confirms the loading checklist and books team time.
4. Field Employees can draft a work report and request corrections; only the Team Leader signs and submits.
5. Office Staff reviews work reports, time corrections, material requests and change-order requests; the Operational Manager prepares checklists and material/equipment needs, approves absences and sees planned-versus-actual. Both may decide time corrections.
6. "Likely to be exceeded" = (actual hours + remaining scheduled job hours) ≥ 90% of planned project hours; "exceeded" ≥ 100%.
7. Productive time = WORK only; all other time types are non-productive.
8. A correction never edits time silently: approval rewrites the entry and stores before/after in the audit log.
9. Customer signatures are simple drawn signatures (PNG data URL) — not qualified e-signatures.
10. Location is stored on clock-in only when the user consented and the organisation setting is on; coordinates are mocked from the job site.
11. PDF work reports are generated locally with pdfkit; files are stored on local disk (`uploads/`), standing in for GrünERP document management.
12. Navigation hands off to Google Maps via a URL (no API key, no in-app map).
13. Demo data is date-relative: on API start (and once per day) all dates shift so the seeded "today" is the real today (`DemoClock`), so the demo works on any later day.
14. UI language is English only in the POC; German/Russian appear only as translation output.
15. Offline mode is not simulated in the POC (production feature); the mobile view shows a sync status indicator only.
16. Passwords are local demo passwords; production would use GrünERP authentication (OIDC).

### Implementation assumptions (POC detail)
17. A time entry can have only one pending correction. A correction or absence can be decided only once.
18. Week approval skips running entries and entries with a pending correction.
19. Rejecting a correction returns the entry to RECORDED and writes an audit entry. An office edit marks the entry APPROVED (source OFFICE) and notifies the employee.
20. Team switch and team stop apply to the active Field Employees and the Team Leader of the leader's team. The "Book for whole team" toggle is on by default.
21. The loading checklist is generated once per team and day, with one entry per template item per project. Jobs added later in the day do not extend it.
22. A missing checklist item creates one office task (plus an ERP task and notifications) per item, project and day. Setting the item back to Available does not close that task.
23. A job status only moves forward: SCHEDULED → IN_PROGRESS → DONE.
24. Field users see only projects on which their team has a job. Another team's project returns 403.
25. The Operational Manager owns checklist templates and material and equipment needs. The Administrator does not edit planning data.
26. The material shortage check compares each need with ERP stock and does not add up needs across projects. The planning view covers the next 14 days.
27. The AI budget is a hard stop. Once the month's spend reaches it, the Assistant answers that the budget is used up. Action types the Administrator has disabled are never proposed.
28. An action from the Assistant is executed only after the user confirms it. Material requests, office tasks and defect reports created this way also create an ERP task (mocked).
29. A defect report that names a known machine sets that equipment to DEFECTIVE. Otherwise it is filed as damaged equipment. Defects are assigned to the Operational Manager.
30. A Team Leader can open threads only for their own team, or for projects their team works on. Thread notifications go to the affected field users and to Office Staff. The sender is not notified.
31. A job has one work report; opening the report screen creates the DRAFT if none exists. Voice notes can be added only while the report is DRAFT or RETURNED.
32. A customer decision on additional work can be recorded on site (by the Team Leader) or by the office before the request is sent. The request is billable only after the customer approves it.
33. An Administrator cannot deactivate their own account.
