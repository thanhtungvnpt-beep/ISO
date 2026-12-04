import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileUp,
  Paperclip,
  Plus,
  Save,
  Send,
  X,
} from 'lucide-react';
import type {
  AppUser,
  AuditItemFinding,
  AuditRecord,
  AuditResultCode,
  IsoDatabase,
} from '../types/iso';
import {
  apiRequest,
  formatDateVi,
  getRolePermissions,
  uploadFileToServer,
} from '../utils/api';

interface AuditExecutionModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  activeAuditId: string | null;
  onSelectAudit: (id: string | null) => void;
  preselectedVendorId?: string | null;
  onRefresh: () => Promise<void>;
}

const RESULT_OPTIONS: { code: AuditResultCode; label: string; cls: string }[] = [
  { code: 'C', label: 'Conformity (C) – Đạt', cls: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15' },
  { code: 'Minor NC', label: 'Minor NC – KPH nhẹ', cls: 'text-amber-400 border-amber-500/40 bg-amber-500/15' },
  { code: 'Major NC', label: 'Major NC – KPH nghiêm trọng', cls: 'text-red-400 border-red-500/40 bg-red-500/15' },
  { code: 'Observation', label: 'Observation – Quan sát', cls: 'text-sky-300 border-sky-500/40 bg-sky-500/15' },
  { code: 'OFI', label: 'OFI – Cơ hội cải tiến', cls: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/15' },
  { code: 'N/A', label: 'Not Applicable – Không áp dụng', cls: 'text-slate-400 border-slate-600 bg-slate-800/40' },
];

export const AuditExecutionModule: React.FC<AuditExecutionModuleProps> = ({
  db,
  currentUser,
  activeAuditId,
  onSelectAudit,
  preselectedVendorId,
  onRefresh,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const [showCreate, setShowCreate] = useState(Boolean(preselectedVendorId));
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Audit Form
  const [createForm, setCreateForm] = useState({
    vendorId: preselectedVendorId || db.vendors[0]?.id || '',
    standardId: db.standards[0]?.id || '',
    period: '2026 - Q4',
    auditDate: db.config.referenceToday,
    scope: 'Đánh giá hiện trường dây chuyền sản xuất & hồ sơ ISO',
  });

  const activeAudit = useMemo(
    () => db.audits.find((a) => a.id === activeAuditId) || null,
    [db.audits, activeAuditId]
  );

  // Local editable findings state synced when activeAudit changes
  const [draftFindings, setDraftFindings] = useState<AuditItemFinding[] | null>(null);
  const [draftSummary, setDraftSummary] = useState<string>('');

  const currentFindings = draftFindings || activeAudit?.findings || [];
  const currentSummary = draftFindings ? draftSummary : activeAudit?.summaryComment || '';

  const openAuditEditor = (audit: AuditRecord) => {
    setDraftFindings(audit.findings.map((f) => ({ ...f })));
    setDraftSummary(audit.summaryComment || '');
    setFeedback(null);
    onSelectAudit(audit.id);
  };

  const handleCreateAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ audit: AuditRecord }>('/api/audits', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      setShowCreate(false);
      await onRefresh();
      openAuditEditor(res.audit);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi tạo Audit' });
    } finally {
      setSaving(false);
    }
  };

  const updateFinding = (findingId: string, patch: Partial<AuditItemFinding>) => {
    if (!activeAudit) return;
    const base = draftFindings || activeAudit.findings;
    const next = base.map((f) =>
      f.id === findingId
        ? { ...f, ...patch, updatedBy: currentUser.name, updatedAt: new Date().toISOString() }
        : f
    );
    setDraftFindings(next);
  };

  const handleEvidenceUpload = async (findingId: string, file: File) => {
    setUploadingId(findingId);
    try {
      const uploaded = await uploadFileToServer(file);
      const base = draftFindings || activeAudit?.findings || [];
      const target = base.find((f) => f.id === findingId);
      if (target) {
        updateFinding(findingId, {
          evidenceFiles: [...target.evidenceFiles, uploaded],
        });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi upload bằng chứng' });
    } finally {
      setUploadingId(null);
    }
  };

  const handleSaveAudit = async (publish: boolean) => {
    if (!activeAudit) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ audit: AuditRecord; createdNcs: unknown[] }>(
        `/api/audits/${activeAudit.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            findings: currentFindings,
            summaryComment: currentSummary,
            publish,
          }),
        }
      );
      setDraftFindings(res.audit.findings);
      setDraftSummary(res.audit.summaryComment);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: publish
          ? `Đã phát hành báo cáo ${res.audit.code} (${res.audit.score}%). Tự động ghi nhận ${res.createdNcs.length} NC mới.`
          : 'Đã lưu nháp kết quả đánh giá.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi lưu Audit' });
    } finally {
      setSaving(false);
    }
  };

  const selectedVendorForCreate = db.vendors.find((v) => v.id === createForm.vendorId);
  const isStdAssignedToVendor = selectedVendorForCreate?.applicableStandardIds.includes(
    createForm.standardId
  );

  // Active Audit Workspace
  if (activeAudit) {
    const vendor = db.vendors.find((v) => v.id === activeAudit.vendorId);
    const std = db.standards.find((s) => s.id === activeAudit.standardId);
    const isCompleted = activeAudit.status === 'Completed';

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setDraftFindings(null);
                onSelectAudit(null);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081523] hover:bg-[#102942] border border-[#1a4369] text-xs font-medium text-cyan-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Danh sách Audit</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">
                  {activeAudit.code} · {vendor?.name} ({std?.code}:{activeAudit.standardVersion})
                </h2>
                <span
                  className={`text-xs font-semibold ${
                    isCompleted ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {isCompleted ? 'Đã phát hành' : 'Đang đánh giá'}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Ngày đánh giá: {formatDateVi(activeAudit.auditDate)} · Auditor: {activeAudit.auditorName} · Điểm hiện tại:{' '}
                <strong className="text-cyan-300 font-mono-tabular">{activeAudit.score}%</strong>
              </div>
            </div>
          </div>

          {!isCompleted && perms.canExecuteAudit && (
            <div className="flex items-center gap-2">
              <button
                disabled={saving}
                onClick={() => handleSaveAudit(false)}
                className="px-3.5 py-2 rounded-lg bg-[#0e2d4a] hover:bg-[#143d63] border border-cyan-400/40 text-xs font-semibold text-cyan-200 flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu tiến độ</span>
              </button>
              <button
                disabled={saving}
                onClick={() => handleSaveAudit(true)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Hoàn thành & Phát hành báo cáo</span>
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg border text-xs ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-red-500/15 border-red-400/40 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Checklist Requirements */}
        <section className="space-y-3">
          {currentFindings.length === 0 ? (
            <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-6 text-center text-xs text-slate-400">
              Báo cáo Audit lịch sử (Demo) được lưu tóm tắt với điểm tuân thủ {activeAudit.score}%. Tạo cuộc Audit mới để thực hiện chấm điểm chi tiết từng điều khoản.
            </div>
          ) : (
            currentFindings.map((f, idx) => {
              const reqMeta = std?.clauses
                .flatMap((c) => c.requirements)
                .find((r) => r.id === f.requirementId);
              return (
                <div
                  key={f.id}
                  className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 max-w-3xl">
                      <div className="text-xs font-mono-tabular text-cyan-300">
                        #{idx + 1} · Điều khoản {f.clauseNumber} · {f.requirementCode} (Trọng số: {f.weight}%)
                      </div>
                      <div className="text-sm font-bold text-white">{f.requirementTitle}</div>
                      {reqMeta && (
                        <div className="text-xs text-slate-300">
                          <span className="text-slate-400">Tiêu chí: </span>
                          {reqMeta.evaluationCriteria}
                          <br />
                          <span className="text-slate-400">Bằng chứng kỳ vọng: </span>
                          {reqMeta.expectedEvidence}
                        </div>
                      )}
                    </div>

                    <div className="min-w-[240px]">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Kết quả đánh giá *
                      </label>
                      <select
                        disabled={isCompleted || !perms.canExecuteAudit}
                        value={f.result}
                        onChange={(e) =>
                          updateFinding(f.id, { result: e.target.value as AuditResultCode })
                        }
                        className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white font-medium"
                      >
                        <option value="">-- Chọn kết quả --</option>
                        {RESULT_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-[#143554]">
                    <div className="lg:col-span-7">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Nhận xét của Auditor (bắt buộc chi tiết nếu có NC)
                      </label>
                      <textarea
                        rows={2}
                        disabled={isCompleted || !perms.canExecuteAudit}
                        value={f.auditorComment}
                        onChange={(e) =>
                          updateFinding(f.id, { auditorComment: e.target.value })
                        }
                        placeholder="Ghi nhận hiện trạng thực tế tại hiện trường..."
                        className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                      />
                    </div>

                    <div className="lg:col-span-5">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] text-slate-400">
                          Hình ảnh & Bằng chứng ({f.evidenceFiles.length})
                        </span>
                        {!isCompleted && perms.canExecuteAudit && (
                          <label className="text-[11px] text-cyan-300 hover:text-cyan-200 cursor-pointer flex items-center gap-1">
                            <FileUp className="w-3.5 h-3.5" />
                            <span>{uploadingId === f.id ? 'Đang tải...' : 'Upload bằng chứng'}</span>
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleEvidenceUpload(f.id, file);
                              }}
                            />
                          </label>
                        )}
                      </div>
                      <div className="space-y-1">
                        {f.evidenceFiles.length === 0 ? (
                          <div className="text-[11px] text-slate-500 italic py-2">
                            Chưa đính kèm tệp bằng chứng
                          </div>
                        ) : (
                          f.evidenceFiles.map((file) => (
                            <a
                              key={file.id}
                              href={file.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-2 text-[11px] text-cyan-300 hover:underline bg-[#081523] px-2.5 py-1.5 rounded border border-[#153657]"
                            >
                              <Paperclip className="w-3 h-3 shrink-0" />
                              <span className="truncate">{file.name}</span>
                            </a>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Summary & History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white mb-2">
              Kết luận chung của Trưởng đoàn đánh giá
            </h3>
            <textarea
              rows={3}
              disabled={isCompleted || !perms.canExecuteAudit}
              value={currentSummary}
              onChange={(e) => {
                if (!draftFindings && activeAudit) {
                  setDraftFindings(activeAudit.findings.map((x) => ({ ...x })));
                }
                setDraftSummary(e.target.value);
              }}
              placeholder="Nhận xét tổng thể về mức độ tuân thủ của nhà máy..."
              className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
            />
          </section>

          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white mb-2">
              Lịch sử thay đổi & Người thực hiện
            </h3>
            <div className="space-y-2 max-h-[140px] overflow-y-auto text-xs">
              {activeAudit.history.map((h, i) => (
                <div key={i} className="flex items-start gap-2 text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-white">{h.action}</span> · {h.actor}
                    <div className="text-[11px] text-slate-400">
                      {h.note} ({new Date(h.timestamp).toLocaleString('vi-VN')})
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Audits List
  const visibleAudits = db.audits.filter(
    (a) => vendorFilter === 'ALL' || a.vendorId === vendorFilter
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-cyan-300" />
            <span>Đánh giá ISO (Audit Execution) ({visibleAudits.length})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Thực hiện chấm điểm theo Clause & Requirement, upload bằng chứng và tự động phát hành NC khi có sai lệch
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="ALL">Tất cả Vendor</option>
            {db.vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          {perms.canExecuteAudit && (
            <button
              onClick={() => setShowCreate(true)}
              className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo cuộc Audit mới</span>
            </button>
          )}
        </div>
      </div>

      <section className="bg-[#0b1e32] border border-[#174168] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#163a5c] bg-[#081726] text-slate-400">
                <th className="py-3 px-4">Mã Audit</th>
                <th className="py-3 px-3">Vendor</th>
                <th className="py-3 px-3">Tiêu chuẩn ISO</th>
                <th className="py-3 px-3">Ngày đánh giá</th>
                <th className="py-3 px-3">Auditor</th>
                <th className="py-3 px-3 text-right">Điểm</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-4 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12304d]">
              {visibleAudits.map((a) => {
                const v = db.vendors.find((x) => x.id === a.vendorId);
                const s = db.standards.find((x) => x.id === a.standardId);
                return (
                  <tr
                    key={a.id}
                    onClick={() => openAuditEditor(a)}
                    className="hover:bg-[#0f2942] cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-mono-tabular text-cyan-300">
                      {a.code}
                      {a.isDemo && (
                        <span className="ml-1.5 text-[10px] text-amber-300/80">(Demo)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-white">{v?.name || a.vendorId}</td>
                    <td className="py-2.5 px-3 text-slate-200">
                      {s?.code || a.standardId} ({a.standardVersion})
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-300">
                      {formatDateVi(a.auditDate)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{a.auditorName}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-emerald-400">
                      {a.score}%
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`font-medium ${
                          a.status === 'Completed' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {a.status === 'Completed' ? 'Hoàn thành' : 'Đang thực hiện'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right text-cyan-300 font-medium">
                      Mở checklist →
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Create New Audit */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAudit}
            className="w-full max-w-md bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Bước 1 & 2: Tạo cuộc Audit mới</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Chọn Nhà máy Vendor *</label>
              <select
                value={createForm.vendorId}
                onChange={(e) => setCreateForm({ ...createForm, vendorId: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              >
                {db.vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Chọn Tiêu chuẩn ISO *</label>
              <select
                value={createForm.standardId}
                onChange={(e) => setCreateForm({ ...createForm, standardId: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              >
                {db.standards.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {!isStdAssignedToVendor && (
                <div className="mt-1.5 text-[11px] text-amber-300 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Lưu ý: Tiêu chuẩn này chưa được cấu hình áp dụng cho Vendor đã chọn.</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Kỳ đánh giá</label>
                <input
                  required
                  value={createForm.period}
                  onChange={(e) => setCreateForm({ ...createForm, period: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ngày thực hiện</label>
                <input
                  type="date"
                  required
                  value={createForm.auditDate}
                  onChange={(e) => setCreateForm({ ...createForm, auditDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Phạm vi đánh giá</label>
              <input
                required
                value={createForm.scope}
                onChange={(e) => setCreateForm({ ...createForm, scope: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                {saving ? 'Đang khởi tạo...' : 'Bắt đầu đánh giá'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
