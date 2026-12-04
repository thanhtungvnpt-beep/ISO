import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { createSeedDatabase } from './src/data/seedDatabase.ts';
import type {
  AppUser,
  AuditLogEntry,
  AuditPlan,
  AuditRecord,
  CapaRecord,
  IsoDatabase,
  IsoDocument,
  IsoStandard,
  NonConformity,
  SystemConfig,
  UploadedFileRef,
  UserRole,
  Vendor,
} from './src/types/iso.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'oos-iso-db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function loadDatabase(): IsoDatabase {
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(raw) as IsoDatabase;
    } catch (err) {
      console.error('Failed to read DB file, seeding fresh DB:', err);
    }
  }
  const seed = createSeedDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf-8');
  return seed;
}

let db: IsoDatabase = loadDatabase();

function saveDatabase() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function addAuditLog(
  user: AppUser,
  action: string,
  module: string,
  entityId: string,
  details: string
) {
  const entry: AuditLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action,
    module,
    entityId,
    details,
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

function getRequestUser(req: express.Request): AppUser {
  const userId = req.header('x-user-id') || 'usr-admin';
  const found = db.users.find((u) => u.id === userId && u.active);
  return found || db.users[0];
}

function hasRole(user: AppUser, allowed: UserRole[]): boolean {
  return allowed.includes(user.role);
}

function checkVendorScope(user: AppUser, vendorId?: string): boolean {
  if (user.role === 'Vendor Admin' || user.role === 'Vendor Staff') {
    return Boolean(vendorId && user.scopedVendorId === vendorId);
  }
  return true;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/uploads', express.static(UPLOAD_DIR));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  // Fetch full state (scoped by user role)
  app.get('/api/state', (req, res) => {
    const user = getRequestUser(req);
    const isVendorScoped = user.role === 'Vendor Admin' || user.role === 'Vendor Staff';
    const vId = user.scopedVendorId;

    const scopedDb: IsoDatabase = {
      ...db,
      vendors: isVendorScoped ? db.vendors.filter((v) => v.id === vId) : db.vendors,
      auditPlans: isVendorScoped ? db.auditPlans.filter((p) => p.vendorId === vId) : db.auditPlans,
      audits: isVendorScoped ? db.audits.filter((a) => a.vendorId === vId) : db.audits,
      ncs: isVendorScoped ? db.ncs.filter((n) => n.vendorId === vId) : db.ncs,
      capas: isVendorScoped ? db.capas.filter((c) => c.vendorId === vId) : db.capas,
      documents: isVendorScoped ? db.documents.filter((d) => d.vendorId === vId) : db.documents,
      auditLogs: isVendorScoped
        ? db.auditLogs.filter((l) => l.userId === user.id || l.details.includes(vId || ''))
        : db.auditLogs,
    };
    res.json({ currentUser: user, database: scopedDb });
  });

  // Switch/Login session log
  app.post('/api/auth/session', (req, res) => {
    const { userId } = req.body as { userId: string };
    const found = db.users.find((u) => u.id === userId && u.active);
    if (!found) {
      res.status(404).json({ error: 'Tài khoản không tồn tại hoặc đã bị khóa.' });
      return;
    }
    addAuditLog(found, 'USER_SWITCH', 'Phân quyền', found.id, `Đăng nhập / chuyển phiên làm việc sang ${found.name} (${found.role}).`);
    saveDatabase();
    res.json({ currentUser: found });
  });

  // File Upload endpoint
  app.post('/api/upload', upload.single('file'), (req, res) => {
    const user = getRequestUser(req);
    if (!req.file) {
      res.status(400).json({ error: 'Vui lòng chọn tệp tin để tải lên.' });
      return;
    }
    const ref: UploadedFileRef = {
      id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
      url: `/uploads/${req.file.filename}`,
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedAt: new Date().toISOString(),
      uploadedBy: user.name,
    };
    addAuditLog(user, 'UPLOAD_FILE', 'Hồ sơ & Bằng chứng', ref.id, `Tải lên tệp: ${ref.name}`);
    saveDatabase();
    res.json({ file: ref });
  });

  // --- VENDORS ---
  app.post('/api/vendors', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin mới được phép thêm nhà máy Vendor mới.' });
      return;
    }
    const payload = req.body as Partial<Vendor>;
    if (!payload.code || !payload.name) {
      res.status(400).json({ error: 'Mã và tên Vendor là bắt buộc.' });
      return;
    }
    const newVendor: Vendor = {
      id: `vnd-${payload.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`,
      code: payload.code.trim().toUpperCase(),
      name: payload.name.trim(),
      address: payload.address || '',
      managerName: payload.managerName || '',
      managerPhone: payload.managerPhone || '',
      qmrName: payload.qmrName || '',
      qmrEmail: payload.qmrEmail || '',
      applicableStandardIds: payload.applicableStandardIds || [],
      certificates: payload.certificates || [],
      complianceScore: payload.complianceScore ?? 100,
      trend: payload.trend || 'flat',
      isDemo: false,
    };
    db.vendors.push(newVendor);
    addAuditLog(user, 'CREATE_VENDOR', 'Nhà máy / Vendor', newVendor.id, `Thêm nhà máy Vendor mới: ${newVendor.name} (${newVendor.code}).`);
    saveDatabase();
    res.json({ vendor: newVendor });
  });

  app.put('/api/vendors/:id', (req, res) => {
    const user = getRequestUser(req);
    const { id } = req.params;
    if (!hasRole(user, ['Master Admin', 'Vendor Admin']) || !checkVendorScope(user, id)) {
      res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa thông tin Vendor này.' });
      return;
    }
    const idx = db.vendors.findIndex((v) => v.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy Vendor.' });
      return;
    }
    const updates = req.body as Partial<Vendor>;
    // Only Master Admin can change applicableStandardIds
    if (updates.applicableStandardIds && user.role !== 'Master Admin') {
      delete updates.applicableStandardIds;
    }
    db.vendors[idx] = { ...db.vendors[idx], ...updates, id };
    addAuditLog(user, 'UPDATE_VENDOR', 'Nhà máy / Vendor', id, `Cập nhật thông tin / chứng chỉ / tiêu chuẩn áp dụng cho Vendor ${db.vendors[idx].name}.`);
    saveDatabase();
    res.json({ vendor: db.vendors[idx] });
  });

  // --- ISO STANDARDS ---
  app.post('/api/standards', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin được phép thêm tiêu chuẩn ISO.' });
      return;
    }
    const payload = req.body as Partial<IsoStandard>;
    if (!payload.code || !payload.name) {
      res.status(400).json({ error: 'Mã và tên tiêu chuẩn ISO là bắt buộc.' });
      return;
    }
    const std: IsoStandard = {
      id: `iso-${Date.now()}`,
      code: payload.code.trim(),
      name: payload.name.trim(),
      shortVi: payload.shortVi || payload.code.trim(),
      description: payload.description || '',
      auditCycleMonths: payload.auditCycleMonths || 12,
      versions: payload.versions || [
        { version: '2026', effectiveDate: new Date().toISOString().slice(0, 10), status: 'Active', notes: 'Phiên bản mới' },
      ],
      clauses: payload.clauses || [],
      isDemo: false,
    };
    db.standards.push(std);
    addAuditLog(user, 'CREATE_STANDARD', 'Hệ thống ISO', std.id, `Thêm tiêu chuẩn ISO mới: ${std.code} – ${std.name}`);
    saveDatabase();
    res.json({ standard: std });
  });

  app.put('/api/standards/:id', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin được phép cấu hình tiêu chuẩn ISO, điều khoản và trọng số.' });
      return;
    }
    const { id } = req.params;
    const idx = db.standards.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy tiêu chuẩn ISO.' });
      return;
    }
    db.standards[idx] = { ...db.standards[idx], ...(req.body as Partial<IsoStandard>), id };
    addAuditLog(user, 'UPDATE_STANDARD', 'Hệ thống ISO', id, `Cập nhật cấu trúc Clause/Requirement/Phiên bản cho ${db.standards[idx].code}.`);
    saveDatabase();
    res.json({ standard: db.standards[idx] });
  });

  // --- AUDIT PLANS ---
  app.post('/api/audit-plans', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin', 'ISO Auditor'])) {
      res.status(403).json({ error: 'Chỉ Master Admin hoặc ISO Auditor được phép lập kế hoạch Audit.' });
      return;
    }
    const p = req.body as Partial<AuditPlan>;
    if (!p.vendorId || !p.standardId || !p.startDate || !p.endDate) {
      res.status(400).json({ error: 'Vui lòng điền đầy đủ Vendor, Tiêu chuẩn ISO và Thời gian.' });
      return;
    }
    const plan: AuditPlan = {
      id: `pln-${Date.now()}`,
      code: `PLN-${new Date().getFullYear()}-${String(db.auditPlans.length + 1).padStart(3, '0')}`,
      period: p.period || '2026 - Q4',
      planCycle: p.planCycle || 'Quý',
      vendorId: p.vendorId,
      standardId: p.standardId,
      auditType: p.auditType || 'Đánh giá định kỳ',
      scope: p.scope || 'Đánh giá toàn diện theo chuẩn áp dụng',
      auditorId: p.auditorId || user.id,
      auditorName: p.auditorName || user.name,
      startDate: p.startDate,
      endDate: p.endDate,
      status: p.status || 'Planned',
      isDemo: false,
    };
    db.auditPlans.unshift(plan);
    addAuditLog(user, 'CREATE_PLAN', 'Kế hoạch & Thực hiện', plan.id, `Tạo kế hoạch Audit ${plan.code} (${plan.period}).`);
    saveDatabase();
    res.json({ plan });
  });

  app.put('/api/audit-plans/:id', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin', 'ISO Auditor'])) {
      res.status(403).json({ error: 'Không có quyền cập nhật kế hoạch Audit.' });
      return;
    }
    const idx = db.auditPlans.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy kế hoạch.' });
      return;
    }
    db.auditPlans[idx] = { ...db.auditPlans[idx], ...(req.body as Partial<AuditPlan>), id: req.params.id };
    addAuditLog(user, 'UPDATE_PLAN', 'Kế hoạch & Thực hiện', req.params.id, `Cập nhật trạng thái kế hoạch ${db.auditPlans[idx].code} → ${db.auditPlans[idx].status}.`);
    saveDatabase();
    res.json({ plan: db.auditPlans[idx] });
  });

  // --- AUDITS ---
  app.post('/api/audits', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin', 'ISO Auditor'])) {
      res.status(403).json({ error: 'Chỉ Master Admin hoặc ISO Auditor được phép tạo cuộc đánh giá Audit.' });
      return;
    }
    const body = req.body as Partial<AuditRecord>;
    if (!body.vendorId || !body.standardId) {
      res.status(400).json({ error: 'Vui lòng chọn Vendor và Tiêu chuẩn ISO.' });
      return;
    }
    const std = db.standards.find((s) => s.id === body.standardId);
    const activeVer = std?.versions.find((v) => v.status === 'Active')?.version || std?.versions[0]?.version || '2015';
    const findings =
      body.findings && body.findings.length > 0
        ? body.findings
        : (std?.clauses || []).flatMap((cl) =>
            cl.requirements.map((rq) => ({
              id: `fnd-${Date.now()}-${rq.id}`,
              requirementId: rq.id,
              clauseNumber: cl.clauseNumber,
              requirementCode: rq.code,
              requirementTitle: rq.title,
              weight: rq.weight,
              result: '' as const,
              auditorComment: '',
              evidenceFiles: [],
              updatedBy: user.name,
              updatedAt: new Date().toISOString(),
            }))
          );

    const newAudit: AuditRecord = {
      id: `aud-${Date.now()}`,
      code: `AUD-2026-${String(db.audits.length + 1).padStart(3, '0')}`,
      planId: body.planId,
      vendorId: body.vendorId,
      standardId: body.standardId,
      standardVersion: body.standardVersion || activeVer,
      period: body.period || '2026 - Q4',
      auditDate: body.auditDate || db.config.referenceToday,
      auditorId: user.id,
      auditorName: user.name,
      scope: body.scope || 'Đánh giá hiện trường nhà máy',
      status: 'In Progress',
      score: 100,
      findings,
      summaryComment: body.summaryComment || '',
      history: [
        {
          timestamp: new Date().toISOString(),
          actor: user.name,
          action: 'Tạo phiên đánh giá Audit',
          note: `Khởi tạo đánh giá ${std?.code || body.standardId} (${activeVer}).`,
        },
      ],
      isDemo: false,
    };

    db.audits.unshift(newAudit);
    if (body.planId) {
      const pIdx = db.auditPlans.findIndex((p) => p.id === body.planId);
      if (pIdx !== -1) db.auditPlans[pIdx].status = 'In Progress';
    }
    addAuditLog(user, 'CREATE_AUDIT', 'Đánh giá (Audit)', newAudit.id, `Tạo phiên đánh giá ${newAudit.code}.`);
    saveDatabase();
    res.json({ audit: newAudit });
  });

  app.put('/api/audits/:id', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin', 'ISO Auditor'])) {
      res.status(403).json({ error: 'Chỉ ISO Auditor hoặc Master Admin mới được cập nhật kết quả đánh giá.' });
      return;
    }
    const idx = db.audits.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy phiên đánh giá.' });
      return;
    }
    const current = db.audits[idx];
    const incoming = req.body as Partial<AuditRecord> & { publish?: boolean };
    const findings = incoming.findings || current.findings;

    // Calculate weighted score
    let totalWeight = 0;
    let earnedWeight = 0;
    for (const f of findings) {
      if (!f.result || f.result === 'N/A') continue;
      totalWeight += f.weight || 10;
      if (f.result === 'C') earnedWeight += f.weight || 10;
      else if (f.result === 'OFI' || f.result === 'Observation') earnedWeight += (f.weight || 10) * 0.9;
      else if (f.result === 'Minor NC') earnedWeight += (f.weight || 10) * 0.6;
      else if (f.result === 'Major NC') earnedWeight += 0;
    }
    const computedScore = totalWeight > 0 ? Number(((earnedWeight / totalWeight) * 100).toFixed(1)) : 100;

    const isPublishing = incoming.publish === true || (incoming.status === 'Completed' && current.status !== 'Completed');
    const createdNcs: NonConformity[] = [];

    if (isPublishing) {
      const unrated = findings.filter((f) => !f.result);
      if (unrated.length > 0) {
        res.status(400).json({ error: `Vui lòng đánh giá đầy đủ ${unrated.length} yêu cầu còn trống trước khi phát hành báo cáo.` });
        return;
      }

      // Auto-create NCs for Minor NC / Major NC findings not yet linked
      const vendor = db.vendors.find((v) => v.id === current.vendorId);
      for (const f of findings) {
        if (f.result === 'Minor NC' || f.result === 'Major NC') {
          const existingNc = db.ncs.find(
            (n) => n.auditId === current.id && n.clauseNumber === f.clauseNumber && n.description.includes(f.requirementCode)
          );
          if (!existingNc) {
            const ncNum = db.ncs.length + 1;
            const ncCode = `NC-2026-${String(ncNum + 10).padStart(3, '0')}`;
            const deadlineDate = new Date(db.config.referenceToday);
            deadlineDate.setDate(deadlineDate.getDate() + (f.result === 'Major NC' ? 7 : 14));
            const newNc: NonConformity = {
              id: `nc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              ncCode,
              vendorId: current.vendorId,
              standardId: current.standardId,
              clauseNumber: f.clauseNumber,
              auditId: current.id,
              description: `[${f.requirementCode}] ${f.auditorComment || f.requirementTitle}`,
              severity: f.result === 'Major NC' ? 'Major' : 'Minor',
              detectedDate: current.auditDate,
              assigneeName: vendor?.qmrName || 'QMR Vendor',
              deadline: deadlineDate.toISOString().slice(0, 10),
              status: 'Open',
              evidenceFiles: f.evidenceFiles || [],
              isRecurrent: false,
              isDemo: false,
            };
            db.ncs.unshift(newNc);
            createdNcs.push(newNc);

            // Create corresponding CAPA item
            const newCapa: CapaRecord = {
              id: `capa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              capaCode: `CAPA-2026-${String(db.capas.length + 1).padStart(3, '0')}`,
              ncId: newNc.id,
              ncCode: newNc.ncCode,
              vendorId: newNc.vendorId,
              standardId: newNc.standardId,
              method: '5 WHY',
              fiveWhy: { why1: '', why2: '', why3: '', why4: '', why5: '' },
              fishbone: { man: '', machine: '', material: '', method: '', measurement: '', environment: '' },
              rootCauseSummary: '',
              correctiveAction: '',
              preventiveAction: '',
              assigneeName: newNc.assigneeName,
              dueDate: newNc.deadline,
              status: 'Open',
              evidenceFiles: [],
              verificationStatus: 'Pending',
              isDemo: false,
            };
            db.capas.unshift(newCapa);
          }
        }
      }

      if (current.planId) {
        const pIdx = db.auditPlans.findIndex((p) => p.id === current.planId);
        if (pIdx !== -1) db.auditPlans[pIdx].status = 'Completed';
      }

      // Update vendor compliance score (weighted blend with recent audit)
      const vIdx = db.vendors.findIndex((v) => v.id === current.vendorId);
      if (vIdx !== -1) {
        const oldScore = db.vendors[vIdx].complianceScore;
        const blended = Number(((oldScore * 0.7) + (computedScore * 0.3)).toFixed(1));
        db.vendors[vIdx].trend = blended > oldScore ? 'up' : blended < oldScore ? 'down' : 'flat';
        db.vendors[vIdx].complianceScore = blended;
      }
    }

    const updatedAudit: AuditRecord = {
      ...current,
      ...incoming,
      findings,
      score: computedScore,
      status: isPublishing ? 'Completed' : (incoming.status || current.status),
      publishedAt: isPublishing ? new Date().toISOString() : current.publishedAt,
      history: [
        ...current.history,
        {
          timestamp: new Date().toISOString(),
          actor: user.name,
          action: isPublishing ? 'Phát hành báo cáo Audit' : 'Lưu kết quả đánh giá',
          note: isPublishing
            ? `Điểm tuân thủ: ${computedScore}%. Tự động tạo ${createdNcs.length} NC.`
            : 'Cập nhật tiến độ đánh giá từng yêu cầu.',
        },
      ],
    };

    db.audits[idx] = updatedAudit;
    addAuditLog(
      user,
      isPublishing ? 'PUBLISH_AUDIT' : 'UPDATE_AUDIT',
      'Đánh giá (Audit)',
      updatedAudit.id,
      `${isPublishing ? 'Phát hành báo cáo' : 'Cập nhật'} ${updatedAudit.code} (${computedScore}%).`
    );
    saveDatabase();
    res.json({ audit: updatedAudit, createdNcs });
  });

  // --- NON-CONFORMITY (NC) ---
  app.post('/api/ncs', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin', 'ISO Auditor'])) {
      res.status(403).json({ error: 'Chỉ Master Admin hoặc ISO Auditor được phép ghi nhận điểm không phù hợp (NC).' });
      return;
    }
    const b = req.body as Partial<NonConformity>;
    if (!b.vendorId || !b.standardId || !b.description) {
      res.status(400).json({ error: 'Thiếu thông tin Vendor, Tiêu chuẩn ISO hoặc Nội dung không phù hợp.' });
      return;
    }
    const newNc: NonConformity = {
      id: `nc-${Date.now()}`,
      ncCode: `NC-2026-${String(db.ncs.length + 1).padStart(3, '0')}`,
      vendorId: b.vendorId,
      standardId: b.standardId,
      clauseNumber: b.clauseNumber || '8.1',
      auditId: b.auditId,
      description: b.description,
      severity: b.severity || 'Minor',
      detectedDate: b.detectedDate || db.config.referenceToday,
      assigneeName: b.assigneeName || 'QMR Vendor',
      deadline: b.deadline || '2026-12-18',
      status: b.status || 'Open',
      evidenceFiles: b.evidenceFiles || [],
      isRecurrent: Boolean(b.isRecurrent),
      isDemo: false,
    };
    db.ncs.unshift(newNc);

    // Auto create linked CAPA
    const newCapa: CapaRecord = {
      id: `capa-${Date.now()}`,
      capaCode: `CAPA-2026-${String(db.capas.length + 1).padStart(3, '0')}`,
      ncId: newNc.id,
      ncCode: newNc.ncCode,
      vendorId: newNc.vendorId,
      standardId: newNc.standardId,
      method: '5 WHY',
      fiveWhy: { why1: '', why2: '', why3: '', why4: '', why5: '' },
      fishbone: { man: '', machine: '', material: '', method: '', measurement: '', environment: '' },
      rootCauseSummary: '',
      correctiveAction: '',
      preventiveAction: '',
      assigneeName: newNc.assigneeName,
      dueDate: newNc.deadline,
      status: 'Open',
      evidenceFiles: [],
      verificationStatus: 'Pending',
      isDemo: false,
    };
    db.capas.unshift(newCapa);

    addAuditLog(user, 'CREATE_NC', 'Không phù hợp (NC)', newNc.id, `Ghi nhận ${newNc.ncCode} (${newNc.severity}) và khởi tạo ${newCapa.capaCode}.`);
    saveDatabase();
    res.json({ nc: newNc, capa: newCapa });
  });

  app.put('/api/ncs/:id', (req, res) => {
    const user = getRequestUser(req);
    const idx = db.ncs.findIndex((n) => n.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy NC.' });
      return;
    }
    const nc = db.ncs[idx];
    if (!checkVendorScope(user, nc.vendorId) || user.role === 'Outsourcing Management') {
      res.status(403).json({ error: 'Bạn không có quyền cập nhật NC này.' });
      return;
    }
    const updates = req.body as Partial<NonConformity>;
    if (updates.status === 'Closed' && !hasRole(user, ['Master Admin', 'ISO Auditor'])) {
      res.status(403).json({ error: 'Chỉ ISO Auditor hoặc Master Admin mới được phép đóng NC sau khi xác minh.' });
      return;
    }
    db.ncs[idx] = { ...nc, ...updates, id: nc.id };
    addAuditLog(user, 'UPDATE_NC', 'Không phù hợp (NC)', nc.id, `Cập nhật ${nc.ncCode} → Trạng thái: ${db.ncs[idx].status}.`);
    saveDatabase();
    res.json({ nc: db.ncs[idx] });
  });

  // --- CAPA ---
  app.put('/api/capas/:id', (req, res) => {
    const user = getRequestUser(req);
    const idx = db.capas.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ CAPA.' });
      return;
    }
    const existing = db.capas[idx];
    if (!checkVendorScope(user, existing.vendorId) || user.role === 'Outsourcing Management') {
      res.status(403).json({ error: 'Bạn không có quyền cập nhật hồ sơ CAPA này.' });
      return;
    }

    const updates = req.body as Partial<CapaRecord>;

    // Only Auditor or Master Admin can set verificationStatus
    if (
      updates.verificationStatus &&
      updates.verificationStatus !== existing.verificationStatus &&
      !hasRole(user, ['Master Admin', 'ISO Auditor'])
    ) {
      res.status(403).json({ error: 'Chỉ ISO Auditor hoặc Master Admin mới có quyền xác minh hiệu lực CAPA.' });
      return;
    }

    const merged: CapaRecord = {
      ...existing,
      ...updates,
      id: existing.id,
    };

    // Enforce CAPA verification gate before closing!
    if (merged.status === 'Closed') {
      if (!hasRole(user, ['Master Admin', 'ISO Auditor'])) {
        res.status(403).json({ error: 'Chỉ ISO Auditor hoặc Master Admin mới được đóng CAPA.' });
        return;
      }
      if (db.config.requireVerificationBeforeCloseCapa && merged.verificationStatus !== 'Verified Effective') {
        res.status(400).json({
          error: 'Không thể đóng CAPA: Hệ thống yêu cầu Auditor xác nhận hiệu lực (Verified Effective) trước khi đóng.',
        });
        return;
      }
      if (!merged.rootCauseSummary?.trim() || !merged.correctiveAction?.trim()) {
        res.status(400).json({
          error: 'Không thể đóng CAPA: Thiếu phân tích nguyên nhân gốc rễ hoặc hành động khắc phục.',
        });
        return;
      }
      // Also close linked NC
      const ncIdx = db.ncs.findIndex((n) => n.id === merged.ncId);
      if (ncIdx !== -1) {
        db.ncs[ncIdx].status = 'Closed';
      }
    } else if (merged.status === 'Pending Verification') {
      const ncIdx = db.ncs.findIndex((n) => n.id === merged.ncId);
      if (ncIdx !== -1 && db.ncs[ncIdx].status !== 'Closed') {
        db.ncs[ncIdx].status = 'Pending Verification';
      }
    }

    if (updates.verificationStatus === 'Verified Effective' && !merged.verifiedAt) {
      merged.verifiedBy = user.name;
      merged.verifiedAt = new Date().toISOString();
    }

    db.capas[idx] = merged;
    addAuditLog(
      user,
      'UPDATE_CAPA',
      'Hành động khắc phục (CAPA)',
      merged.id,
      `Cập nhật ${merged.capaCode} (Trạng thái: ${merged.status}, Xác minh: ${merged.verificationStatus}).`
    );
    saveDatabase();
    res.json({ capa: merged });
  });

  // --- DOCUMENTS ---
  app.post('/api/documents', (req, res) => {
    const user = getRequestUser(req);
    if (user.role === 'Outsourcing Management') {
      res.status(403).json({ error: 'Vai trò Outsourcing Management chỉ có quyền xem tài liệu.' });
      return;
    }
    const b = req.body as Partial<IsoDocument>;
    if (!b.title || !b.vendorId || !b.category) {
      res.status(400).json({ error: 'Vui lòng nhập Tên tài liệu, Phân loại và Vendor.' });
      return;
    }
    if (!checkVendorScope(user, b.vendorId)) {
      res.status(403).json({ error: 'Chỉ được phép tải lên tài liệu thuộc Vendor của bạn.' });
      return;
    }
    const doc: IsoDocument = {
      id: `doc-${Date.now()}`,
      docCode: b.docCode || `DOC-${new Date().getFullYear()}-${String(db.documents.length + 1).padStart(3, '0')}`,
      title: b.title,
      category: b.category,
      vendorId: b.vendorId,
      standardId: b.standardId,
      version: b.version || 'v1.0',
      issueDate: b.issueDate || db.config.referenceToday,
      expiryDate: b.expiryDate,
      approverName: b.approverName || user.name,
      status: b.status || 'Active',
      file: b.file,
      revisions: [
        {
          version: b.version || 'v1.0',
          updatedAt: db.config.referenceToday,
          updatedBy: user.name,
          changeNote: 'Ban hành tài liệu mới.',
        },
      ],
      isDemo: false,
    };
    db.documents.unshift(doc);
    addAuditLog(user, 'CREATE_DOCUMENT', 'Hồ sơ & Tài liệu', doc.id, `Ban hành tài liệu ${doc.docCode} (${doc.title}).`);
    saveDatabase();
    res.json({ document: doc });
  });

  app.put('/api/documents/:id', (req, res) => {
    const user = getRequestUser(req);
    const idx = db.documents.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
      return;
    }
    const current = db.documents[idx];
    if (!checkVendorScope(user, current.vendorId) || user.role === 'Outsourcing Management') {
      res.status(403).json({ error: 'Không có quyền cập nhật tài liệu này.' });
      return;
    }
    const updates = req.body as Partial<IsoDocument> & { changeNote?: string };
    const revisions = [...current.revisions];
    if (updates.version && updates.version !== current.version) {
      revisions.unshift({
        version: updates.version,
        updatedAt: new Date().toISOString().slice(0, 10),
        updatedBy: user.name,
        changeNote: updates.changeNote || 'Cập nhật phiên bản mới.',
      });
    }
    db.documents[idx] = {
      ...current,
      ...updates,
      id: current.id,
      revisions,
    };
    addAuditLog(user, 'UPDATE_DOCUMENT', 'Hồ sơ & Tài liệu', current.id, `Cập nhật tài liệu ${current.docCode} (${db.documents[idx].version}).`);
    saveDatabase();
    res.json({ document: db.documents[idx] });
  });

  // --- SYSTEM CONFIG & USERS ---
  app.put('/api/config', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin mới được thay đổi cấu hình hệ thống.' });
      return;
    }
    db.config = { ...db.config, ...(req.body as Partial<SystemConfig>) };
    addAuditLog(user, 'UPDATE_CONFIG', 'Cấu hình hệ thống', 'config', 'Cập nhật quy tắc xác minh CAPA và ngưỡng cảnh báo.');
    saveDatabase();
    res.json({ config: db.config });
  });

  app.post('/api/users', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin mới được tạo tài khoản người dùng.' });
      return;
    }
    const b = req.body as Partial<AppUser>;
    if (!b.name || !b.email || !b.role) {
      res.status(400).json({ error: 'Tên, Email và Vai trò là bắt buộc.' });
      return;
    }
    const newUser: AppUser = {
      id: `usr-${Date.now()}`,
      name: b.name,
      email: b.email,
      role: b.role,
      scopedVendorId: b.scopedVendorId || null,
      title: b.title || b.role,
      active: true,
    };
    db.users.push(newUser);
    addAuditLog(user, 'CREATE_USER', 'Cấu hình hệ thống', newUser.id, `Tạo tài khoản ${newUser.name} (${newUser.role}).`);
    saveDatabase();
    res.json({ user: newUser });
  });

  app.put('/api/users/:id', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin mới được phân quyền tài khoản.' });
      return;
    }
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }
    db.users[idx] = { ...db.users[idx], ...(req.body as Partial<AppUser>), id: req.params.id };
    addAuditLog(user, 'UPDATE_USER', 'Cấu hình hệ thống', req.params.id, `Cập nhật phân quyền cho ${db.users[idx].name} → ${db.users[idx].role}.`);
    saveDatabase();
    res.json({ user: db.users[idx] });
  });

  // Reset Demo Data
  app.post('/api/reset-demo', (req, res) => {
    const user = getRequestUser(req);
    if (!hasRole(user, ['Master Admin'])) {
      res.status(403).json({ error: 'Chỉ Master Admin được phép khôi phục dữ liệu mẫu.' });
      return;
    }
    db = createSeedDatabase();
    saveDatabase();
    res.json({ ok: true, database: db });
  });

  // Vite middleware in dev / static dist in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OOS ISO – ISO VENDOR MANAGEMENT PRO running at http://localhost:${PORT}`);
  });
}

startServer();
