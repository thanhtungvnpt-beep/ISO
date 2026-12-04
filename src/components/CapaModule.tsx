import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Lock,
  Paperclip,
  Save,
  ShieldCheck,
} from 'lucide-react';
import type {
  AppUser,
  CapaMethod,
  CapaRecord,
  IsoDatabase,
} from '../types/iso';
import {
  apiRequest,
  daysBetween,
  formatDateVi,
  getRolePermissions,
  uploadFileToServer,
} from '../utils/api';

interface CapaModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  selectedNcId?: string | null;
  onRefresh: () => Promise<void>;
}

export const CapaModule: React.FC<CapaModuleProps> = ({
  db,
  currentUser,
  selectedNcId,
  onRefresh,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const today = db.config.referenceToday;

  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL' | 'Closed'>('ACTIVE');
  const [activeCapaId, setActiveCapaId] = useState<string>(db.capas[0]?.id || '');
  const [draft, setDraft] = useState<CapaRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (selectedNcId) {
      const matched = db.capas.find((c) => c.ncId === selectedNcId);
      if (matched) {
        setActiveCapaId(matched.id);
        setDraft(JSON.parse(JSON.stringify(matched)));
        if (matched.status === 'Closed') setStatusFilter('ALL');
      }
    }
  }, [selectedNcId, db.capas]);

  const visibleCapas = useMemo(() => {
    return db.capas.filter((c) => {
      if (statusFilter === 'ACTIVE') return c.status !== 'Closed';
      if (statusFilter === 'Closed') return c.status === 'Closed';
      return true;
    });
  }, [db.capas, statusFilter]);

  const currentCapa = useMemo(() => {
    const found = db.capas.find((c) => c.id === activeCapaId) || visibleCapas[0] || db.capas[0];
    return found || null;
  }, [db.capas, activeCapaId, visibleCapas]);

  const editableCapa = draft && draft.id === currentCapa?.id ? draft : currentCapa;

  const selectCapa = (c: CapaRecord) => {
    setActiveCapaId(c.id);
    setDraft(JSON.parse(JSON.stringify(c)));
    setMsg(null);
  };

  const updateDraft = (patch: Partial<CapaRecord>) => {
    if (!editableCapa) return;
    setDraft({ ...editableCapa, ...patch });
  };

  const handleSaveCapa = async (overridePatch?: Partial<CapaRecord>) => {
    if (!editableCapa) return;
    setSaving(true);
    setMsg(null);
    const payload = { ...editableCapa, ...(overridePatch || {}) };
    try {
      const res = await apiRequest<{ capa: CapaRecord }>(`/api/capas/${payload.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setDraft(res.capa);
      await onRefresh();
      setMsg({ type: 'ok', text: `Đã cập nhật hồ sơ ${res.capa.capaCode}.` });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi cập nhật CAPA' });
    } finally {
      setSaving(false);
    }
  };

  const handleEvidenceUpload = async (file: File) => {
    if (!editableCapa) return;
    try {
      const ref = await uploadFileToServer(file);
      const nextFiles = [...editableCapa.evidenceFiles, ref];
      updateDraft({ evidenceFiles: nextFiles });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi upload bằng chứng' });
    }
  };

  // Alerts summary
  const overdueCount = db.capas.filter(
    (c) => c.status !== 'Closed' && daysBetween(today, c.dueDate) < 0
  ).length;
  const dueSoonCount = db.capas.filter((c) => {
    if (c.status === 'Closed') return false;
    const d = daysBetween(today, c.dueDate);
    return d >= 0 && d <= db.config.capaWarningDays;
  }).length;
  const pendingVerifyCount = db.capas.filter(
    (c) => c.status !== 'Closed' && c.verificationStatus !== 'Verified Effective'
  ).length;

  const canCloseCapa =
    perms.canVerifyCapa &&
    (!db.config.requireVerificationBeforeCloseCapa ||
      editableCapa?.verificationStatus === 'Verified Effective');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-cyan-300" />
            <span>Hành động khắc phục & Phòng ngừa (CAPA)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Phân tích nguyên nhân gốc rễ (5 WHY / Fishbone / Action Plan), thực hiện khắc phục và Xác minh hiệu lực bắt buộc trước khi đóng
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#071421] border border-[#1a4369] rounded-lg p-1 text-xs">
          <button
            onClick={() => setStatusFilter('ACTIVE')}
            className={`px-3 py-1 rounded ${
              statusFilter === 'ACTIVE' ? 'bg-[#12426e] text-white font-semibold' : 'text-slate-400'
            }`}
          >
            Đang xử lý ({db.capas.filter((c) => c.status !== 'Closed').length})
          </button>
          <button
            onClick={() => setStatusFilter('Closed')}
            className={`px-3 py-1 rounded ${
              statusFilter === 'Closed' ? 'bg-[#12426e] text-white font-semibold' : 'text-slate-400'
            }`}
          >
            Đã đóng ({db.capas.filter((c) => c.status === 'Closed').length})
          </button>
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1 rounded ${
              statusFilter === 'ALL' ? 'bg-[#12426e] text-white font-semibold' : 'text-slate-400'
            }`}
          >
            Tất cả
          </button>
        </div>
      </div>

      {/* Automatic Alerts Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-[#1b141a] border border-red-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-red-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>CAPA quá hạn</span>
          </span>
          <span className="font-bold text-red-400 font-mono-tabular text-base">{overdueCount}</span>
        </div>
        <div className="bg-[#1b1b13] border border-amber-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Sắp đến hạn ({db.config.capaWarningDays} ngày)</span>
          </span>
          <span className="font-bold text-amber-400 font-mono-tabular text-base">{dueSoonCount}</span>
        </div>
        <div className="bg-[#0b1e32] border border-cyan-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-cyan-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-300" />
            <span>Chưa xác minh hiệu lực</span>
          </span>
          <span className="font-bold text-cyan-300 font-mono-tabular text-base">{pendingVerifyCount}</span>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-2 max-h-[680px] overflow-y-auto pr-1">
          {visibleCapas.map((c) => {
            const vendor = db.vendors.find((v) => v.id === c.vendorId);
            const std = db.standards.find((s) => s.id === c.standardId);
            const isOverdue = c.status !== 'Closed' && daysBetween(today, c.dueDate) < 0;
            const selected = editableCapa?.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => selectCapa(c)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                  selected
                    ? 'bg-[#0f2c49] border-cyan-400/60'
                    : 'bg-[#0b1e32] hover:bg-[#0e253d] border-[#174168]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-bold text-cyan-300">
                    {c.capaCode}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      c.status === 'Closed'
                        ? 'text-emerald-400'
                        : isOverdue
                        ? 'text-red-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {c.status === 'Closed' ? 'Đã đóng' : isOverdue ? 'Quá hạn' : c.status}
                  </span>
                </div>
                <div className="text-xs font-semibold text-white mt-1">
                  {vendor?.name} · {std?.code} ({c.ncCode})
                </div>
                <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                  {c.rootCauseSummary || 'Chưa cập nhật nguyên nhân gốc rễ'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1.5 font-mono-tabular">
                  Hạn: {formatDateVi(c.dueDate)} · Phụ trách: {c.assigneeName}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detail Workflow */}
        {editableCapa && (
          <div className="lg:col-span-8 bg-[#0b1e32] border border-[#174168] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#153657] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white font-mono-tabular">
                    {editableCapa.capaCode}
                  </h3>
                  <span className="text-xs text-slate-400">
                    (Liên kết {editableCapa.ncCode})
                  </span>
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Nhà máy: <strong>{db.vendors.find((v) => v.id === editableCapa.vendorId)?.name}</strong> ·{' '}
                  Tiêu chuẩn: <strong>{db.standards.find((s) => s.id === editableCapa.standardId)?.code}</strong> ·{' '}
                  Deadline: <strong className="font-mono-tabular">{formatDateVi(editableCapa.dueDate)}</strong>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {perms.canUpdateVendorCapa && editableCapa.status !== 'Closed' && (
                  <button
                    disabled={saving}
                    onClick={() => handleSaveCapa()}
                    className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
                  </button>
                )}
              </div>
            </div>

            {msg && (
              <div
                className={`p-3 rounded-lg border text-xs ${
                  msg.type === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-red-500/15 border-red-400/40 text-red-200'
                }`}
              >
                {msg.text}
              </div>
            )}

            {/* Step 2: Root Cause Analysis Method */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-cyan-300">
                  Phương pháp phân tích nguyên nhân gốc rễ (Root Cause Analysis)
                </label>
                <div className="flex items-center gap-1 bg-[#071421] border border-[#1a4369] rounded-lg p-0.5 text-xs">
                  {(['5 WHY', 'Fishbone Diagram', 'Action Plan'] as CapaMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                      onClick={() => updateDraft({ method: m })}
                      className={`px-2.5 py-1 rounded ${
                        editableCapa.method === m
                          ? 'bg-[#12426e] text-white font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {editableCapa.method === '5 WHY' && (
                <div className="grid grid-cols-1 gap-2 bg-[#081523] border border-[#143554] rounded-xl p-3">
                  {(['why1', 'why2', 'why3', 'why4', 'why5'] as const).map((k, idx) => (
                    <div key={k} className="flex items-center gap-2">
                      <span className="w-14 text-[11px] font-mono-tabular font-bold text-cyan-300 shrink-0">
                        Why #{idx + 1}
                      </span>
                      <input
                        disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                        value={editableCapa.fiveWhy[k]}
                        onChange={(e) =>
                          updateDraft({
                            fiveWhy: { ...editableCapa.fiveWhy, [k]: e.target.value },
                          })
                        }
                        placeholder={`Tại sao bước ${idx + 1}...`}
                        className="flex-1 bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              )}

              {editableCapa.method === 'Fishbone Diagram' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#081523] border border-[#143554] rounded-xl p-3 text-xs">
                  {[
                    { key: 'man', label: 'Con người (Man)' },
                    { key: 'machine', label: 'Thiết bị / Máy móc (Machine)' },
                    { key: 'material', label: 'Nguyên vật liệu (Material)' },
                    { key: 'method', label: 'Phương pháp / Quy trình (Method)' },
                    { key: 'measurement', label: 'Đo lường / Kiểm tra (Measurement)' },
                    { key: 'environment', label: 'Môi trường (Environment)' },
                  ].map((item) => {
                    const k = item.key as keyof CapaRecord['fishbone'];
                    return (
                      <div key={k}>
                        <label className="block text-[11px] text-cyan-300 mb-1">{item.label}</label>
                        <input
                          disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                          value={editableCapa.fishbone[k]}
                          onChange={(e) =>
                            updateDraft({
                              fishbone: { ...editableCapa.fishbone, [k]: e.target.value },
                            })
                          }
                          className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Tóm tắt Nguyên nhân gốc rễ *
                </label>
                <textarea
                  rows={2}
                  disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                  value={editableCapa.rootCauseSummary}
                  onChange={(e) => updateDraft({ rootCauseSummary: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Step 3 & 4: Corrective & Preventive Action */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Hành động khắc phục (Corrective Action) *
                </label>
                <textarea
                  rows={3}
                  disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                  value={editableCapa.correctiveAction}
                  onChange={(e) => updateDraft({ correctiveAction: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Hành động phòng ngừa tái diễn (Preventive Action)
                </label>
                <textarea
                  rows={3}
                  disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                  value={editableCapa.preventiveAction}
                  onChange={(e) => updateDraft({ preventiveAction: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Step 5, 6, 7: Assignee, Status & Evidence */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Người phụ trách</label>
                <input
                  disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                  value={editableCapa.assigneeName}
                  onChange={(e) => updateDraft({ assigneeName: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Deadline</label>
                <input
                  type="date"
                  disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                  value={editableCapa.dueDate}
                  onChange={(e) => updateDraft({ dueDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tiến độ thực hiện</label>
                <select
                  disabled={editableCapa.status === 'Closed' || !perms.canUpdateVendorCapa}
                  value={editableCapa.status}
                  onChange={(e) =>
                    updateDraft({ status: e.target.value as CapaRecord['status'] })
                  }
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Pending Verification">Pending Verification (Gửi Auditor xác minh)</option>
                  {canCloseCapa && <option value="Closed">Closed (Đóng CAPA)</option>}
                </select>
              </div>
            </div>

            {/* Evidence Upload */}
            <div className="bg-[#081523] border border-[#143554] rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-200">
                  Bằng chứng thực hiện khắc phục ({editableCapa.evidenceFiles.length})
                </span>
                {perms.canUpdateVendorCapa && editableCapa.status !== 'Closed' && (
                  <label className="text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer flex items-center gap-1">
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Upload bằng chứng</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleEvidenceUpload(file);
                      }}
                    />
                  </label>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {editableCapa.evidenceFiles.length === 0 ? (
                  <span className="text-xs text-slate-500">Chưa có tệp bằng chứng đính kèm.</span>
                ) : (
                  editableCapa.evidenceFiles.map((f) => (
                    <a
                      key={f.id}
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c2238] border border-[#1a4369] text-xs text-cyan-300 hover:underline"
                    >
                      <Paperclip className="w-3 h-3" />
                      <span>{f.name}</span>
                    </a>
                  ))
                )}
              </div>
            </div>

            {/* Step 8 & 9: Auditor Effectiveness Verification & Close Gate */}
            <div className="bg-[#081929] border border-cyan-500/35 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <ShieldCheck className="w-4 h-4 text-cyan-300" />
                  <span>Bước 8 & 9: Auditor xác minh hiệu lực & Đóng CAPA</span>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    editableCapa.verificationStatus === 'Verified Effective'
                      ? 'text-emerald-400'
                      : editableCapa.verificationStatus === 'Rejected'
                      ? 'text-red-400'
                      : 'text-amber-400'
                  }`}
                >
                  {editableCapa.verificationStatus === 'Verified Effective'
                    ? 'Đã xác nhận hiệu lực'
                    : editableCapa.verificationStatus === 'Rejected'
                    ? 'Từ chối — Yêu cầu làm lại'
                    : 'Chờ Auditor xác minh'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Kết luận xác minh hiệu lực (Chỉ ISO Auditor / Master Admin)
                  </label>
                  <select
                    disabled={!perms.canVerifyCapa || editableCapa.status === 'Closed'}
                    value={editableCapa.verificationStatus}
                    onChange={(e) =>
                      updateDraft({
                        verificationStatus: e.target.value as CapaRecord['verificationStatus'],
                      })
                    }
                    className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="Pending">Pending (Chờ xác minh)</option>
                    <option value="Verified Effective">Verified Effective (Đạt hiệu lực)</option>
                    <option value="Rejected">Rejected (Không đạt — Làm lại)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Ghi chú xác minh của Auditor
                  </label>
                  <input
                    disabled={!perms.canVerifyCapa || editableCapa.status === 'Closed'}
                    value={editableCapa.verificationNotes || ''}
                    onChange={(e) => updateDraft({ verificationNotes: e.target.value })}
                    placeholder="Xác nhận hiện trường không còn tái diễn..."
                    className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {editableCapa.status !== 'Closed' && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#153657]">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>
                      Quy tắc hệ thống: Không cho phép đóng CAPA nếu chưa được Auditor xác nhận hiệu lực (Verified Effective).
                    </span>
                  </div>
                  {perms.canVerifyCapa && (
                    <button
                      type="button"
                      disabled={!canCloseCapa || saving}
                      onClick={() => handleSaveCapa({ status: 'Closed' })}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${
                        canCloseCapa
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                      }`}
                    >
                      Xác nhận đóng CAPA
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
