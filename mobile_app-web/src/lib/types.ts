// Types mirror API_CONTRACT.md. Decimals arrive as numbers, timestamps as ISO strings, dates as "YYYY-MM-DD…".

export type Role = 'FIELD_EMPLOYEE' | 'TEAM_LEADER' | 'OFFICE_STAFF' | 'OPERATIONAL_MANAGER' | 'ADMINISTRATOR';
export type Lang = 'EN' | 'DE' | 'RU';
export type Surface = 'app' | 'office' | 'manager' | 'admin';
export type JobStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'DONE';
export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';
export type AttachmentKind =
  | 'SITE_PHOTO' | 'DRAWING' | 'DOCUMENT' | 'REPORT_PHOTO_BEFORE' | 'REPORT_PHOTO_AFTER'
  | 'VIDEO' | 'VOICE_NOTE' | 'ADDITIONAL_WORK_PHOTO' | 'PDF_REPORT';
export type ChecklistCategory = 'MATERIAL' | 'MACHINERY' | 'TOOL' | 'CONSUMABLE' | 'PPE' | 'VEHICLE_LOADING' | 'PROJECT_EQUIPMENT';
export type ChecklistEntryStatus = 'PENDING' | 'AVAILABLE' | 'MISSING';
export type TaskType = 'MISSING_ITEM' | 'MATERIAL_REQUEST' | 'DEFECT' | 'OVERRUN' | 'COMPLAINT' | 'FOLLOW_UP' | 'AI_REQUEST' | 'TIME_INSUFFICIENT';
export type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE';
export type TimeType = 'WORK' | 'PREPARATION' | 'LOADING' | 'TRAVEL' | 'BREAK' | 'DISPOSAL_TRIP' | 'MATERIAL_COLLECTION';
export type TimeSource = 'APP' | 'TEAM' | 'CORRECTION' | 'OFFICE';
export type TimeStatus = 'RECORDED' | 'CORRECTION_PENDING' | 'APPROVED';
export type DecisionStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED';
export type AbsenceType = 'VACATION' | 'SICK' | 'OTHER';
export type ReportStatus = 'DRAFT' | 'SUBMITTED' | 'RETURNED' | 'APPROVED';
export type MaterialRequestStatus = 'REQUESTED' | 'ORDERED' | 'DELIVERED' | 'REJECTED';
export type DefectKind = 'DEFECTIVE_MACHINE' | 'MISSING_TOOL' | 'DAMAGED_EQUIPMENT';
export type DefectStatus = 'OPEN' | 'IN_REPAIR' | 'RESOLVED';
export type AdditionalWorkCategory = 'EXCAVATION' | 'SOIL_CONDITIONS' | 'MATERIAL' | 'HOURS' | 'CUSTOMER_CHANGE' | 'CONSTRUCTION_SERVICE';
export type AdditionalWorkStatus = 'REPORTED' | 'REQUEST_PREPARED' | 'SENT_TO_CUSTOMER' | 'CUSTOMER_APPROVED' | 'REJECTED';
export type IssueType = 'DEFECT' | 'COMPLAINT' | 'FOLLOW_UP' | 'UNFINISHED';
export type IssueStatus = 'OPEN' | 'RESOLVED';
export type ThreadKind = 'PROJECT' | 'TEAM' | 'DIRECT';
export type Overrun = 'OK' | 'LIKELY' | 'EXCEEDED';
export type EquipmentStatus = 'AVAILABLE' | 'IN_USE' | 'DEFECTIVE' | 'IN_REPAIR';

export type Ref = { id: string; name: string };
export type TeamRef = { id: string; name: string; code: string; color: string };
export type ProjectRef = { id: string; name: string; erpNumber: string };

export type Me = {
  id: string; name: string; email: string; role: Role; language: Lang; phone: string | null;
  locationConsent: boolean; team: (TeamRef & { leaderId: string | null }) | null; surface: Surface;
};
export type DemoAccount = { role: Role; name: string; email: string; password: string; surface: Surface };

export type Attachment = { id: string; kind: AttachmentKind; name: string; url: string; mime: string; createdAt: string };
export type PositionPlan = { servicePositionId: string; posNo: string; title: string; unit: string; plannedQty: number; plannedHours: number };

// ── M1
export type JobSummary = {
  id: string; date: string; startTime: string; plannedHours: number; status: JobStatus;
  changedAt: string | null; changeNote: string | null; team: TeamRef;
  project: ProjectRef & { address: string; city: string; lat: number; lng: number };
  customer: { name: string }; positions: PositionPlan[]; reportId: string | null; reportStatus: ReportStatus | null;
};
export type JobDetail = Omit<JobSummary, 'project' | 'customer'> & {
  customerRequirements: string; specialInstructions: string; navigationUrl: string;
  project: JobSummary['project'] & { description: string; status: ProjectStatus; plannedHours: number; actualHours: number; overrun: Overrun };
  customer: { name: string; contactName: string; phone: string; email: string };
  attachments: Attachment[];
  additionalWork: { id: string; number: string; status: AdditionalWorkStatus; category: AdditionalWorkCategory }[];
};
export type Vehicle = { id: string; plate: string; name: string; type: string };
export type EquipmentBrief = { id: string; name: string; kind: 'MACHINE' | 'TOOL'; status: EquipmentStatus; serial: string | null };
export type MyResources = { vehicles: Vehicle[]; equipment: EquipmentBrief[] };
export type ProjectSummary = {
  id: string; erpNumber: string; name: string; customerName: string; city: string; status: ProjectStatus;
  startDate: string; endDate: string; plannedHours: number; actualHours: number; progressPercent: number; openIssues: number; overrun: Overrun;
};
export type Material = { id: string; erpNo: string; name: string; unit: string; stockQty: number };
export type ChecklistItem = { id: string; category: ChecklistCategory; name: string; quantity: number; unit: string };
export type ProjectDetail = ProjectSummary & {
  description: string; address: string;
  customer: { name: string; contactName: string; phone: string; email: string };
  positions: { id: string; posNo: string; title: string; unit: string; plannedQty: number; completedQty: number; remainingQty: number; plannedHours: number; actualHours: number }[];
  checklistItems: ChecklistItem[];
  materialNeeds: { id: string; plannedQty: number; material: Material }[];
  equipmentNeeds: { id: string; date: string; equipment: { id: string; name: string; kind: 'MACHINE' | 'TOOL'; status: EquipmentStatus } }[];
  attachments: Attachment[];
  acceptance: { acceptedAt: string; acceptedBy: string; remarks: string | null } | null;
};
export type ChecklistEntry = {
  id: string; category: ChecklistCategory; name: string; quantity: number; unit: string;
  status: ChecklistEntryStatus; note: string | null; job: { id: string; projectName: string } | null;
};
export type ChecklistDto = {
  id: string; date: string; status: 'OPEN' | 'CONFIRMED'; team: TeamRef; confirmedBy: Ref | null; confirmedAt: string | null; entries: ChecklistEntry[];
};
export type TaskDto = {
  id: string; type: TaskType; title: string; description: string; status: TaskStatus; erpRef: string | null;
  assigneeRole: Role; createdAt: string; project: ProjectRef | null; createdBy: Ref | null;
};
export type EquipmentDto = { id: string; erpId: string; name: string; kind: 'MACHINE' | 'TOOL'; serial: string | null; status: EquipmentStatus; team: TeamRef | null; openDefects: number };
export type UpcomingPlanning = {
  project: ProjectRef & { startDate: string }; nextJobDate: string; teams: TeamRef[];
  materialNeeds: { id: string; material: Material; plannedQty: number; shortage: boolean }[];
  equipmentNeeds: { id: string; equipment: EquipmentBrief; date: string; available: boolean }[];
};

// ── M2
export type CorrectionDto = {
  id: string; status: DecisionStatus; reason: string; newStart: string; newEnd: string; newType: TimeType | null;
  createdAt: string; decidedAt: string | null; requestedBy: Ref; decidedBy: Ref | null;
  timeEntry: { id: string; type: TimeType; start: string; end: string | null; user: Ref; project: ProjectRef | null };
};
export type TimeEntryDto = {
  id: string; type: TimeType; productive: boolean; start: string; end: string | null; minutes: number;
  source: TimeSource; status: TimeStatus; note: string | null; user: Ref; job: { id: string } | null;
  project: ProjectRef | null; servicePosition: { id: string; posNo: string; title: string } | null; pendingCorrection: CorrectionDto | null;
};
export type TimeStatusDto = { active: TimeEntryDto | null; todayMinutes: number; weekMinutes: number; weekTargetMinutes: number; teamActive: boolean };
export type WeekRow = {
  user: Ref & { team: TeamRef | null }; days: { date: string; minutes: number; productiveMinutes: number }[];
  totalMinutes: number; targetMinutes: number; approved: boolean;
};
export type AbsenceDto = {
  id: string; type: AbsenceType; from: string; to: string; note: string | null; status: DecisionStatus; createdAt: string;
  user: Ref & { team: TeamRef | null }; decidedBy: Ref | null;
};
export type PlannedVsActual = {
  project: ProjectRef & { customerName: string }; plannedHours: number; actualHours: number; scheduledRemainingHours: number;
  forecastHours: number; percent: number; status: Overrun; positions: { posNo: string; title: string; plannedHours: number; actualHours: number }[];
};
export type TeamToday = {
  team: TeamRef; leader: Ref | null; members: { id: string; name: string; activeType: TimeType | null; since: string | null }[];
  jobs: { id: string; projectName: string; startTime: string; status: JobStatus }[];
  checklistStatus: 'NONE' | 'OPEN' | 'CONFIRMED'; missingItems: number;
};

// ── M3
export type WorkReportSummary = {
  id: string; number: string; date: string; status: ReportStatus; progressPercent: number; actualHours: number;
  project: ProjectRef; team: TeamRef; submittedBy: Ref; submittedAt: string | null; approvedAt: string | null;
  erpTransferredAt: string | null; pdfUrl: string | null;
};
export type MaterialUsageKind = 'CONSUMED' | 'RETURNED' | 'LOSS';
export type WorkReportDetail = WorkReportSummary & {
  comments: string | null; incompleteWork: string | null; delayReasons: string | null; siteConditions: string | null;
  additionalNeeds: string | null; wasteQty: number | null; wasteUnit: string | null; disposalNote: string | null;
  voiceTranscript: string | null; aiDrafted: boolean; customerName: string | null; signatureDataUrl: string | null;
  signedAt: string | null; reviewNote: string | null;
  job: { id: string; date: string; startTime: string };
  lines: { id: string; quantity: number; hours: number; servicePosition: { id: string; posNo: string; title: string; unit: string; plannedQty: number; completedQty: number } }[];
  materials: { id: string; quantity: number; kind: MaterialUsageKind; material: { id: string; name: string; unit: string } }[];
  machines: { id: string; hours: number; equipment: Ref }[];
  attachments: Attachment[]; reviewer: Ref | null;
};
export type MaterialRequestDto = {
  id: string; number: string; status: MaterialRequestStatus; urgent: boolean; isAdditional: boolean; note: string | null;
  erpPurchaseRef: string | null; createdAt: string; project: ProjectRef; requestedBy: Ref;
  items: { id: string; quantity: number; material: { id: string; name: string; unit: string; erpNo: string } }[];
};
export type DefectDto = {
  id: string; kind: DefectKind; itemName: string | null; description: string; status: DefectStatus; createdAt: string;
  equipment: Ref | null; reportedBy: Ref;
};
export type AdditionalWorkDto = {
  id: string; number: string; category: AdditionalWorkCategory; description: string; measurements: string | null;
  estimatedHours: number | null; estimatedMaterial: string | null; status: AdditionalWorkStatus; officeNote: string | null;
  erpQuoteRef: string | null; customerApprovedBy: string | null; customerDecisionAt: string | null; hasSignature: boolean;
  createdAt: string; project: ProjectRef & { customerName: string }; job: { id: string; date: string } | null;
  reportedBy: Ref; attachments: Attachment[];
};
export type IssueDto = { id: string; type: IssueType; description: string; status: IssueStatus; createdAt: string; project: ProjectRef; reportedBy: Ref };
export type QualityDto = {
  template: string[];
  checks: { id: string; passed: boolean; note: string | null; items: { label: string; ok: boolean; note?: string }[]; createdAt: string; checkedBy: Ref }[];
  issues: IssueDto[];
  acceptance: { acceptedAt: string; acceptedBy: string; remarks: string | null; hasSignature: boolean } | null;
};

// ── M4
export type ThreadSummary = {
  id: string; title: string; kind: ThreadKind; project: ProjectRef | null; team: TeamRef | null;
  lastMessage: { body: string; createdAt: string; senderName: string; urgent: boolean } | null; unread: number;
};
export type MessageDto = {
  id: string; body: string; language: Lang; urgent: boolean; createdAt: string;
  sender: Ref & { role: Role }; readBy: { userId: string; name: string; readAt: string }[];
};
export type NotificationDto = { id: string; kind: string; title: string; body: string; link: string | null; urgent: boolean; readAt: string | null; createdAt: string };
export type AiActionType = 'MATERIAL_REQUEST' | 'OFFICE_TASK' | 'WORK_REPORT_DRAFT' | 'CHANGE_ORDER' | 'DEFECT_REPORT' | 'TIME_INSUFFICIENT';
export type AssistantReply = {
  interactionId: string; intent: string; reply: string;
  cards?: { title: string; lines: string[]; link?: string }[];
  action?: { type: AiActionType; summary: string; payload: unknown };
};
export type AssistantHistoryItem = { id: string; input: string; inputMode: 'TEXT' | 'VOICE'; reply: string; intent: string; actionStatus: 'NONE' | 'PROPOSED' | 'CONFIRMED' | 'CANCELLED'; createdAt: string };
export type AdminUser = { id: string; erpId: string; name: string; email: string; role: Role; language: Lang; phone: string | null; active: boolean; locationConsent: boolean; team: TeamRef | null };
export type AdminTeam = { id: string; erpId: string; name: string; code: string; color: string; leader: Ref | null; memberCount: number; vehicles: { id: string; plate: string; name: string }[]; equipmentCount: number };
export type AiSettings = { monthlyBudgetEur: number; allowedActions: string[]; model: string; monthSpendCents: number; monthInteractions: number };
export type AiInteractionDto = { id: string; user: Ref; input: string; inputMode: 'TEXT' | 'VOICE'; intent: string; response: string; actionStatus: string; action: unknown; costCents: number; createdAt: string };
export type AuditLogDto = { id: string; entity: string; entityId: string; action: string; before: unknown; after: unknown; source: 'USER' | 'AI' | 'SYSTEM'; createdAt: string; actor: (Ref & { role: Role }) | null };
export type IntegrationsDto = {
  systems: { system: string; label: string; status: string; lastActivityAt: string | null }[];
  logs: { id: string; system: string; operation: string; reference: string | null; status: string; createdAt: string; payload: unknown }[];
  settings: { locationTracking: boolean };
};
export type OfficeDashboard = {
  counts: { reportsSubmitted: number; correctionsPending: number; materialRequestsOpen: number; tasksOpen: number; changeOrdersOpen: number; unreadMessages: number; absencesPending: number; issuesOpen: number };
  latest: { kind: string; title: string; subtitle: string; link: string; createdAt: string; urgent: boolean }[];
};
