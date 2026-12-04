export type UserRole =
  | 'Master Admin'
  | 'Outsourcing Management'
  | 'ISO Auditor'
  | 'Vendor Admin'
  | 'Vendor Staff';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  scopedVendorId?: string | null;
  title: string;
  active: boolean;
}

export type TrendDirection = 'up' | 'flat' | 'down';

export interface VendorCertificate {
  id: string;
  standardId: string;
  standardCode: string;
  version: string;
  certificateNumber: string;
  issuedDate: string;
  expiryDate: string;
  issuingBody: string;
  status: 'Valid' | 'Expiring Soon' | 'Expired';
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  address: string;
  managerName: string;
  managerPhone: string;
  qmrName: string;
  qmrEmail: string;
  applicableStandardIds: string[];
  certificates: VendorCertificate[];
  complianceScore: number;
  trend: TrendDirection;
  isDemo: boolean;
}

export interface StandardVersion {
  version: string;
  effectiveDate: string;
  status: 'Active' | 'Superseded';
  notes: string;
}

export interface IsoRequirement {
  id: string;
  clauseId: string;
  code: string;
  title: string;
  evaluationCriteria: string;
  expectedEvidence: string;
  weight: number;
  criticality: 'Low' | 'Medium' | 'High' | 'Critical';
}

export interface IsoClause {
  id: string;
  standardId: string;
  version: string;
  clauseNumber: string;
  title: string;
  description: string;
  requirements: IsoRequirement[];
}

export interface IsoStandard {
  id: string;
  code: string;
  name: string;
  shortVi: string;
  description: string;
  auditCycleMonths: number;
  versions: StandardVersion[];
  clauses: IsoClause[];
  isDemo: boolean;
}

export type AuditPlanStatus =
  | 'Draft'
  | 'Planned'
  | 'In Progress'
  | 'Completed'
  | 'Overdue'
  | 'Cancelled';

export interface AuditPlan {
  id: string;
  code: string;
  period: string;
  planCycle: 'Năm' | 'Quý' | 'Tháng';
  vendorId: string;
  standardId: string;
  auditType: 'Đánh giá định kỳ' | 'Giám sát' | 'Tái đánh giá' | 'Đột xuất';
  scope: string;
  auditorId: string;
  auditorName: string;
  startDate: string;
  endDate: string;
  status: AuditPlanStatus;
  isDemo: boolean;
}

export type AuditResultCode =
  | 'C'
  | 'Minor NC'
  | 'Major NC'
  | 'Observation'
  | 'OFI'
  | 'N/A';

export interface UploadedFileRef {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface AuditItemFinding {
  id: string;
  requirementId: string;
  clauseNumber: string;
  requirementCode: string;
  requirementTitle: string;
  weight: number;
  result: AuditResultCode | '';
  auditorComment: string;
  evidenceFiles: UploadedFileRef[];
  updatedBy: string;
  updatedAt: string;
}

export interface AuditHistoryEntry {
  timestamp: string;
  actor: string;
  action: string;
  note: string;
}

export interface AuditRecord {
  id: string;
  code: string;
  planId?: string;
  vendorId: string;
  standardId: string;
  standardVersion: string;
  period: string;
  auditDate: string;
  auditorId: string;
  auditorName: string;
  scope: string;
  status: 'In Progress' | 'Completed';
  score: number;
  findings: AuditItemFinding[];
  summaryComment: string;
  publishedAt?: string;
  history: AuditHistoryEntry[];
  isDemo: boolean;
}

export type NcSeverity = 'Minor' | 'Major' | 'Critical';
export type NcStatus =
  | 'Open'
  | 'Assigned'
  | 'In Progress'
  | 'Pending Verification'
  | 'Closed';

export interface NonConformity {
  id: string;
  ncCode: string;
  vendorId: string;
  standardId: string;
  clauseNumber: string;
  auditId?: string;
  description: string;
  severity: NcSeverity;
  detectedDate: string;
  assigneeName: string;
  deadline: string;
  status: NcStatus;
  evidenceFiles: UploadedFileRef[];
  isRecurrent: boolean;
  isDemo: boolean;
}

export type CapaMethod = '5 WHY' | 'Fishbone Diagram' | 'Action Plan';

export interface CapaRecord {
  id: string;
  capaCode: string;
  ncId: string;
  ncCode: string;
  vendorId: string;
  standardId: string;
  method: CapaMethod;
  fiveWhy: {
    why1: string;
    why2: string;
    why3: string;
    why4: string;
    why5: string;
  };
  fishbone: {
    man: string;
    machine: string;
    material: string;
    method: string;
    measurement: string;
    environment: string;
  };
  rootCauseSummary: string;
  correctiveAction: string;
  preventiveAction: string;
  assigneeName: string;
  dueDate: string;
  status: 'Open' | 'In Progress' | 'Pending Verification' | 'Closed';
  evidenceFiles: UploadedFileRef[];
  verificationStatus: 'Pending' | 'Verified Effective' | 'Rejected';
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  isDemo: boolean;
}

export type DocumentCategory =
  | 'ISO Certificate'
  | 'Procedure'
  | 'Work Instruction'
  | 'Form'
  | 'Quality Record'
  | 'Audit Report'
  | 'CAPA Evidence';

export interface DocumentRevision {
  version: string;
  updatedAt: string;
  updatedBy: string;
  changeNote: string;
}

export interface IsoDocument {
  id: string;
  docCode: string;
  title: string;
  category: DocumentCategory;
  vendorId: string;
  standardId?: string;
  version: string;
  issueDate: string;
  expiryDate?: string;
  approverName: string;
  status: 'Draft' | 'Active' | 'Expiring Soon' | 'Expired' | 'Obsolete';
  file?: UploadedFileRef;
  revisions: DocumentRevision[];
  isDemo: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  module: string;
  entityId: string;
  details: string;
}

export interface SystemConfig {
  requireVerificationBeforeCloseCapa: boolean;
  requireEvidenceBeforeCloseCapa: boolean;
  capaWarningDays: number;
  certificateWarningDays: number;
  documentWarningDays: number;
  referenceToday: string;
}

export interface IsoDatabase {
  users: AppUser[];
  vendors: Vendor[];
  standards: IsoStandard[];
  auditPlans: AuditPlan[];
  audits: AuditRecord[];
  ncs: NonConformity[];
  capas: CapaRecord[];
  documents: IsoDocument[];
  auditLogs: AuditLogEntry[];
  config: SystemConfig;
}
