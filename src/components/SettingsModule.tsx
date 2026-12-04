import React, { useState } from 'react';
import {
  History,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { AppUser, IsoDatabase, UserRole } from '../types/iso';
import { apiRequest, getRolePermissions } from '../utils/api';

interface SettingsModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  onRefresh: () => Promise<void>;
}

const ROLES: UserRole[] = [
  'Master Admin',
  'Outsourcing Management',
  'ISO Auditor',
  'Vendor Admin',
  'Vendor Staff',
];

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  db,
  currentUser,
  onRefresh,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const [tab, setTab] = useState<'rbac' | 'rules' | 'logs'>('rbac');
  const [configDraft, setConfigDraft] = useState(db.config);
  const [showAddUser, setShowAddUser] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [uForm, setUForm] = useState({
    name: '',
    email: '',
    role: 'Vendor Staff' as UserRole,
    scopedVendorId: db.vendors[0]?.id || '',
    title: '',
  });

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    try {
      await apiRequest('/api/config', {
        method: 'PUT',
        body: JSON.stringify(configDraft),
      });
      await onRefresh();
      setMsg('Đã lưu cấu hình quy trình & ngưỡng cảnh báo hệ thống.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi lưu cấu hình');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    try {
      const needsScope = uForm.role === 'Vendor Admin' || uForm.role === 'Vendor Staff';
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          ...uForm,
          scopedVendorId: needsScope ? uForm.scopedVendorId : null,
        }),
      });
      setShowAddUser(false);
      setUForm({ name: '', email: '', role: 'Vendor Staff', scopedVendorId: db.vendors[0]?.id || '', title: '' });
      await onRefresh();
      setMsg('Đã tạo tài khoản người dùng mới.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi tạo tài khoản');
    }
  };

  const handleRoleUpdate = async (userId: string, role: UserRole) => {
    setErrMsg('');
    try {
      const target = db.users.find((u) => u.id === userId);
      const needsScope = role === 'Vendor Admin' || role === 'Vendor Staff';
      await apiRequest(`/api/users/${userId}`, {
        method: 'PUT',
        body: JSON.stringify({
          role,
          scopedVendorId: needsScope ? target?.scopedVendorId || db.vendors[0]?.id : null,
        }),
      });
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi cập nhật phân quyền');
    }
  };

  const handleResetDemo = async () => {
    try {
      await apiRequest('/api/reset-demo', { method: 'POST' });
      await onRefresh();
      setMsg('Đã khôi phục dữ liệu mẫu (Demo) ban đầu.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi khôi phục');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Settings className="w-4 h-4 text-cyan-300" />
            <span>Cấu hình hệ thống, Phân quyền (RBAC) & Audit Log</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Quản lý 5 vai trò phân quyền, quy tắc đóng CAPA, ngưỡng cảnh báo và nhật ký thao tác hệ thống
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#071421] border border-[#1a4369] rounded-lg p-1 text-xs">
          <button
            onClick={() => setTab('rbac')}
            className={`px-3 py-1.5 rounded flex items-center gap-1.5 ${
              tab === 'rbac' ? 'bg-[#12426e] text-white font-semibold' : 'text-slate-400'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Phân quyền RBAC</span>
          </button>
          <button
            onClick={() => setTab('rules')}
            className={`px-3 py-1.5 rounded flex items-center gap-1.5 ${
              tab === 'rules' ? 'bg-[#12426e] text-white font-semibold' : 'text-slate-400'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Quy tắc & Cảnh báo</span>
          </button>
          <button
            onClick={() => setTab('logs')}
            className={`px-3 py-1.5 rounded flex items-center gap-1.5 ${
              tab === 'logs' ? 'bg-[#12426e] text-white font-semibold' : 'text-slate-400'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit Log ({db.auditLogs.length})</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs">
          {msg}
        </div>
      )}
      {errMsg && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
          {errMsg}
        </div>
      )}

      {tab === 'rbac' && (
        <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Danh sách tài khoản & Ma trận phân quyền
            </h3>
            {perms.canManageSystem && (
              <button
                onClick={() => setShowAddUser(true)}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm tài khoản</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#163a5c] text-slate-400">
                  <th className="py-2.5 pr-3">Họ tên</th>
                  <th className="py-2.5 pr-3">Email</th>
                  <th className="py-2.5 pr-3">Chức danh</th>
                  <th className="py-2.5 pr-3">Phạm vi Vendor</th>
                  <th className="py-2.5 text-right">Vai trò (Role)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12304d]">
                {db.users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#0f2942]">
                    <td className="py-2.5 pr-3 font-semibold text-white">{u.name}</td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-slate-300">{u.email}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{u.title}</td>
                    <td className="py-2.5 pr-3 text-cyan-300">
                      {u.scopedVendorId
                        ? db.vendors.find((v) => v.id === u.scopedVendorId)?.name || u.scopedVendorId
                        : 'Toàn tập đoàn'}
                    </td>
                    <td className="py-2.5 text-right">
                      {perms.canManageSystem ? (
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleUpdate(u.id, e.target.value as UserRole)}
                          className="bg-[#071421] border border-[#1a4369] rounded px-2.5 py-1 text-xs text-white"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-200">{u.role}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'rules' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-[#0b1e32] border border-[#174168] rounded-xl p-5 space-y-4 max-w-2xl"
        >
          <h3 className="text-sm font-semibold text-white">
            Cấu hình quy trình xác minh CAPA & Ngưỡng cảnh báo tự động
          </h3>

          <label className="flex items-center justify-between p-3 rounded-lg bg-[#081523] border border-[#153657] cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">
                Bắt buộc Auditor xác nhận hiệu lực trước khi đóng CAPA
              </div>
              <div className="text-[11px] text-slate-400">
                Ngăn chặn đóng hồ sơ CAPA nếu chưa đạt trạng thái Verified Effective
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!perms.canManageSystem}
              checked={configDraft.requireVerificationBeforeCloseCapa}
              onChange={(e) =>
                setConfigDraft({
                  ...configDraft,
                  requireVerificationBeforeCloseCapa: e.target.checked,
                })
              }
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Cảnh báo CAPA trước (ngày)</label>
              <input
                type="number"
                disabled={!perms.canManageSystem}
                value={configDraft.capaWarningDays}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, capaWarningDays: Number(e.target.value) })
                }
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Cảnh báo chứng chỉ ISO (ngày)</label>
              <input
                type="number"
                disabled={!perms.canManageSystem}
                value={configDraft.certificateWarningDays}
                onChange={(e) =>
                  setConfigDraft({
                    ...configDraft,
                    certificateWarningDays: Number(e.target.value),
                  })
                }
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Cảnh báo tài liệu ISO (ngày)</label>
              <input
                type="number"
                disabled={!perms.canManageSystem}
                value={configDraft.documentWarningDays}
                onChange={(e) =>
                  setConfigDraft({
                    ...configDraft,
                    documentWarningDays: Number(e.target.value),
                  })
                }
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-white"
              />
            </div>
          </div>

          {perms.canManageSystem && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#153657]">
              <button
                type="button"
                onClick={handleResetDemo}
                className="px-3.5 py-2 rounded-lg bg-[#081523] hover:bg-[#102942] border border-amber-500/40 text-amber-300 text-xs font-medium flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục dữ liệu mẫu (Demo)</span>
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu cấu hình</span>
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'logs' && (
        <section className="bg-[#0b1e32] border border-[#174168] rounded-xl overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#163a5c] bg-[#081726] text-slate-400">
                  <th className="py-3 px-4">Thời gian</th>
                  <th className="py-3 px-3">Người thực hiện</th>
                  <th className="py-3 px-3">Vai trò</th>
                  <th className="py-3 px-3">Module</th>
                  <th className="py-3 px-3">Hành động</th>
                  <th className="py-3 px-4">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12304d]">
                {db.auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#0f2942]">
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-300 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap">
                      {log.userName}
                    </td>
                    <td className="py-2.5 px-3 text-cyan-300 whitespace-nowrap">
                      {log.userRole}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {log.module}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-amber-300 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-200">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal: Add User */}
      {showAddUser && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="w-full max-w-md bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm tài khoản & Phân quyền mới</h3>
              <button type="button" onClick={() => setShowAddUser(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Họ và tên *</label>
              <input
                required
                value={uForm.name}
                onChange={(e) => setUForm({ ...uForm, name: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Email *</label>
              <input
                type="email"
                required
                value={uForm.email}
                onChange={(e) => setUForm({ ...uForm, email: e.target.value })}
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Vai trò (Role)</label>
                <select
                  value={uForm.role}
                  onChange={(e) => setUForm({ ...uForm, role: e.target.value as UserRole })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Chức danh</label>
                <input
                  value={uForm.title}
                  onChange={(e) => setUForm({ ...uForm, title: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            {(uForm.role === 'Vendor Admin' || uForm.role === 'Vendor Staff') && (
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Gán phạm vi nhà máy Vendor
                </label>
                <select
                  value={uForm.scopedVendorId}
                  onChange={(e) => setUForm({ ...uForm, scopedVendorId: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {db.vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddUser(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                Tạo tài khoản
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
