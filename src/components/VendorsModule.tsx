import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AppUser, IsoDatabase, Vendor, VendorCertificate } from '../types/iso';
import { apiRequest, daysBetween, formatDateVi, getRolePermissions } from '../utils/api';

interface VendorsModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  selectedVendorId: string | null;
  onSelectVendor: (id: string | null) => void;
  onRefresh: () => Promise<void>;
  onJumpToAudit: (vendorId: string) => void;
}

export const VendorsModule: React.FC<VendorsModuleProps> = ({
  db,
  currentUser,
  selectedVendorId,
  onSelectVendor,
  onRefresh,
  onJumpToAudit,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const [search, setSearch] = useState('');
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [showAddCert, setShowAddCert] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // New Vendor form
  const [vForm, setVForm] = useState({
    code: '',
    name: '',
    address: '',
    managerName: '',
    managerPhone: '',
    qmrName: '',
    qmrEmail: '',
    applicableStandardIds: [] as string[],
  });

  // New Certificate form
  const [cForm, setCForm] = useState({
    standardId: db.standards[0]?.id || '',
    version: '2015',
    certificateNumber: '',
    issuedDate: db.config.referenceToday,
    expiryDate: '2029-12-01',
    issuingBody: 'BSI Vietnam',
  });

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.vendors.filter(
      (v) =>
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        v.address.toLowerCase().includes(q) ||
        v.qmrName.toLowerCase().includes(q)
    );
  }, [db.vendors, search]);

  const activeVendor = useMemo(
    () => db.vendors.find((v) => v.id === selectedVendorId) || null,
    [db.vendors, selectedVendorId]
  );

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      await apiRequest('/api/vendors', {
        method: 'POST',
        body: JSON.stringify(vForm),
      });
      setShowAddVendor(false);
      setVForm({
        code: '',
        name: '',
        address: '',
        managerName: '',
        managerPhone: '',
        qmrName: '',
        qmrEmail: '',
        applicableStandardIds: [],
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo Vendor');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVendorStandard = async (vendor: Vendor, stdId: string) => {
    if (!perms.canManageSystem) return;
    const exists = vendor.applicableStandardIds.includes(stdId);
    const updatedIds = exists
      ? vendor.applicableStandardIds.filter((id) => id !== stdId)
      : [...vendor.applicableStandardIds, stdId];
    try {
      await apiRequest(`/api/vendors/${vendor.id}`, {
        method: 'PUT',
        body: JSON.stringify({ applicableStandardIds: updatedIds }),
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi cập nhật tiêu chuẩn');
    }
  };

  const handleAddCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVendor) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const std = db.standards.find((s) => s.id === cForm.standardId);
      const diff = daysBetween(db.config.referenceToday, cForm.expiryDate);
      const status: VendorCertificate['status'] =
        diff < 0 ? 'Expired' : diff <= db.config.certificateWarningDays ? 'Expiring Soon' : 'Valid';
      const newCert: VendorCertificate = {
        id: `cert-${Date.now()}`,
        standardId: cForm.standardId,
        standardCode: std?.code || cForm.standardId,
        version: cForm.version,
        certificateNumber: cForm.certificateNumber,
        issuedDate: cForm.issuedDate,
        expiryDate: cForm.expiryDate,
        issuingBody: cForm.issuingBody,
        status,
      };
      await apiRequest(`/api/vendors/${activeVendor.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          certificates: [...activeVendor.certificates, newCert],
        }),
      });
      setShowAddCert(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi thêm chứng chỉ');
    } finally {
      setSaving(false);
    }
  };

  // Dedicated Vendor Detail Page
  if (activeVendor) {
    const vAudits = db.audits.filter((a) => a.vendorId === activeVendor.id);
    const vNcs = db.ncs.filter((n) => n.vendorId === activeVendor.id);
    const vCapas = db.capas.filter((c) => c.vendorId === activeVendor.id);
    const openNcs = vNcs.filter((n) => n.status !== 'Closed');
    const openCapas = vCapas.filter((c) => c.status !== 'Closed');

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onSelectVendor(null)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081523] hover:bg-[#102942] border border-[#1a4369] text-xs font-medium text-cyan-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Danh sách Vendor</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white">
                  {activeVendor.name} ({activeVendor.code})
                </h2>
                {activeVendor.isDemo && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[11px]">
                    Dữ liệu mẫu
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                <span>{activeVendor.address}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {perms.canExecuteAudit && (
              <button
                onClick={() => onJumpToAudit(activeVendor.id)}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                + Thực hiện Audit Vendor này
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
            {errorMsg}
          </div>
        )}

        {/* Vendor KPI Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="text-xs text-slate-400">Tỷ lệ tuân thủ</div>
            <div className="text-2xl font-bold text-emerald-400 font-mono-tabular mt-1">
              {activeVendor.complianceScore.toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="text-xs text-slate-400">Tiêu chuẩn áp dụng</div>
            <div className="text-2xl font-bold text-cyan-300 font-mono-tabular mt-1">
              {activeVendor.applicableStandardIds.length}
            </div>
          </div>
          <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="text-xs text-slate-400">Lịch sử Audit</div>
            <div className="text-2xl font-bold text-white font-mono-tabular mt-1">
              {vAudits.length}
            </div>
          </div>
          <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="text-xs text-slate-400">NC đang mở</div>
            <div className="text-2xl font-bold text-red-400 font-mono-tabular mt-1">
              {openNcs.length}
            </div>
          </div>
          <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="text-xs text-slate-400">CAPA đang mở</div>
            <div className="text-2xl font-bold text-amber-400 font-mono-tabular mt-1">
              {openCapas.length}
            </div>
          </div>
        </div>

        {/* Profile & Applicable Standards Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white border-b border-[#153657] pb-2">
              Thông tin nhà máy & Nhân sự phụ trách
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Giám đốc / Người phụ trách:</span>
                <span className="text-white font-medium">{activeVendor.managerName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Điện thoại liên hệ:</span>
                <span className="text-slate-200 font-mono-tabular">{activeVendor.managerPhone}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Đại diện QLCL (QMR):</span>
                <span className="text-cyan-300 font-medium">{activeVendor.qmrName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Email QMR:</span>
                <span className="text-slate-200">{activeVendor.qmrEmail}</span>
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#153657] pb-2">
              <h3 className="text-sm font-semibold text-white">
                Cấu hình tiêu chuẩn ISO áp dụng cho Vendor
              </h3>
              <span className="text-[11px] text-slate-400">
                {perms.canManageSystem ? 'Nhấp để bật/tắt áp dụng' : 'Chỉ Master Admin được sửa'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {db.standards.map((std) => {
                const applied = activeVendor.applicableStandardIds.includes(std.id);
                return (
                  <button
                    key={std.id}
                    disabled={!perms.canManageSystem}
                    onClick={() => handleToggleVendorStandard(activeVendor, std.id)}
                    className={`p-3 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                      applied
                        ? 'bg-[#0e3252] border-cyan-400/50 text-white'
                        : 'bg-[#081523] border-[#153657] text-slate-400 opacity-75'
                    } ${perms.canManageSystem ? 'hover:border-cyan-300 cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{std.code}</div>
                      <div className="text-[11px] text-slate-400 truncate">{std.shortVi}</div>
                    </div>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                        applied
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-700/40 text-slate-400'
                      }`}
                    >
                      {applied ? 'Đang áp dụng' : 'Không áp dụng'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Certificates Section */}
        <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-cyan-300" />
              <h3 className="text-sm font-semibold text-white">
                Chứng chỉ ISO của nhà máy
              </h3>
            </div>
            {(perms.canManageSystem || currentUser.role === 'Vendor Admin') && (
              <button
                onClick={() => setShowAddCert(true)}
                className="px-3 py-1.5 rounded-lg bg-[#11375c] hover:bg-[#164775] border border-cyan-400/40 text-xs font-medium text-cyan-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm chứng chỉ</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#163a5c] text-slate-400">
                  <th className="py-2 pr-3">Tiêu chuẩn</th>
                  <th className="py-2 pr-3">Phiên bản</th>
                  <th className="py-2 pr-3">Số chứng chỉ</th>
                  <th className="py-2 pr-3">Tổ chức cấp</th>
                  <th className="py-2 pr-3">Ngày cấp</th>
                  <th className="py-2 pr-3">Ngày hết hạn</th>
                  <th className="py-2 text-right">Tình trạng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12304d]">
                {activeVendor.certificates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      Chưa có chứng chỉ ISO nào được khai báo.
                    </td>
                  </tr>
                ) : (
                  activeVendor.certificates.map((cert) => (
                    <tr key={cert.id} className="hover:bg-[#0f2942]">
                      <td className="py-2.5 pr-3 font-semibold text-white">{cert.standardCode}</td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-slate-300">{cert.version}</td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-cyan-300">{cert.certificateNumber}</td>
                      <td className="py-2.5 pr-3 text-slate-300">{cert.issuingBody}</td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-slate-300">{formatDateVi(cert.issuedDate)}</td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-slate-300">{formatDateVi(cert.expiryDate)}</td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`text-xs font-medium ${
                            cert.status === 'Valid'
                              ? 'text-emerald-400'
                              : cert.status === 'Expiring Soon'
                              ? 'text-amber-400'
                              : 'text-red-400'
                          }`}
                        >
                          {cert.status === 'Valid'
                            ? 'Còn hiệu lực'
                            : cert.status === 'Expiring Soon'
                            ? 'Sắp hết hạn'
                            : 'Hết hạn'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Audit History & NCs for this Vendor */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white mb-3">
              Lịch sử Audit ({vAudits.length})
            </h3>
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {vAudits.slice(0, 8).map((a) => (
                <div
                  key={a.id}
                  className="p-2.5 rounded-lg bg-[#081523] border border-[#143554] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {a.code} · {db.standards.find((s) => s.id === a.standardId)?.code}
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      {formatDateVi(a.auditDate)} · Auditor: {a.auditorName}
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="text-sm font-bold text-emerald-400">{a.score}%</div>
                    <div className="text-[11px] text-slate-400">{a.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white mb-3">
              Điểm không phù hợp NC ({vNcs.length})
            </h3>
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {vNcs.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Không có điểm không phù hợp nào ghi nhận tại nhà máy này.
                </div>
              ) : (
                vNcs.map((n) => (
                  <div
                    key={n.id}
                    className="p-2.5 rounded-lg bg-[#081523] border border-[#143554] text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white font-mono-tabular">
                        {n.ncCode} · Điều khoản {n.clauseNumber}
                      </span>
                      <span
                        className={`font-medium ${
                          n.status === 'Closed'
                            ? 'text-emerald-400'
                            : n.severity === 'Major'
                            ? 'text-red-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {n.severity} · {n.status}
                      </span>
                    </div>
                    <div className="text-slate-300 mt-1 line-clamp-2">{n.description}</div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Add Certificate Modal */}
        {showAddCert && (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <form
              onSubmit={handleAddCertificate}
              className="w-full max-w-md bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Thêm chứng chỉ ISO mới</h3>
                <button type="button" onClick={() => setShowAddCert(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tiêu chuẩn ISO</label>
                <select
                  value={cForm.standardId}
                  onChange={(e) => setCForm({ ...cForm, standardId: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {db.standards.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Phiên bản</label>
                  <input
                    required
                    value={cForm.version}
                    onChange={(e) => setCForm({ ...cForm, version: e.target.value })}
                    className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Số chứng chỉ</label>
                  <input
                    required
                    value={cForm.certificateNumber}
                    onChange={(e) => setCForm({ ...cForm, certificateNumber: e.target.value })}
                    placeholder="VD: BSI-9001-2026-01"
                    className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tổ chức chứng nhận</label>
                <input
                  required
                  value={cForm.issuingBody}
                  onChange={(e) => setCForm({ ...cForm, issuingBody: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ngày cấp</label>
                  <input
                    type="date"
                    required
                    value={cForm.issuedDate}
                    onChange={(e) => setCForm({ ...cForm, issuedDate: e.target.value })}
                    className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ngày hết hạn</label>
                  <input
                    type="date"
                    required
                    value={cForm.expiryDate}
                    onChange={(e) => setCForm({ ...cForm, expiryDate: e.target.value })}
                    className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCert(false)}
                  className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
                >
                  {saving ? 'Đang lưu...' : 'Lưu chứng chỉ'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Vendors List Overview
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-cyan-300" />
            <span>Quản lý Nhà máy / Vendor ({filteredVendors.length})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Theo dõi năng lực tuân thủ, chứng chỉ ISO, lịch sử Audit và tình trạng NC/CAPA từng nhà máy
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã, QMR..."
              className="bg-[#071421] border border-[#1a4369] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400"
            />
          </div>
          {perms.canAddVendor && (
            <button
              onClick={() => setShowAddVendor(true)}
              className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm Vendor mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Vendors Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredVendors.map((v) => {
          const vAudits = db.audits.filter((a) => a.vendorId === v.id).length;
          const openNcs = db.ncs.filter((n) => n.vendorId === v.id && n.status !== 'Closed').length;
          const openCapas = db.capas.filter((c) => c.vendorId === v.id && c.status !== 'Closed').length;
          const scoreColor =
            v.complianceScore >= 94
              ? 'text-emerald-400'
              : v.complianceScore >= 92
              ? 'text-lime-400'
              : 'text-amber-400';

          return (
            <div
              key={v.id}
              onClick={() => onSelectVendor(v.id)}
              className="bg-[#0b1e32] hover:bg-[#0e2640] border border-[#174168] hover:border-cyan-400/60 rounded-xl p-4 cursor-pointer transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
                      <Factory className="w-4 h-4 text-cyan-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{v.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular">
                        Mã: {v.code} {v.isDemo ? '· Demo' : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-lg font-bold font-mono-tabular ${scoreColor}`}>
                      {v.complianceScore.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-slate-400">Tuân thủ ISO</div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-300">
                  <div className="flex items-center gap-2 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{v.address || 'Chưa cập nhật địa chỉ'}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">QMR: {v.qmrName || v.managerName}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono-tabular">{v.managerPhone || '—'}</span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#143554] text-[11px] text-slate-400">
                  <span className="text-slate-300 font-medium">Tiêu chuẩn áp dụng: </span>
                  {v.applicableStandardIds.length === 0
                    ? 'Chưa cấu hình'
                    : v.applicableStandardIds
                        .map((id) => db.standards.find((s) => s.id === id)?.code || id)
                        .join(' · ')}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#143554] text-center text-xs">
                <div className="bg-[#081523] rounded-lg py-1.5">
                  <div className="font-bold text-white font-mono-tabular">{vAudits}</div>
                  <div className="text-[10px] text-slate-400">Lượt Audit</div>
                </div>
                <div className="bg-[#081523] rounded-lg py-1.5">
                  <div className={`font-bold font-mono-tabular ${openNcs > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                    {openNcs}
                  </div>
                  <div className="text-[10px] text-slate-400">NC mở</div>
                </div>
                <div className="bg-[#081523] rounded-lg py-1.5">
                  <div className={`font-bold font-mono-tabular ${openCapas > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {openCapas}
                  </div>
                  <div className="text-[10px] text-slate-400">CAPA mở</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add New Vendor Modal */}
      {showAddVendor && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateVendor}
            className="w-full max-w-lg bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm nhà máy Vendor mới</h3>
              <button type="button" onClick={() => setShowAddVendor(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded bg-red-500/15 border border-red-400/40 text-xs text-red-200">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mã Vendor *</label>
                <input
                  required
                  value={vForm.code}
                  onChange={(e) => setVForm({ ...vForm, code: e.target.value })}
                  placeholder="VD: SEVT-08"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tên Vendor *</label>
                <input
                  required
                  value={vForm.name}
                  onChange={(e) => setVForm({ ...vForm, name: e.target.value })}
                  placeholder="VD: HANWHA TECH VINA"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Địa chỉ nhà máy</label>
              <input
                value={vForm.address}
                onChange={(e) => setVForm({ ...vForm, address: e.target.value })}
                placeholder="KCN Quế Võ II, Bắc Ninh"
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Người phụ trách</label>
                <input
                  value={vForm.managerName}
                  onChange={(e) => setVForm({ ...vForm, managerName: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Số điện thoại</label>
                <input
                  value={vForm.managerPhone}
                  onChange={(e) => setVForm({ ...vForm, managerPhone: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Đại diện QLCL (QMR)</label>
                <input
                  value={vForm.qmrName}
                  onChange={(e) => setVForm({ ...vForm, qmrName: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Email QMR</label>
                <input
                  type="email"
                  value={vForm.qmrEmail}
                  onChange={(e) => setVForm({ ...vForm, qmrEmail: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                Cấu hình tiêu chuẩn ISO áp dụng (tùy chọn theo từng Vendor)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {db.standards.map((s) => {
                  const checked = vForm.applicableStandardIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 p-2 rounded-lg bg-[#081523] border border-[#153657] text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setVForm((prev) => ({
                            ...prev,
                            applicableStandardIds: checked
                              ? prev.applicableStandardIds.filter((id) => id !== s.id)
                              : [...prev.applicableStandardIds, s.id],
                          }))
                        }
                      />
                      <span className="text-slate-200">{s.code}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddVendor(false)}
                className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
              >
                {saving ? 'Đang tạo...' : 'Tạo Vendor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
