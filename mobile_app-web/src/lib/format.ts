import type {
  AbsenceType, AdditionalWorkCategory, AdditionalWorkStatus, ChecklistCategory, DefectKind, DefectStatus,
  IssueType, MaterialRequestStatus, ReportStatus, Role, TaskType, TimeType,
} from './types';

const LOCALE = 'en-GB';

/** "Mon 7 Dec" */
export const fmtDay = (d: string | Date) => new Date(typeof d === 'string' ? d.slice(0, 10) + 'T12:00:00' : d).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
/** "07/12/2026" */
export const fmtDate = (d: string | Date) => new Date(typeof d === 'string' && d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(LOCALE);
/** "07:30" */
export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
/** "07/12/2026, 07:30" */
export const fmtDateTime = (d: string | Date) => `${fmtDate(d)}, ${fmtTime(d)}`;
/** 450 → "7h 30m" */
export const fmtMinutes = (m: number) => {
  const h = Math.floor(Math.abs(m) / 60);
  const mm = Math.round(Math.abs(m) % 60);
  return `${m < 0 ? '-' : ''}${h}h ${String(mm).padStart(2, '0')}m`;
};
/** 7.5 → "7.5 h" */
export const fmtHours = (h: number) => `${Math.round(h * 10) / 10} h`;
export const fmtQty = (q: number, unit?: string) => `${Math.round(q * 100) / 100}${unit ? ` ${unit}` : ''}`;
/** "2 hours ago" style */
export const fmtAgo = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDate(d);
};
/** Local "YYYY-MM-DD" */
export const isoDay = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const ROLE_LABEL: Record<Role, string> = {
  FIELD_EMPLOYEE: 'Field Employee',
  TEAM_LEADER: 'Team Leader',
  OFFICE_STAFF: 'Office Staff',
  OPERATIONAL_MANAGER: 'Operational Manager',
  ADMINISTRATOR: 'Administrator',
};
export const TIME_TYPE_LABEL: Record<TimeType, string> = {
  WORK: 'Work on site',
  PREPARATION: 'Preparation',
  LOADING: 'Loading',
  TRAVEL: 'Travel',
  BREAK: 'Break',
  DISPOSAL_TRIP: 'Disposal trip',
  MATERIAL_COLLECTION: 'Material collection trip',
};
export const CHECKLIST_CATEGORY_LABEL: Record<ChecklistCategory, string> = {
  MATERIAL: 'Materials',
  MACHINERY: 'Machinery',
  TOOL: 'Tools',
  CONSUMABLE: 'Consumables',
  PPE: 'Personal protective equipment',
  VEHICLE_LOADING: 'Vehicle loading',
  PROJECT_EQUIPMENT: 'Project-specific equipment',
};
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = { DRAFT: 'Draft', SUBMITTED: 'Submitted', RETURNED: 'Returned', APPROVED: 'Approved' };
export const ADDITIONAL_CATEGORY_LABEL: Record<AdditionalWorkCategory, string> = {
  EXCAVATION: 'Additional excavation',
  SOIL_CONDITIONS: 'Unexpected soil conditions',
  MATERIAL: 'Additional material requirements',
  HOURS: 'Additional working hours',
  CUSTOMER_CHANGE: 'Change requested by customer',
  CONSTRUCTION_SERVICE: 'Additional construction service',
};
export const ADDITIONAL_STATUS_LABEL: Record<AdditionalWorkStatus, string> = {
  REPORTED: 'Reported',
  REQUEST_PREPARED: 'Change-order request prepared',
  SENT_TO_CUSTOMER: 'Sent to customer',
  CUSTOMER_APPROVED: 'Customer approved',
  REJECTED: 'Rejected',
};
export const MATERIAL_STATUS_LABEL: Record<MaterialRequestStatus, string> = { REQUESTED: 'Requested', ORDERED: 'Ordered (ERP)', DELIVERED: 'Delivered', REJECTED: 'Rejected' };
export const DEFECT_KIND_LABEL: Record<DefectKind, string> = { DEFECTIVE_MACHINE: 'Defective machinery', MISSING_TOOL: 'Missing tool', DAMAGED_EQUIPMENT: 'Damaged equipment' };
export const DEFECT_STATUS_LABEL: Record<DefectStatus, string> = { OPEN: 'Open', IN_REPAIR: 'In repair', RESOLVED: 'Resolved' };
export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  MISSING_ITEM: 'Missing item',
  MATERIAL_REQUEST: 'Material request',
  DEFECT: 'Machinery / equipment',
  OVERRUN: 'Planned hours likely exceeded',
  COMPLAINT: 'Complaint',
  FOLLOW_UP: 'Follow-up work',
  AI_REQUEST: 'Assistant request',
  TIME_INSUFFICIENT: 'Planned time insufficient',
};
export const ISSUE_TYPE_LABEL: Record<IssueType, string> = { DEFECT: 'Defect', COMPLAINT: 'Complaint', FOLLOW_UP: 'Follow-up work', UNFINISHED: 'Unfinished work' };
export const ABSENCE_TYPE_LABEL: Record<AbsenceType, string> = { VACATION: 'Vacation', SICK: 'Sick leave', OTHER: 'Other absence' };
