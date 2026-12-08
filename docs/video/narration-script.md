# Walkthrough video — narration script

Video: `mobile_app-walkthrough.mp4` · 1920×1080 · 30 fps · voice: Microsoft Zira (Windows built-in, System.Speech) · subtitles: `mobile_app-walkthrough.srt`

Total length: 5:55 (355.7 s).

Recorded from the running POC with Playwright on demo data. Side-by-side segments show two users acting on the same data at the same time.

## 0:00 — GrünERP Field

*On screen:* Title card.

> Welcome to GrünERP Field.
> This is a walkthrough of the proof of concept: a clickable demo of the field service and employee app for GrünERP, running on realistic demo data with mocked integrations.

## 0:15 — Five roles, one system (All roles)

*On screen:* Login page with one-click demo accounts for the five roles.

> The app serves five roles.
> Field Employees and Team Leaders use the mobile app.
> Office Staff, the Operational Manager and the Administrator work in the GrünERP web screens.
> For the demo, every role has a one-click login.

## 0:34 — The day starts on the Today screen (Team Leader)

*On screen:* Team Leader Today screen: running time, today's jobs, job-changed hint, loading checklist card, vehicles and equipment.

> Anna Schulz leads Team 1.
> Her Today screen shows the running working time, today's jobs, a hint that the office moved a start time, and the loading checklist for her team.
> The assigned vehicles and equipment are listed below.

## 0:52 — Loading checklist: a missing item reaches the office at once (Team Leader · Office Staff)

*On screen:* Side by side: Team Leader marks items Available, reports one item Missing with a note; Office Staff opens Requests & tasks → Tasks and sees the new task; Team Leader confirms the checklist.

> Before leaving the yard, the Team Leader confirms the loading checklist.
> Items are marked available, or missing with a short note.
> A missing item immediately creates a task for the office, so Office Staff can react before the team arrives on site.
> When nothing is pending, the checklist is confirmed.

## 1:23 — Team time booking (Team Leader · Field Employee)

*On screen:* Side by side (two phones): Team Leader switches the whole team to Travel; the Field Employee's time screen shows the new booking.

> Time is tracked by type: work on site, preparation, loading, travel, breaks and disposal trips.
> The Team Leader can switch the whole team with one tap.
> Lukas, a Field Employee, sees the new booking on his own phone straight away.

## 1:43 — Job details and daily schedule (Field Employee)

*On screen:* Job details: customer, navigation, planned hours, service positions, instructions, site photos, drawings, documents.

> Each job shows the customer, the address with navigation, planned hours, service positions, special instructions, site photos and construction drawings.
> From here the team starts work, writes the work report, reports additional work or requests material.

## 2:02 — Work report draft with voice note (Field Employee)

*On screen:* Work report draft: quantity entered, voice-note transcript typed, "Create text suggestions" fills the text fields, draft saved.

> Any team member can prepare the work report draft.
> Quantities per service position, materials, machinery, waste and photos are captured on site.
> A spoken note is turned into structured text suggestions.
> The assistant never invents hours or quantities. Those stay with the team.

## 2:25 — Customer signature and submission (Team Leader · Office Staff)

*On screen:* Side by side: Team Leader enters the customer name, customer signs, Submit work report; the report appears in the office list as Submitted.

> Only the Team Leader submits the report, together with the customer's name and signature.
> The report is locked and appears in the office queue as submitted.

## 2:37 — Review, correct and transfer to GrünERP (Office Staff)

*On screen:* Office reviews the submitted report, corrects quantity and hours of a service position, clicks Approve & transfer to GrünERP; PDF links appear.

> Office Staff review the report: services, hours, materials, photos and the customer confirmation.
> Quantities and hours can be corrected per service position.
> Approve and transfer creates the PDF work report and hands it over to GrünERP.

## 2:56 — Additional work becomes a change-order request (Team Leader · Office Staff)

*On screen:* Side by side: Team Leader reports additional work (category, description, measurements, hours); it appears in Change orders as Reported.

> Unexpected conditions on site? The Team Leader reports additional work with a category, description, measurements, estimated hours and photos.
> It arrives in the office as a reported change order.

## 3:11 — Quotation, customer and approval (Office Staff)

*On screen:* Office prepares the change-order request, creates the GrünERP quotation, sends it to the customer and records the customer's approval with signature.

> The office prepares the change-order request, creates the GrünERP quotation and sends it to the customer.
> The customer decision is recorded with a signature.
> Only approved additional work may be started and billed.

## 3:40 — Material request to purchase request (Field Employee · Office Staff)

*On screen:* Side by side: Field Employee sends an urgent material request; Office creates the purchase request in GrünERP (PR number shown).

> Missing material is requested from the job, with quantity and an urgent flag.
> The office turns it into a purchase request in GrünERP with one click, and the team is notified.

## 3:53 — AI Assistant (Field Employee)

*On screen:* Assistant: suggested question answered, material request proposed by text, user confirms the action.

> The assistant answers from the team's jobs, checklists and project data, by text or by voice.
> It can also prepare actions, such as a material request.
> Every action needs the user's confirmation, and every interaction is logged.

## 4:13 — Urgent messages, read receipts and translation (Field Employee · Office Staff)

*On screen:* Side by side: Office sends an urgent message; the Field Employee receives it and translates it into Russian; the office sees the read receipt.

> The office sends an urgent message to the team.
> It reaches the field at once, the office sees who has read it, and every message can be translated into English, German or Russian.

## 4:29 — Time corrections are never silent (Field Employee · Office Staff)

*On screen:* Side by side: Field Employee requests a time correction; Office approves it and opens the audit log.

> If a booking is wrong, the employee requests a correction with a reason.
> Office Staff approve or reject it, and every change is written to the audit log with before and after values.

## 4:43 — Planned versus actual hours (Operational Manager)

*On screen:* Operations dashboard: warning panel, planned vs actual vs forecast bars with 90% / 100% markers.

> The Operational Manager sees planned versus actual hours for every project.
> The forecast adds the remaining scheduled hours to the actual hours.
> Projects at ninety percent are flagged as likely to be exceeded, and at one hundred percent as exceeded.

## 5:01 — Checklists, materials, projects and approvals (Operational Manager)

*On screen:* Manager pages: Loading checklists, Material & equipment, Projects, Approvals.

> The manager prepares the loading checklists per project, plans material and equipment against stock, follows project progress, and approves absences and time corrections.

## 5:14 — AI budget, audit log and integrations (Administrator)

*On screen:* Administrator: AI settings & usage, Audit log, Integrations with the integration log.

> The Administrator sets the monthly AI budget and the actions the assistant may propose.
> The audit log shows who changed what, by user, AI or system.
> The integrations page lists every call to GrünERP, the AI service, translation and push notifications, all mocked in this proof of concept behind the same interfaces the production build will use.

## 5:40 — Thank you

*On screen:* Closing card.

> That was GrünERP Field.
> The next step is the Phase 1 production build, with the native mobile app and the real GrünERP and OpenAI integrations.
> Thank you for watching.
