import type {
  AppUser,
  IsoDatabase,
  SystemConfig,
  UploadedFileRef,
} from '../types/iso';

let activeUserId = 'usr-admin';

export function setActiveApiUserId(userId: string) {
  activeUserId = userId;
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('x-user-id', activeUserId);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi kết nối (${res.status})`);
  }
  return data as T;
}

export async function uploadFileToServer(file: File): Promise<UploadedFileRef> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'x-user-id': activeUserId,
    },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Tải tệp tin thất bại');
  }
  return data.file as UploadedFileRef;
}

export function formatDateVi(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const d1 = new Date(fromIso.slice(0, 10)).getTime();
  const d2 = new Date(toIso.slice(0, 10)).getTime();
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

export interface ComputedAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  timeLabel: string;
  targetTab: string;
  vendorId?: string;
}

export function computeSystemAlerts(db: IsoDatabase): ComputedAlert[] {
  const today = db.config.referenceToday;
  const alerts: ComputedAlert[] = [];

  const vendorName = (id: string) =>
    db.vendors.find((v) => v.id === id)?.name || id;
  const stdCode = (id: string) =>
    db.standards.find((s) => s.id === id)?.code || id;

  // 1. Overdue NCs
  const overdueNcs = db.ncs.filter(
    (n) => n.status !== 'Closed' && daysBetween(today, n.deadline) < 0
  );
  if (overdueNcs.length > 0) {
    const first = overdueNcs[0];
    alerts.push({
      id: `al-nc-overdue-${first.id}`,
      severity: 'critical',
      title: `${overdueNcs.length} NC quá hạn tại ${vendorName(first.vendorId)} (${stdCode(first.standardId)})`,
      timeLabel: 'Hôm nay',
      targetTab: 'nc',
      vendorId: first.vendorId,
    });
  }

  // 2. Recurrent NCs
  const recurrentNcs = db.ncs.filter((n) => n.status !== 'Closed' && n.isRecurrent);
  if (recurrentNcs.length > 0) {
    alerts.push({
      id: 'al-nc-recurrent',
      severity: 'critical',
      title: `${recurrentNcs.length} NC tái diễn cần phân tích nguyên nhân sâu`,
      timeLabel: 'Ưu tiên cao',
      targetTab: 'nc',
    });
  }

  // 3. CAPAs due soon
  const dueSoonCapas = db.capas.filter((c) => {
    if (c.status === 'Closed') return false;
    const diff = daysBetween(today, c.dueDate);
    return diff >= 0 && diff <= db.config.capaWarningDays;
  });
  if (dueSoonCapas.length > 0) {
    const vList = Array.from(new Set(dueSoonCapas.map((c) => vendorName(c.vendorId)))).join(', ');
    const minDays = Math.min(...dueSoonCapas.map((c) => daysBetween(today, c.dueDate)));
    alerts.push({
      id: 'al-capa-soon',
      severity: 'warning',
      title: `${dueSoonCapas.length} CAPA sắp đến hạn (${vList})`,
      timeLabel: minDays === 0 ? 'Hôm nay' : `Trong ${minDays} ngày`,
      targetTab: 'capa',
    });
  }

  // 4. CAPAs pending verification
  const pendingVerifyCapas = db.capas.filter(
    (c) => c.status !== 'Closed' && c.status === 'Pending Verification'
  );
  if (pendingVerifyCapas.length > 0) {
    alerts.push({
      id: 'al-capa-verify',
      severity: 'warning',
      title: `${pendingVerifyCapas.length} CAPA chờ Auditor xác minh hiệu lực`,
      timeLabel: 'Chờ duyệt',
      targetTab: 'capa',
    });
  }

  // 5. Upcoming audits
  const upcomingPlans = db.auditPlans
    .filter((p) => p.status === 'Planned' && daysBetween(today, p.startDate) >= 0)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (upcomingPlans.length > 0) {
    const nextPlan = upcomingPlans[0];
    const diff = daysBetween(today, nextPlan.startDate);
    alerts.push({
      id: `al-plan-${nextPlan.id}`,
      severity: 'info',
      title: `Đánh giá ${stdCode(nextPlan.standardId)} tại ${vendorName(nextPlan.vendorId)} (${formatDateVi(nextPlan.startDate)})`,
      timeLabel: diff === 0 ? 'Hôm nay' : `Trong ${diff} ngày`,
      targetTab: 'plans',
      vendorId: nextPlan.vendorId,
    });
  }

  // 6. Expiring Certificates & Expired Docs
  const expiringCerts = db.vendors.flatMap((v) =>
    v.certificates
      .filter((c) => daysBetween(today, c.expiryDate) <= db.config.certificateWarningDays)
      .map((c) => ({ vendor: v, cert: c }))
  );
  if (expiringCerts.length > 0) {
    const first = expiringCerts[0];
    const dLeft = daysBetween(today, first.cert.expiryDate);
    alerts.push({
      id: `al-cert-${first.cert.id}`,
      severity: dLeft < 0 ? 'critical' : 'warning',
      title: `Chứng chỉ ${first.cert.standardCode} của ${first.vendor.name} ${dLeft < 0 ? 'đã hết hạn' : `còn ${dLeft} ngày hết hạn`}`,
      timeLabel: formatDateVi(first.cert.expiryDate),
      targetTab: 'vendors',
      vendorId: first.vendor.id,
    });
  }

  const expiredDocs = db.documents.filter(
    (d) => d.expiryDate && daysBetween(today, d.expiryDate) <= db.config.documentWarningDays
  );
  if (expiredDocs.length > 0) {
    alerts.push({
      id: 'al-docs-exp',
      severity: 'warning',
      title: `${expiredDocs.length} tài liệu ISO hết hiệu lực / sắp hết hạn`,
      timeLabel: 'Cần rà soát',
      targetTab: 'documents',
    });
  }

  return alerts;
}

export function getRolePermissions(user: AppUser, config: SystemConfig) {
  const r = user.role;
  return {
    canManageSystem: r === 'Master Admin',
    canManageStandards: r === 'Master Admin',
    canAddVendor: r === 'Master Admin',
    canPlanAudit: r === 'Master Admin' || r === 'ISO Auditor',
    canExecuteAudit: r === 'Master Admin' || r === 'ISO Auditor',
    canCreateNc: r === 'Master Admin' || r === 'ISO Auditor',
    canVerifyCapa: r === 'Master Admin' || r === 'ISO Auditor',
    canUpdateVendorCapa:
      r === 'Master Admin' ||
      r === 'ISO Auditor' ||
      r === 'Vendor Admin' ||
      r === 'Vendor Staff',
    canUploadDocuments: r !== 'Outsourcing Management',
    isReadOnlyMgmt: r === 'Outsourcing Management',
    requireVerifyToClose: config.requireVerificationBeforeCloseCapa,
  };
}
