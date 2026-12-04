import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  Layers,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AppUser,
  IsoClause,
  IsoDatabase,
  IsoRequirement,
  IsoStandard,
} from '../types/iso';
import { apiRequest, formatDateVi, getRolePermissions } from '../utils/api';

interface StandardsModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  onRefresh: () => Promise<void>;
}

export const StandardsModule: React.FC<StandardsModuleProps> = ({
  db,
  currentUser,
  onRefresh,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const [selectedStdId, setSelectedStdId] = useState<string>(db.standards[0]?.id || '');
  const [showAddStd, setShowAddStd] = useState(false);
  const [showAddVersion, setShowAddVersion] = useState(false);
  const [showAddClause, setShowAddClause] = useState(false);
  const [reqTargetClauseId, setReqTargetClauseId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const activeStd = useMemo(
    () => db.standards.find((s) => s.id === selectedStdId) || db.standards[0],
    [db.standards, selectedStdId]
  );

  // Forms
  const [stdForm, setStdForm] = useState({
    code: '',
    name: '',
    shortVi: '',
    description: '',
    auditCycleMonths: 12,
    initialVersion: '2026',
    effectiveDate: db.config.referenceToday,
  });

  const [verForm, setVerForm] = useState({
    version: '',
    effectiveDate: db.config.referenceToday,
    status: 'Active' as 'Active' | 'Superseded',
    notes: '',
  });

  const [clauseForm, setClauseForm] = useState({
    version: '2015',
    clauseNumber: '',
    title: '',
    description: '',
  });

  const [reqForm, setReqForm] = useState({
    code: '',
    title: '',
    evaluationCriteria: '',
    expectedEvidence: '',
    weight: 25,
    criticality: 'High' as IsoRequirement['criticality'],
  });

  const handleCreateStandard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    try {
      const res = await apiRequest<{ standard: IsoStandard }>('/api/standards', {
        method: 'POST',
        body: JSON.stringify({
          code: stdForm.code,
          name: stdForm.name,
          shortVi: stdForm.shortVi,
          description: stdForm.description,
          auditCycleMonths: Number(stdForm.auditCycleMonths),
          versions: [
            {
              version: stdForm.initialVersion,
              effectiveDate: stdForm.effectiveDate,
              status: 'Active',
              notes: 'Phiên bản hiệu lực ban đầu',
            },
          ],
          clauses: [],
        }),
      });
      setShowAddStd(false);
      setSelectedStdId(res.standard.id);
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi tạo tiêu chuẩn ISO');
    } finally {
      setSaving(false);
    }
  };

  const handleAddVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStd) return;
    setSaving(true);
    setErrMsg('');
    try {
      const updatedVersions = [
        { ...verForm },
        ...activeStd.versions.map((v) =>
          verForm.status === 'Active' ? { ...v, status: 'Superseded' as const } : v
        ),
      ];
      await apiRequest(`/api/standards/${activeStd.id}`, {
        method: 'PUT',
        body: JSON.stringify({ versions: updatedVersions }),
      });
      setShowAddVersion(false);
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi thêm phiên bản');
    } finally {
      setSaving(false);
    }
  };

  const handleAddClause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStd) return;
    setSaving(true);
    setErrMsg('');
    try {
      const newClause: IsoClause = {
        id: `cl-${Date.now()}`,
        standardId: activeStd.id,
        version: clauseForm.version || activeStd.versions[0]?.version || '2015',
        clauseNumber: clauseForm.clauseNumber,
        title: clauseForm.title,
        description: clauseForm.description,
        requirements: [],
      };
      await apiRequest(`/api/standards/${activeStd.id}`, {
        method: 'PUT',
        body: JSON.stringify({ clauses: [...activeStd.clauses, newClause] }),
      });
      setShowAddClause(false);
      setClauseForm({ version: '2015', clauseNumber: '', title: '', description: '' });
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi thêm điều khoản');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStd || !reqTargetClauseId) return;
    setSaving(true);
    setErrMsg('');
    try {
      const newReq: IsoRequirement = {
        id: `req-${Date.now()}`,
        clauseId: reqTargetClauseId,
        code: reqForm.code,
        title: reqForm.title,
        evaluationCriteria: reqForm.evaluationCriteria,
        expectedEvidence: reqForm.expectedEvidence,
        weight: Number(reqForm.weight),
        criticality: reqForm.criticality,
      };
      const updatedClauses = activeStd.clauses.map((c) =>
        c.id === reqTargetClauseId
          ? { ...c, requirements: [...c.requirements, newReq] }
          : c
      );
      await apiRequest(`/api/standards/${activeStd.id}`, {
        method: 'PUT',
        body: JSON.stringify({ clauses: updatedClauses }),
      });
      setReqTargetClauseId(null);
      setReqForm({
        code: '',
        title: '',
        evaluationCriteria: '',
        expectedEvidence: '',
        weight: 25,
        criticality: 'High',
      });
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi thêm yêu cầu');
    } finally {
      setSaving(false);
    }
  };

  const handleCycleChange = async (months: number) => {
    if (!activeStd || !perms.canManageStandards) return;
    await apiRequest(`/api/standards/${activeStd.id}`, {
      method: 'PUT',
      body: JSON.stringify({ auditCycleMonths: months }),
    });
    await onRefresh();
  };

  const appliedVendors = useMemo(
    () =>
      activeStd
        ? db.vendors.filter((v) => v.applicableStandardIds.includes(activeStd.id))
        : [],
    [db.vendors, activeStd]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-300" />
            <span>Hệ thống Tiêu chuẩn ISO ({db.standards.length})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Cấu trúc phân cấp: Tiêu chuẩn ISO → Phiên bản hiệu lực → Điều khoản (Clause) → Yêu cầu (Requirement) → Bằng chứng & Tiêu chí
          </p>
        </div>
        {perms.canManageStandards && (
          <button
            onClick={() => setShowAddStd(true)}
            className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm tiêu chuẩn ISO</span>
          </button>
        )}
      </div>

      {errMsg && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Standards List */}
        <div className="lg:col-span-4 space-y-2">
          {db.standards.map((std) => {
            const isActive = activeStd?.id === std.id;
            const activeVer = std.versions.find((v) => v.status === 'Active')?.version || std.versions[0]?.version;
            const vendorCount = db.vendors.filter((v) => v.applicableStandardIds.includes(std.id)).length;
            const reqCount = std.clauses.reduce((s, c) => s + c.requirements.length, 0);

            return (
              <button
                key={std.id}
                onClick={() => setSelectedStdId(std.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                  isActive
                    ? 'bg-[#0f2c49] border-cyan-400/60'
                    : 'bg-[#0b1e32] hover:bg-[#0e253d] border-[#174168]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-white">
                    {std.code} <span className="text-cyan-300 font-mono-tabular text-xs">:{activeVer}</span>
                  </div>
                  <ChevronRight className={`w-4 h-4 ${isActive ? 'text-cyan-300' : 'text-slate-500'}`} />
                </div>
                <div className="text-xs text-slate-300 mt-1 truncate">{std.name}</div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-2">
                  <span>{std.clauses.length} điều khoản</span>
                  <span>·</span>
                  <span>{reqCount} yêu cầu</span>
                  <span>·</span>
                  <span>{vendorCount} Vendor áp dụng</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Standard Detail Hierarchy */}
        {activeStd && (
          <div className="lg:col-span-8 space-y-4">
            {/* Standard Summary & Versions */}
            <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white">{activeStd.name}</h3>
                  <p className="text-xs text-slate-300 mt-1">{activeStd.description}</p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Chu kỳ đánh giá:</span>
                  <select
                    disabled={!perms.canManageStandards}
                    value={activeStd.auditCycleMonths}
                    onChange={(e) => handleCycleChange(Number(e.target.value))}
                    className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1 text-white font-mono-tabular"
                  >
                    <option value={3}>3 tháng</option>
                    <option value={6}>6 tháng</option>
                    <option value={12}>12 tháng</option>
                    <option value={24}>24 tháng</option>
                  </select>
                </div>
              </div>

              {/* Versions */}
              <div className="border-t border-[#153657] pt-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Quản lý phiên bản & Ngày hiệu lực</span>
                  </span>
                  {perms.canManageStandards && (
                    <button
                      onClick={() => setShowAddVersion(true)}
                      className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm phiên bản</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeStd.versions.map((ver, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-lg bg-[#081523] border border-[#143554] text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white font-mono-tabular">
                          Phiên bản {ver.version}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            ver.status === 'Active' ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {ver.status === 'Active' ? 'Đang hiệu lực' : 'Đã thay thế'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Hiệu lực từ: {formatDateVi(ver.effectiveDate)}
                      </div>
                      {ver.notes && <div className="text-[11px] text-slate-300 mt-1">{ver.notes}</div>}
                    </div>
                  ))}
                </div>
              </div>

              {/* Applied Vendors */}
              <div className="border-t border-[#153657] pt-3 text-xs">
                <span className="text-slate-400">Vendor đang áp dụng tiêu chuẩn này ({appliedVendors.length}): </span>
                <span className="text-cyan-300 font-medium">
                  {appliedVendors.map((v) => v.name).join(', ') || 'Chưa gán Vendor nào'}
                </span>
              </div>
            </section>

            {/* Clauses & Requirements Tree */}
            <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-300" />
                  <span>Cấu trúc Điều khoản (Clause) & Yêu cầu đánh giá</span>
                </h3>
                {perms.canManageStandards && (
                  <button
                    onClick={() => {
                      setClauseForm((prev) => ({
                        ...prev,
                        version: activeStd.versions[0]?.version || '2015',
                      }));
                      setShowAddClause(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#11375c] hover:bg-[#164775] border border-cyan-400/40 text-xs font-medium text-cyan-200 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm Điều khoản</span>
                  </button>
                )}
              </div>

              {activeStd.clauses.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-[#1a4369] rounded-lg">
                  Tiêu chuẩn này chưa có Điều khoản (Clause) nào. Hãy thêm điều khoản để phục vụ đánh giá Audit.
                </div>
              ) : (
                <div className="space-y-3">
                  {activeStd.clauses.map((cl) => (
                    <div
                      key={cl.id}
                      className="bg-[#081523] border border-[#153657] rounded-xl p-3.5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-white">
                            Điều khoản {cl.clauseNumber}: {cl.title}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{cl.description}</div>
                        </div>
                        {perms.canManageStandards && (
                          <button
                            onClick={() => setReqTargetClauseId(cl.id)}
                            className="px-2.5 py-1 rounded bg-[#0f2c49] hover:bg-[#153d64] border border-cyan-400/35 text-[11px] font-medium text-cyan-200 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Thêm Yêu cầu</span>
                          </button>
                        )}
                      </div>

                      {cl.requirements.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-[#163a5c] text-slate-400">
                                <th className="py-1.5 pr-3">Mã YC</th>
                                <th className="py-1.5 pr-3">Yêu cầu & Tiêu chí đánh giá</th>
                                <th className="py-1.5 pr-3">Bằng chứng yêu cầu</th>
                                <th className="py-1.5 pr-3 text-right">Trọng số</th>
                                <th className="py-1.5 text-right">Mức độ</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#12304d]">
                              {cl.requirements.map((rq) => (
                                <tr key={rq.id}>
                                  <td className="py-2 pr-3 font-mono-tabular text-cyan-300 align-top whitespace-nowrap">
                                    {rq.code}
                                  </td>
                                  <td className="py-2 pr-3 align-top">
                                    <div className="font-semibold text-white">{rq.title}</div>
                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                      {rq.evaluationCriteria}
                                    </div>
                                  </td>
                                  <td className="py-2 pr-3 text-[11px] text-slate-300 align-top">
                                    {rq.expectedEvidence}
                                  </td>
                                  <td className="py-2 pr-3 text-right font-mono-tabular text-white align-top">
                                    {rq.weight}%
                                  </td>
                                  <td className="py-2 text-right align-top whitespace-nowrap">
                                    <span
                                      className={`font-medium ${
                                        rq.criticality === 'Critical'
                                          ? 'text-red-400'
                                          : rq.criticality === 'High'
                                          ? 'text-amber-400'
                                          : 'text-emerald-400'
                                      }`}
                                    >
                                      {rq.criticality}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Modal: Add Standard */}
      {showAddStd && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStandard}
            className="w-full max-w-md bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm tiêu chuẩn ISO mới</h3>
              <button type="button" onClick={() => setShowAddStd(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mã tiêu chuẩn *</label>
                <input
                  required
                  value={stdForm.code}
                  onChange={(e) => setStdForm({ ...stdForm, code: e.target.value })}
                  placeholder="ISO 22301"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Nhãn ngắn</label>
                <input
                  required
                  value={stdForm.shortVi}
                  onChange={(e) => setStdForm({ ...stdForm, shortVi: e.target.value })}
                  placeholder="Kinh doanh liên tục"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Tên đầy đủ *</label>
              <input
                required
                value={stdForm.name}
                onChange={(e) => setStdForm({ ...stdForm, name: e.target.value })}
                placeholder="ISO 22301 – Business Continuity Management"
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Mô tả phạm vi</label>
              <textarea
                rows={2}
                value={stdForm.description}
                onChange={(e) => setStdForm({ ...stdForm, description: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Phiên bản</label>
                <input
                  required
                  value={stdForm.initialVersion}
                  onChange={(e) => setStdForm({ ...stdForm, initialVersion: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Hiệu lực từ</label>
                <input
                  type="date"
                  value={stdForm.effectiveDate}
                  onChange={(e) => setStdForm({ ...stdForm, effectiveDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Chu kỳ (tháng)</label>
                <input
                  type="number"
                  min={1}
                  value={stdForm.auditCycleMonths}
                  onChange={(e) => setStdForm({ ...stdForm, auditCycleMonths: Number(e.target.value) })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddStd(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                Lưu tiêu chuẩn
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Version */}
      {showAddVersion && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddVersion} className="w-full max-w-md bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm phiên bản cho {activeStd?.code}</h3>
              <button type="button" onClick={() => setShowAddVersion(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Số phiên bản *</label>
                <input
                  required
                  value={verForm.version}
                  onChange={(e) => setVerForm({ ...verForm, version: e.target.value })}
                  placeholder="VD: 2026"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ngày hiệu lực</label>
                <input
                  type="date"
                  required
                  value={verForm.effectiveDate}
                  onChange={(e) => setVerForm({ ...verForm, effectiveDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Trạng thái</label>
              <select
                value={verForm.status}
                onChange={(e) => setVerForm({ ...verForm, status: e.target.value as 'Active' | 'Superseded' })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="Active">Đang hiệu lực (Active)</option>
                <option value="Superseded">Đã thay thế (Superseded)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Ghi chú thay đổi</label>
              <input
                value={verForm.notes}
                onChange={(e) => setVerForm({ ...verForm, notes: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddVersion(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                Lưu phiên bản
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Clause */}
      {showAddClause && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddClause} className="w-full max-w-md bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm Điều khoản (Clause)</h3>
              <button type="button" onClick={() => setShowAddClause(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Số điều khoản *</label>
                <input
                  required
                  value={clauseForm.clauseNumber}
                  onChange={(e) => setClauseForm({ ...clauseForm, clauseNumber: e.target.value })}
                  placeholder="VD: 8.4"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Phiên bản</label>
                <input
                  required
                  value={clauseForm.version}
                  onChange={(e) => setClauseForm({ ...clauseForm, version: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Tên điều khoản *</label>
              <input
                required
                value={clauseForm.title}
                onChange={(e) => setClauseForm({ ...clauseForm, title: e.target.value })}
                placeholder="Kiểm soát quá trình, sản phẩm và dịch vụ cung cấp từ bên ngoài"
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Mô tả chi tiết</label>
              <textarea
                rows={2}
                value={clauseForm.description}
                onChange={(e) => setClauseForm({ ...clauseForm, description: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddClause(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                Thêm điều khoản
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Requirement */}
      {reqTargetClauseId && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddRequirement} className="w-full max-w-lg bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm Yêu cầu đánh giá (Requirement)</h3>
              <button type="button" onClick={() => setReqTargetClauseId(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mã yêu cầu *</label>
                <input
                  required
                  value={reqForm.code}
                  onChange={(e) => setReqForm({ ...reqForm, code: e.target.value })}
                  placeholder="VD: 9001-8.4-A"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tiêu đề yêu cầu *</label>
                <input
                  required
                  value={reqForm.title}
                  onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Tiêu chí đánh giá *</label>
              <textarea
                required
                rows={2}
                value={reqForm.evaluationCriteria}
                onChange={(e) => setReqForm({ ...reqForm, evaluationCriteria: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Bằng chứng yêu cầu *</label>
              <input
                required
                value={reqForm.expectedEvidence}
                onChange={(e) => setReqForm({ ...reqForm, expectedEvidence: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Trọng số (%)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={reqForm.weight}
                  onChange={(e) => setReqForm({ ...reqForm, weight: Number(e.target.value) })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mức độ quan trọng</label>
                <select
                  value={reqForm.criticality}
                  onChange={(e) =>
                    setReqForm({ ...reqForm, criticality: e.target.value as IsoRequirement['criticality'] })
                  }
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReqTargetClauseId(null)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                Lưu yêu cầu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
