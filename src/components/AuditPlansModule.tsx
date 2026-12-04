import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  List,
  Play,
  Plus,
  X,
} from 'lucide-react';
import type {
  AppUser,
  AuditPlan,
  AuditPlanStatus,
  IsoDatabase,
} from '../types/iso';
import { apiRequest, formatDateVi, getRolePermissions } from '../utils/api';

interface AuditPlansModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  onRefresh: () => Promise<void>;
  onStartAuditFromPlan: (plan: AuditPlan) => Promise<void>;
}

const STATUS_LABEL: Record<AuditPlanStatus, { text: string; cls: string }> = {
  Draft: { text: 'Nháp (Draft)', cls: 'text-slate-400' },
  Planned: { text: 'Đã lập lịch', cls: 'text-cyan-300' },
  'In Progress': { text: 'Đang thực hiện', cls: 'text-amber-400' },
  Completed: { text: 'Hoàn thành', cls: 'text-emerald-400' },
  Overdue: { text: 'Quá hạn', cls: 'text-red-400' },
  Cancelled: { text: 'Đã hủy', cls: 'text-slate-500' },
};

export const AuditPlansModule: React.FC<AuditPlansModuleProps> = ({
  db,
  currentUser,
  onRefresh,
  onStartAuditFromPlan,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [vendorFilter, setVendorFilter] = useState<string>('ALL');
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11); // 0-indexed -> 11 = December 2026
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const [form, setForm] = useState({
    period: '2026 - Q4',
    planCycle: 'Quý' as AuditPlan['planCycle'],
    vendorId: db.vendors[0]?.id || '',
    standardId: db.standards[0]?.id || '',
    auditType: 'Đánh giá định kỳ' as AuditPlan['auditType'],
    scope: '',
    auditorId: db.users.find((u) => u.role === 'ISO Auditor')?.id || currentUser.id,
    startDate: '2026-12-15',
    endDate: '2026-12-16',
    status: 'Planned' as AuditPlanStatus,
  });

  const filteredPlans = useMemo(() => {
    return db.auditPlans
      .filter((p) => statusFilter === 'ALL' || p.status === statusFilter)
      .filter((p) => vendorFilter === 'ALL' || p.vendorId === vendorFilter)
      .slice()
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [db.auditPlans, statusFilter, vendorFilter]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    try {
      const auditor = db.users.find((u) => u.id === form.auditorId);
      await apiRequest('/api/audit-plans', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          auditorName: auditor?.name || currentUser.name,
        }),
      });
      setShowCreate(false);
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi tạo kế hoạch');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (planId: string, status: AuditPlanStatus) => {
    try {
      await apiRequest(`/api/audit-plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái');
    }
  };

  // Calendar grid generation
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: { day: number | null; isoDate?: string }[] = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(calMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ day: d, isoDate: `${calYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [calYear, calMonth]);

  const monthNames = [
    'Tháng 01', 'Tháng 02', 'Tháng 03', 'Tháng 04', 'Tháng 05', 'Tháng 06',
    'Tháng 07', 'Tháng 08', 'Tháng 09', 'Tháng 10', 'Tháng 11', 'Tháng 12',
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-cyan-300" />
            <span>Kế hoạch & Thực hiện Audit ({filteredPlans.length})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Lập kế hoạch đánh giá ISO theo Năm / Quý / Tháng, phân công Auditor và theo dõi tiến độ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-[#071421] border border-[#1a4369] rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-[#12426e] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách</span>
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 ${
                viewMode === 'calendar' ? 'bg-[#12426e] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Lịch (Calendar)</span>
            </button>
          </div>

          {perms.canPlanAudit && (
            <button
              onClick={() => setShowCreate(true)}
              className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Lập kế hoạch Audit</span>
            </button>
          )}
        </div>
      </div>

      {errMsg && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
          {errMsg}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-[#0b1e32] border border-[#174168] rounded-xl px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">Vendor:</span>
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
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400">Trạng thái:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
          >
            <option value="ALL">Tất cả</option>
            {Object.keys(STATUS_LABEL).map((k) => (
              <option key={k} value={k}>
                {STATUS_LABEL[k as AuditPlanStatus].text}
              </option>
            ))}
          </select>
        </div>
      </div>

      {viewMode === 'list' ? (
        <section className="bg-[#0b1e32] border border-[#174168] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#163a5c] bg-[#081726] text-slate-400">
                  <th className="py-3 px-4">Mã KH</th>
                  <th className="py-3 px-3">Kỳ</th>
                  <th className="py-3 px-3">Nhà máy Vendor</th>
                  <th className="py-3 px-3">Tiêu chuẩn & Hình thức</th>
                  <th className="py-3 px-3">Auditor</th>
                  <th className="py-3 px-3">Thời gian</th>
                  <th className="py-3 px-3">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12304d]">
                {filteredPlans.map((plan) => {
                  const vendor = db.vendors.find((v) => v.id === plan.vendorId);
                  const std = db.standards.find((s) => s.id === plan.standardId);
                  const st = STATUS_LABEL[plan.status];
                  return (
                    <tr key={plan.id} className="hover:bg-[#0f2942]">
                      <td className="py-3 px-4 font-mono-tabular text-cyan-300 whitespace-nowrap">
                        {plan.code}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-300">
                        {plan.period} ({plan.planCycle})
                      </td>
                      <td className="py-3 px-3 font-semibold text-white">
                        {vendor?.name || plan.vendorId}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-white">
                          {std?.code || plan.standardId} · {plan.auditType}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[260px]">
                          {plan.scope}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-200 whitespace-nowrap">
                        {plan.auditorName}
                      </td>
                      <td className="py-3 px-3 font-mono-tabular text-slate-300 whitespace-nowrap">
                        {formatDateVi(plan.startDate)} – {formatDateVi(plan.endDate)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {perms.canPlanAudit ? (
                          <select
                            value={plan.status}
                            onChange={(e) =>
                              handleStatusChange(plan.id, e.target.value as AuditPlanStatus)
                            }
                            className={`bg-[#071421] border border-[#1a4369] rounded px-2 py-1 text-xs font-medium ${st.cls}`}
                          >
                            {Object.keys(STATUS_LABEL).map((k) => (
                              <option key={k} value={k}>
                                {STATUS_LABEL[k as AuditPlanStatus].text}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`font-medium ${st.cls}`}>{st.text}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {perms.canExecuteAudit &&
                          plan.status !== 'Completed' &&
                          plan.status !== 'Cancelled' && (
                            <button
                              onClick={() => onStartAuditFromPlan(plan)}
                              className="px-2.5 py-1.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/45 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3" />
                              <span>Thực hiện Audit</span>
                            </button>
                          )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Lịch đánh giá {monthNames[calMonth]} / {calYear}
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => y - 1);
                  } else setCalMonth((m) => m - 1);
                }}
                className="p-1.5 rounded-lg bg-[#081523] border border-[#1a4369] text-slate-300 hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  if (calMonth === 11) {
                    setCalMonth(0);
                    setCalYear((y) => y + 1);
                  } else setCalMonth((m) => m + 1);
                }}
                className="p-1.5 rounded-lg bg-[#081523] border border-[#1a4369] text-slate-300 hover:text-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-400">
            {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'].map((d) => (
              <div key={d} className="py-1.5">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => {
              const dayPlans = cell.isoDate
                ? filteredPlans.filter(
                    (p) => cell.isoDate! >= p.startDate && cell.isoDate! <= p.endDate
                  )
                : [];
              return (
                <div
                  key={idx}
                  className={`min-h-[88px] rounded-lg border p-1.5 text-xs ${
                    cell.day
                      ? 'bg-[#081523] border-[#153657]'
                      : 'bg-transparent border-transparent'
                  }`}
                >
                  {cell.day && (
                    <>
                      <div className="text-[11px] font-mono-tabular text-slate-400 mb-1">
                        {cell.day}
                      </div>
                      <div className="space-y-1">
                        {dayPlans.map((p) => {
                          const v = db.vendors.find((x) => x.id === p.vendorId);
                          const s = db.standards.find((x) => x.id === p.standardId);
                          return (
                            <button
                              key={p.id}
                              onClick={() => perms.canExecuteAudit && onStartAuditFromPlan(p)}
                              className={`w-full text-left px-1.5 py-1 rounded text-[10px] font-medium truncate ${
                                p.status === 'Completed'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : p.status === 'In Progress'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/30'
                              }`}
                              title={`${v?.name} · ${s?.code} (${p.auditType})`}
                            >
                              {v?.code} · {s?.code}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Modal: Create Audit Plan */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePlan}
            className="w-full max-w-lg bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Lập kế hoạch đánh giá ISO mới</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Chu kỳ lập kế hoạch</label>
                <select
                  value={form.planCycle}
                  onChange={(e) => setForm({ ...form, planCycle: e.target.value as AuditPlan['planCycle'] })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Năm">Năm</option>
                  <option value="Quý">Quý</option>
                  <option value="Tháng">Tháng</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Kỳ đánh giá</label>
                <input
                  required
                  value={form.period}
                  onChange={(e) => setForm({ ...form, period: e.target.value })}
                  placeholder="2026 - Q4"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Chọn Vendor *</label>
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
                <label className="block text-xs text-slate-300 mb-1">Chọn Tiêu chuẩn ISO *</label>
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Hình thức đánh giá</label>
                <select
                  value={form.auditType}
                  onChange={(e) => setForm({ ...form, auditType: e.target.value as AuditPlan['auditType'] })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Đánh giá định kỳ">Đánh giá định kỳ</option>
                  <option value="Giám sát">Giám sát</option>
                  <option value="Tái đánh giá">Tái đánh giá</option>
                  <option value="Đột xuất">Đột xuất</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Chỉ định Auditor</label>
                <select
                  value={form.auditorId}
                  onChange={(e) => setForm({ ...form, auditorId: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {db.users
                    .filter((u) => u.role === 'ISO Auditor' || u.role === 'Master Admin')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Phạm vi đánh giá *</label>
              <input
                required
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value })}
                placeholder="Xưởng lắp ráp, Kho hóa chất, Phòng hiệu chuẩn..."
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ngày bắt đầu</label>
                <input
                  type="date"
                  required
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ngày kết thúc</label>
                <input
                  type="date"
                  required
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                {saving ? 'Đang lưu...' : 'Lưu kế hoạch'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
