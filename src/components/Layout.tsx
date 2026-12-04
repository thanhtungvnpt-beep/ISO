import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Factory,
  FileText,
  HelpCircle,
  Home,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { AppUser, IsoDatabase } from '../types/iso';
import { computeSystemAlerts } from '../utils/api';

export type NavTabId =
  | 'dashboard'
  | 'standards'
  | 'vendors'
  | 'plans'
  | 'audits'
  | 'nc'
  | 'capa'
  | 'documents'
  | 'reports'
  | 'settings';

interface LayoutProps {
  activeTab: NavTabId;
  onChangeTab: (tab: NavTabId) => void;
  db: IsoDatabase;
  currentUser: AppUser;
  onSwitchUser: (userId: string) => void;
  onSelectVendor: (vendorId: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Trang chủ', icon: Home },
  { id: 'standards', label: 'Hệ thống ISO', icon: ShieldCheck },
  { id: 'vendors', label: 'Nhà máy / Vendor', icon: Building2 },
  { id: 'plans', label: 'Kế hoạch & Thực hiện', icon: CalendarClock },
  { id: 'audits', label: 'Đánh giá (Audit)', icon: ClipboardCheck },
  { id: 'nc', label: 'Không phù hợp (NC)', icon: AlertTriangle },
  { id: 'capa', label: 'Hành động khắc phục (CAPA)', icon: CheckCircle2 },
  { id: 'documents', label: 'Hồ sơ & Tài liệu', icon: FileText },
  { id: 'reports', label: 'Báo cáo & KPI', icon: BarChart3 },
  { id: 'settings', label: 'Cấu hình hệ thống', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onChangeTab,
  db,
  currentUser,
  onSwitchUser,
  onSelectVendor,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const alerts = useMemo(() => computeSystemAlerts(db), [db]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; label: string; sub: string; tab: NavTabId; vendorId?: string }[] = [];

    db.vendors.forEach((v) => {
      if (v.name.toLowerCase().includes(q) || v.code.toLowerCase().includes(q)) {
        results.push({ type: 'Vendor', label: v.name, sub: v.address, tab: 'vendors', vendorId: v.id });
      }
    });
    db.standards.forEach((s) => {
      if (s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
        results.push({ type: 'Tiêu chuẩn', label: s.code, sub: s.name, tab: 'standards' });
      }
    });
    db.ncs.forEach((n) => {
      if (n.ncCode.toLowerCase().includes(q) || n.description.toLowerCase().includes(q)) {
        results.push({ type: 'NC', label: n.ncCode, sub: n.description, tab: 'nc' });
      }
    });
    db.capas.slice(0, 15).forEach((c) => {
      if (c.capaCode.toLowerCase().includes(q) || c.correctiveAction.toLowerCase().includes(q)) {
        results.push({ type: 'CAPA', label: c.capaCode, sub: c.rootCauseSummary || c.ncCode, tab: 'capa' });
      }
    });
    db.documents.forEach((d) => {
      if (d.docCode.toLowerCase().includes(q) || d.title.toLowerCase().includes(q)) {
        results.push({ type: 'Tài liệu', label: d.docCode, sub: d.title, tab: 'documents' });
      }
    });
    return results.slice(0, 10);
  }, [searchQuery, db]);

  const roleBadgeColor = (role: string) => {
    switch (role) {
      case 'Master Admin':
        return 'text-cyan-300';
      case 'ISO Auditor':
        return 'text-emerald-300';
      case 'Outsourcing Management':
        return 'text-sky-300';
      default:
        return 'text-amber-300';
    }
  };

  return (
    <div className="min-h-screen bg-[#071421] text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Fixed Left Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 w-[248px] bg-[#081726] border-r border-[#12304d] flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#12304d] bg-gradient-to-b from-[#0b2238] to-[#081726]">
          <button
            onClick={() => {
              onChangeTab('dashboard');
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="w-9 h-9 rounded-lg bg-[#0d3559] border border-cyan-400/40 flex items-center justify-center shadow-inner">
              <Factory className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <div className="text-[19px] font-bold tracking-tight text-white leading-none">
                OOS ISO
              </div>
              <div className="text-[10px] text-cyan-300/80 tracking-wider mt-1">
                OUTSOURCING GROUP
              </div>
            </div>
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            aria-label="Đóng menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 py-3 overflow-y-auto">
          <ul className="space-y-0.5 px-2.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <li key={item.id}>
                  <button
                    onClick={() => {
                      onChangeTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors text-left ${
                      isActive
                        ? 'bg-gradient-to-r from-[#124c7d] via-[#0e3960] to-transparent text-white border border-cyan-400/35 shadow-[inset_0_1px_0_rgba(56,189,248,0.2)]'
                        : 'text-slate-300 hover:text-white hover:bg-[#0d243a] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 ${
                        isActive ? 'text-cyan-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom Demo & Scope Notice */}
        <div className="p-3.5 border-t border-[#12304d] bg-[#071421]/60">
          <div className="text-[11px] text-slate-400 leading-relaxed">
            <div className="font-semibold text-cyan-300 mb-0.5">
              OOS ISO – VENDOR PRO
            </div>
            <div>
              {currentUser.scopedVendorId
                ? `Phạm vi: ${db.vendors.find((v) => v.id === currentUser.scopedVendorId)?.name || 'Vendor'}`
                : 'Phạm vi: Toàn bộ 7 nhà máy Vendor'}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Top Header Banner */}
        <header className="no-print sticky top-0 z-30 h-[72px] bg-[#08192b] border-b border-[#163a5c] relative">
          {/* Subtle industrial SVG skyline motif on right side */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-25">
            <svg
              viewBox="0 0 1200 72"
              preserveAspectRatio="none"
              className="w-full h-full"
            >
              <defs>
                <linearGradient id="hdrGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#071421" stopOpacity="0.95" />
                  <stop offset="55%" stopColor="#0e3a60" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#08243d" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              <rect width="1200" height="72" fill="url(#hdrGrad)" />
              <path
                d="M580 72 L580 34 L615 34 L615 20 L630 20 L630 34 L665 34 L665 14 L675 14 L675 34 L720 34 L720 26 L770 26 L770 42 L820 42 L820 18 L850 18 L850 42 L910 42 L910 22 L950 22 L950 72 Z"
                fill="#1d5f94"
                opacity="0.35"
              />
            </svg>
          </div>

          <div className="relative h-full px-4 lg:px-6 flex items-center justify-between gap-4">
            {/* Left: Mobile Trigger + Product Name */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg bg-[#0d243b] border border-[#1a4369] text-slate-200 hover:text-white"
                aria-label="Mở menu điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[19px] font-bold tracking-wide text-white truncate">
                  OOS ISO – ISO VENDOR MANAGEMENT PRO
                </h1>
                <p className="text-[12px] text-slate-300/85 truncate hidden sm:block">
                  Hệ thống quản lý tuân thủ tiêu chuẩn ISO tại các nhà máy Vendor
                </p>
              </div>
            </div>

            {/* Right: Search, Alerts Bell, Help, User Role Switcher */}
            <div className="flex items-center gap-2.5 shrink-0">
              {/* Global Search */}
              <button
                onClick={() => setSearchOpen(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0c233a] hover:bg-[#11304f] border border-[#1b466e] text-slate-300 hover:text-white text-[13px] transition-colors whitespace-nowrap shrink-0"
                title="Tìm kiếm toàn hệ thống"
              >
                <Search className="w-4 h-4 text-cyan-300" />
                <span className="hidden md:inline">Tìm kiếm...</span>
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => {
                    setAlertsOpen(!alertsOpen);
                    setUserMenuOpen(false);
                  }}
                  className="relative p-2.5 rounded-lg bg-[#0c233a] hover:bg-[#11304f] border border-[#1b466e] text-slate-200 transition-colors"
                  aria-label="Cảnh báo hệ thống"
                >
                  <Bell className="w-4 h-4" />
                  {alerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {alerts.length}
                    </span>
                  )}
                </button>

                {alertsOpen && (
                  <div className="absolute right-0 mt-2 w-[340px] sm:w-[390px] bg-[#0b1f33] border border-[#1e4b75] rounded-xl shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#163a5c] flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">
                        Cảnh báo & Nhắc việc ({alerts.length})
                      </span>
                      <button
                        onClick={() => setAlertsOpen(false)}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="max-h-[340px] overflow-y-auto divide-y divide-[#12304d]">
                      {alerts.length === 0 ? (
                        <div className="p-5 text-center text-xs text-slate-400">
                          Không có cảnh báo quá hạn hoặc sắp đến hạn.
                        </div>
                      ) : (
                        alerts.map((al) => (
                          <button
                            key={al.id}
                            onClick={() => {
                              setAlertsOpen(false);
                              if (al.vendorId) onSelectVendor(al.vendorId);
                              else onChangeTab(al.targetTab as NavTabId);
                            }}
                            className="w-full px-4 py-3 text-left hover:bg-[#102b46] transition-colors flex items-start gap-3"
                          >
                            <AlertTriangle
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                al.severity === 'critical'
                                  ? 'text-red-400'
                                  : al.severity === 'warning'
                                  ? 'text-amber-400'
                                  : 'text-cyan-400'
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-[13px] text-slate-100 leading-snug">
                                {al.title}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-1">
                                {al.timeLabel}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Help */}
              <button
                onClick={() => setHelpOpen(true)}
                className="p-2.5 rounded-lg bg-[#0c233a] hover:bg-[#11304f] border border-[#1b466e] text-slate-200 transition-colors hidden sm:flex"
                aria-label="Hướng dẫn vận hành & phân quyền"
              >
                <HelpCircle className="w-4 h-4" />
              </button>

              {/* User Profile & Role Switcher */}
              <div className="relative">
                <button
                  onClick={() => {
                    setUserMenuOpen(!userMenuOpen);
                    setAlertsOpen(false);
                  }}
                  className="flex items-center gap-2.5 pl-2.5 pr-3 py-1.5 rounded-lg bg-[#0c233a] hover:bg-[#11304f] border border-[#1b466e] transition-colors whitespace-nowrap shrink-0"
                >
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-cyan-500 to-blue-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
                    {currentUser.name.charAt(0)}
                  </div>
                  <div className="text-left hidden sm:block">
                    <div className="text-[13px] font-semibold text-white leading-tight">
                      {currentUser.name}
                    </div>
                    <div className={`text-[11px] leading-tight ${roleBadgeColor(currentUser.role)}`}>
                      {currentUser.role}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-[300px] bg-[#0b1f33] border border-[#1e4b75] rounded-xl shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#163a5c]">
                      <div className="text-xs font-semibold text-slate-300">
                        Chuyển tài khoản kiểm thử phân quyền (RBAC)
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Đang đăng nhập: {currentUser.email}
                      </div>
                    </div>
                    <div className="p-1.5 space-y-1 max-h-[320px] overflow-y-auto">
                      {db.users.map((u) => {
                        const selected = u.id === currentUser.id;
                        return (
                          <button
                            key={u.id}
                            onClick={() => {
                              onSwitchUser(u.id);
                              setUserMenuOpen(false);
                            }}
                            className={`w-full px-3 py-2 rounded-lg text-left transition-colors flex items-center justify-between gap-2 ${
                              selected
                                ? 'bg-[#13426e] border border-cyan-400/40'
                                : 'hover:bg-[#102b46] border border-transparent'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium text-white truncate">
                                {u.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {u.role} {u.scopedVendorId ? `· ${db.vendors.find((v) => v.id === u.scopedVendorId)?.code || 'Vendor'}` : ''}
                              </div>
                            </div>
                            {selected && <UserCheck className="w-4 h-4 text-cyan-300 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-5 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-start justify-center pt-20 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-[#0b1e32] border border-[#1d4b75] rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#163a5c]">
              <Search className="w-4 h-4 text-cyan-300 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh Vendor (KHV, KTECH...), Tiêu chuẩn ISO, Mã NC, Mã CAPA, Tài liệu..."
                className="w-full bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-[#0f2944]"
              >
                Đóng
              </button>
            </div>
            <div className="max-h-[380px] overflow-y-auto divide-y divide-[#12304d]">
              {!searchQuery.trim() ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Nhập từ khóa để tìm kiếm xuyên suốt toàn bộ hệ thống OOS ISO.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Không tìm thấy kết quả phù hợp cho "{searchQuery}".
                </div>
              ) : (
                searchResults.map((r, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                      if (r.vendorId) onSelectVendor(r.vendorId);
                      else onChangeTab(r.tab);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-[#102c48] flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">
                        {r.label}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {r.sub}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-cyan-300 shrink-0">
                      {r.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Help & Workflow Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#0b1e32] border border-[#1d4b75] rounded-xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-white">
                Hướng dẫn vận hành OOS ISO – ISO VENDOR MANAGEMENT PRO
              </h2>
              <button
                onClick={() => setHelpOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                <strong className="text-cyan-300">1. Lưu ý Dữ liệu mẫu (Demo):</strong> Các bản ghi khởi tạo ban đầu cho 7 nhà máy Vendor (KHV, DAALL, DREAM TECH, KTECH, HSTEC, HOJEONG, HOJEONG VINA) được gắn nhãn <em>Dữ liệu mẫu (Demo)</em> để kiểm thử hệ thống. Mọi thao tác tạo Audit, NC, CAPA hoặc Tài liệu mới sẽ lưu trực tiếp vào cơ sở dữ liệu thực tế.
              </p>
              <p>
                <strong className="text-cyan-300">2. Quy trình khép kín Audit → NC → CAPA:</strong> Khi Auditor phát hành báo cáo Audit có hạng mục <em>Minor NC</em> hoặc <em>Major NC</em>, hệ thống tự động sinh mã NC và hồ sơ CAPA tương ứng. CAPA bắt buộc phải qua bước <em>Xác nhận hiệu lực</em> bởi Auditor trước khi được đóng.
              </p>
              <p>
                <strong className="text-cyan-300">3. Phân quyền 5 vai trò (RBAC):</strong> Sử dụng menu tài khoản ở góc trên bên phải để chuyển đổi nhanh giữa Master Admin, Outsourcing Management, ISO Auditor, Vendor Admin và Vendor Staff.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
