import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Paperclip,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type {
  AppUser,
  IsoDatabase,
  NcSeverity,
  NcStatus,
  UploadedFileRef,
} from '../types/iso';
import {
  apiRequest,
  daysBetween,
  formatDateVi,
  getRolePermissions,
  uploadFileToServer,
} from '../utils/api';

interface NcModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  onRefresh: () => Promise<void>;
  onOpenCapaByNcId: (ncId: string) => void;
}

const NC_STATUS_FLOW: NcStatus[] = [
  'Open',
  'Assigned',
  'In Progress',
  'Pending Verification',
  'Closed',
];

export const NcModule: React.FC<NcModuleProps> = ({
  db,
  currentUser,
  onRefresh,
  onOpenCapaByNcId,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const today = db.config.referenceToday;

  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [stdFilter, setStdFilter] = useState('ALL');
  const [sevFilter, setSevFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileRef[]>([]);

  const [form, setForm] = useState({
    vendorId: db.vendors[0]?.id || '',
    standardId: db.standards[0]?.id || '',
    clauseNumber: '8.1',
    description: '',
    severity: 'Minor' as NcSeverity,
    assigneeName: '',
    deadline: '2026-12-18',
    isRecurrent: false,
  });

  const filteredNcs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.ncs.filter((n) => {
      if (vendorFilter !== 'ALL' && n.vendorId !== vendorFilter) return false;
      if (stdFilter !== 'ALL' && n.standardId !== stdFilter) return false;
      if (sevFilter !== 'ALL' && n.severity !== sevFilter) return false;
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (
        q &&
        !n.ncCode.toLowerCase().includes(q) &&
        !n.description.toLowerCase().includes(q) &&
        !n.assigneeName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [db.ncs, search, vendorFilter, stdFilter, sevFilter, statusFilter]);

  const stats = useMemo(() => {
    const open = db.ncs.filter((n) => n.status !== 'Closed').length;
    const overdue = db.ncs.filter(
      (n) => n.status !== 'Closed' && daysBetween(today, n.deadline) < 0
    ).length;
    const major = db.ncs.filter((n) => n.status !== 'Closed' && n.severity !== 'Minor').length;
    const recurrent = db.ncs.filter((n) => n.isRecurrent && n.status !== 'Closed').length;
    return { total: db.ncs.length, open, overdue, major, recurrent };
  }, [db.ncs, today]);

  const handleCreateNc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    try {
      const v = db.vendors.find((x) => x.id === form.vendorId);
      await apiRequest('/api/ncs', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          assigneeName: form.assigneeName || v?.qmrName || 'QMR Vendor',
          evidenceFiles: uploadedFiles,
        }),
      });
      setShowCreate(false);
      setUploadedFiles([]);
      setForm({
        vendorId: db.vendors[0]?.id || '',
        standardId: db.standards[0]?.id || '',
        clauseNumber: '8.1',
        description: '',
        severity: 'Minor',
        assigneeName: '',
        deadline: '2026-12-18',
        isRecurrent: false,
      });
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi ghi nhận NC');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateNcStatus = async (ncId: string, status: NcStatus) => {
    setErrMsg('');
    try {
      await apiRequest(`/api/ncs/${ncId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái NC');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>Quản lý điểm Không phù hợp (NC)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Theo dõi vòng đời xử lý NC: Open → Assigned → In Progress → Pending Verification → Closed
          </p>
        </div>

        {perms.canCreateNc && (
          <button
            onClick={() => setShowCreate(true)}
            className="px-3.5 py-2 rounded-lg bg-red-600/85 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ghi nhận NC mới</span>
          </button>
        )}
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-3">
          <div className="text-[11px] text-slate-400">Tổng NC ghi nhận</div>
          <div className="text-xl font-bold text-white font-mono-tabular mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-3">
          <div className="text-[11px] text-slate-400">Đang mở</div>
          <div className="text-xl font-bold text-amber-400 font-mono-tabular mt-0.5">{stats.open}</div>
        </div>
        <div className="bg-[#0b1e32] border border-red-500/40 rounded-xl p-3">
          <div className="text-[11px] text-slate-400">Quá hạn xử lý</div>
          <div className="text-xl font-bold text-red-400 font-mono-tabular mt-0.5">{stats.overdue}</div>
        </div>
        <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-3">
          <div className="text-[11px] text-slate-400">Major / Critical</div>
          <div className="text-xl font-bold text-red-300 font-mono-tabular mt-0.5">{stats.major}</div>
        </div>
        <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-3">
          <div className="text-[11px] text-slate-400">NC tái diễn</div>
          <div className="text-xl font-bold text-amber-300 font-mono-tabular mt-0.5">{stats.recurrent}</div>
        </div>
      </div>

      {errMsg && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
          {errMsg}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 bg-[#0b1e32] border border-[#174168] rounded-xl p-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã NC, nội dung, người phụ trách..."
            className="w-full bg-[#071421] border border-[#1a4369] rounded-lg pl-8 pr-3 py-1.5 text-white placeholder-slate-400"
          />
        </div>
        <select
          value={vendorFilter}
          onChange={(e) => setVendorFilter(e.target.value)}
          className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="ALL">Tất cả Vendor</option>
          {db.vendors.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
        <select
          value={stdFilter}
          onChange={(e) => setStdFilter(e.target.value)}
          className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="ALL">Tất cả ISO</option>
          {db.standards.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code}
            </option>
          ))}
        </select>
        <select
          value={sevFilter}
          onChange={(e) => setSevFilter(e.target.value)}
          className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="ALL">Mức độ</option>
          <option value="Minor">Minor</option>
          <option value="Major">Major</option>
          <option value="Critical">Critical</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="ALL">Trạng thái</option>
          {NC_STATUS_FLOW.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <section className="bg-[#0b1e32] border border-[#174168] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#163a5c] bg-[#081726] text-slate-400">
                <th className="py-3 px-4">Mã NC</th>
                <th className="py-3 px-3">Vendor & ISO</th>
                <th className="py-3 px-3">Nội dung không phù hợp</th>
                <th className="py-3 px-3">Mức độ</th>
                <th className="py-3 px-3">Phụ trách</th>
                <th className="py-3 px-3">Deadline</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-4 text-right">CAPA liên kết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12304d]">
              {filteredNcs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Không có điểm không phù hợp nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredNcs.map((n) => {
                  const vendor = db.vendors.find((v) => v.id === n.vendorId);
                  const std = db.standards.find((s) => s.id === n.standardId);
                  const isOverdue = n.status !== 'Closed' && daysBetween(today, n.deadline) < 0;

                  return (
                    <tr key={n.id} className="hover:bg-[#0f2942]">
                      <td className="py-3 px-4 font-mono-tabular text-cyan-300 align-top whitespace-nowrap">
                        <div>{n.ncCode}</div>
                        {n.isRecurrent && (
                          <span className="text-[10px] text-red-400 font-semibold">Tái diễn</span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <div className="font-semibold text-white">{vendor?.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {std?.code} · Điều khoản {n.clauseNumber}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top max-w-[320px]">
                        <div className="text-slate-200">{n.description}</div>
                        {n.evidenceFiles.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {n.evidenceFiles.map((ef) => (
                              <a
                                key={ef.id}
                                href={ef.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:underline"
                              >
                                <Paperclip className="w-3 h-3" />
                                <span>{ef.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            n.severity === 'Critical' || n.severity === 'Major'
                              ? 'text-red-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {n.severity}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top text-slate-200 whitespace-nowrap">
                        {n.assigneeName}
                      </td>
                      <td className="py-3 px-3 align-top font-mono-tabular whitespace-nowrap">
                        <div className={isOverdue ? 'text-red-400 font-bold' : 'text-slate-300'}>
                          {formatDateVi(n.deadline)}
                        </div>
                        {isOverdue && (
                          <div className="text-[10px] text-red-400">Quá hạn</div>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        {perms.canUpdateVendorCapa ? (
                          <select
                            value={n.status}
                            onChange={(e) => handleUpdateNcStatus(n.id, e.target.value as NcStatus)}
                            className="bg-[#071421] border border-[#1a4369] rounded px-2 py-1 text-xs text-white"
                          >
                            {NC_STATUS_FLOW.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-200">{n.status}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <button
                          onClick={() => onOpenCapaByNcId(n.id)}
                          className="text-cyan-300 hover:text-cyan-200 font-medium inline-flex items-center gap-1"
                        >
                          <span>Xử lý CAPA</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Create NC */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNc}
            className="w-full max-w-lg bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Ghi nhận điểm Không phù hợp (NC)</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Vendor *</label>
                <select
                  value={form.vendorId}
                  onChange={(e) => setForm({ ...form, vendorId: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {db.vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tiêu chuẩn ISO *</label>
                <select
                  value={form.standardId}
                  onChange={(e) => setForm({ ...form, standardId: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {db.standards.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Điều khoản (Clause)</label>
                <input
                  required
                  value={form.clauseNumber}
                  onChange={(e) => setForm({ ...form, clauseNumber: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mức độ nghiêm trọng</label>
                <select
                  value={form.severity}
                  onChange={(e) => setForm({ ...form, severity: e.target.value as NcSeverity })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Minor">Minor (Nhẹ)</option>
                  <option value="Major">Major (Nghiêm trọng)</option>
                  <option value="Critical">Critical (Khẩn cấp)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Deadline xử lý</label>
                <input
                  type="date"
                  required
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Nội dung không phù hợp *</label>
              <textarea
                required
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Mô tả rõ vị trí, bằng chứng khách quan và yêu cầu bị vi phạm..."
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Người phụ trách</label>
                <input
                  value={form.assigneeName}
                  onChange={(e) => setForm({ ...form, assigneeName: e.target.value })}
                  placeholder="Mặc định QMR Vendor"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isRecurrent}
                  onChange={(e) => setForm({ ...form, isRecurrent: e.target.checked })}
                />
                <span>Đánh dấu NC tái diễn</span>
              </label>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Đính kèm hình ảnh / bằng chứng</label>
              <input
                type="file"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const ref = await uploadFileToServer(file);
                    setUploadedFiles((prev) => [...prev, ref]);
                  }
                }}
                className="text-xs text-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-red-600 text-xs font-semibold text-white">
                {saving ? 'Đang ghi nhận...' : 'Lưu NC & Khởi tạo CAPA'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
