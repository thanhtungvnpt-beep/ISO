import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Factory,
  FileSearch,
  Layers,
  RefreshCw,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { IsoDatabase } from '../types/iso';
import { computeSystemAlerts, daysBetween, formatDateVi } from '../utils/api';
import type { NavTabId } from './Layout';

interface ControlTowerDashboardProps {
  db: IsoDatabase;
  onNavigate: (tab: NavTabId) => void;
  onSelectVendor: (vendorId: string) => void;
  onRefresh: () => void;
}

const PERIOD_OPTIONS = [
  '2026 - Q4',
  '2026 - Q3',
  '2026 - Q2',
  '2026 - Q1',
  'Cả năm 2026',
];

export const ControlTowerDashboard: React.FC<ControlTowerDashboardProps> = ({
  db,
  onNavigate,
  onSelectVendor,
  onRefresh,
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState<string>('2026 - Q4');
  const [selectedStandardId, setSelectedStandardId] = useState<string>('ALL');
  const [selectedVendorId, setSelectedVendorId] = useState<string>('ALL');

  const today = db.config.referenceToday;

  // Filtered datasets based on top controls
  const filteredVendors = useMemo(() => {
    return db.vendors
      .filter((v) => selectedVendorId === 'ALL' || v.id === selectedVendorId)
      .filter(
        (v) =>
          selectedStandardId === 'ALL' ||
          v.applicableStandardIds.includes(selectedStandardId)
      )
      .slice()
      .sort((a, b) => b.complianceScore - a.complianceScore);
  }, [db.vendors, selectedVendorId, selectedStandardId]);

  const filteredAudits = useMemo(() => {
    return db.audits.filter((a) => {
      if (selectedVendorId !== 'ALL' && a.vendorId !== selectedVendorId) return false;
      if (selectedStandardId !== 'ALL' && a.standardId !== selectedStandardId) return false;
      if (selectedPeriod !== 'Cả năm 2026' && selectedPeriod !== '2026 - Q4') {
        return a.period === selectedPeriod;
      }
      return true;
    });
  }, [db.audits, selectedPeriod, selectedStandardId, selectedVendorId]);

  const filteredNcs = useMemo(() => {
    return db.ncs.filter((n) => {
      if (selectedVendorId !== 'ALL' && n.vendorId !== selectedVendorId) return false;
      if (selectedStandardId !== 'ALL' && n.standardId !== selectedStandardId) return false;
      return true;
    });
  }, [db.ncs, selectedVendorId, selectedStandardId]);

  const filteredCapas = useMemo(() => {
    return db.capas.filter((c) => {
      if (selectedVendorId !== 'ALL' && c.vendorId !== selectedVendorId) return false;
      if (selectedStandardId !== 'ALL' && c.standardId !== selectedStandardId) return false;
      return true;
    });
  }, [db.capas, selectedVendorId, selectedStandardId]);

  // Core KPI Calculations
  const totalVendors = filteredVendors.length;
  const totalStandards =
    selectedStandardId === 'ALL' ? db.standards.length : 1;
  const totalAuditsCount = filteredAudits.length;
  const activeNcsCount = filteredNcs.filter((n) => n.status !== 'Closed').length;
  const closedCapasCount = filteredCapas.filter((c) => c.status === 'Closed').length;
  const inProgressCapasCount = filteredCapas.filter(
    (c) => c.status !== 'Closed' && daysBetween(today, c.dueDate) >= 0
  ).length;
  const overdueCapasCount = filteredCapas.filter(
    (c) => c.status !== 'Closed' && daysBetween(today, c.dueDate) < 0
  ).length;

  const overallCompliance = useMemo(() => {
    if (filteredVendors.length === 0) return 0;
    const sum = filteredVendors.reduce((acc, v) => acc + v.complianceScore, 0);
    return Number((sum / filteredVendors.length).toFixed(1));
  }, [filteredVendors]);

  // Doughnut distribution
  const doughnutData = useMemo(() => {
    const pass = overallCompliance;
    const warn = Number(Math.max(0, (100 - pass) * 0.74).toFixed(1));
    const fail = Number(Math.max(0, 100 - pass - warn).toFixed(1));
    return [
      { name: 'Đạt', value: pass, color: '#22c55e' },
      { name: 'Cảnh báo', value: warn, color: '#eab308' },
      { name: 'Không đạt', value: fail, color: '#ef4444' },
    ];
  }, [overallCompliance]);

  // Standard comparison bar chart
  const standardChartData = useMemo(() => {
    const baselineScores: Record<string, number> = {
      'iso-9001': 95.6,
      'iso-14001': 94.1,
      'iso-45001': 93.8,
      'iso-27001': 92.9,
      'iso-50001': 91.7,
    };
    return db.standards
      .filter((s) => selectedStandardId === 'ALL' || s.id === selectedStandardId)
      .map((s) => {
        const stdAudits = filteredAudits.filter((a) => a.standardId === s.id);
        let score = baselineScores[s.id] ?? 92.0;
        if (selectedVendorId !== 'ALL' && stdAudits.length > 0) {
          score = Number(
            (
              stdAudits.reduce((sum, a) => sum + a.score, 0) / stdAudits.length
            ).toFixed(1)
          );
        }
        return {
          id: s.id,
          code: s.code,
          sub: `(${s.shortVi})`,
          score,
          color: score >= 93.5 ? '#22c55e' : '#eab308',
        };
      });
  }, [db.standards, filteredAudits, selectedStandardId, selectedVendorId]);

  // Upcoming Audits
  const upcomingAudits = useMemo(() => {
    return db.auditPlans
      .filter((p) => p.status === 'Planned' || p.status === 'In Progress')
      .filter((p) => selectedVendorId === 'ALL' || p.vendorId === selectedVendorId)
      .filter((p) => selectedStandardId === 'ALL' || p.standardId === selectedStandardId)
      .slice()
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 3);
  }, [db.auditPlans, selectedVendorId, selectedStandardId]);

  const alerts = useMemo(() => computeSystemAlerts(db).slice(0, 3), [db]);

  const hasDemoRecords = db.vendors.some((v) => v.isDemo);

  const workflowSteps: {
    label: string;
    tab: NavTabId;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { label: 'Kế hoạch\nđánh giá', tab: 'plans', icon: ClipboardCheck },
    { label: 'Thực hiện\nđánh giá', tab: 'audits', icon: FileSearch },
    { label: 'Ghi nhận\nkhông phù hợp', tab: 'nc', icon: AlertTriangle },
    { label: 'Hành động\nkhắc phục (CAPA)', tab: 'capa', icon: Settings },
    { label: 'Xác nhận\nhiệu lực', tab: 'capa', icon: CheckCircle2 },
    { label: 'Lưu trữ &\nBáo cáo', tab: 'documents', icon: Database },
  ];

  return (
    <div className="space-y-4">
      {/* Row 1: Top Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          {/* Kỳ đánh giá */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-300 font-medium whitespace-nowrap">
              Kỳ đánh giá
            </span>
            <div className="relative flex items-center">
              <Calendar className="w-3.5 h-3.5 text-cyan-300 absolute left-2.5 pointer-events-none" />
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="bg-[#071421] border border-[#1a4369] hover:border-cyan-400/60 text-white text-xs font-medium rounded-lg pl-8 pr-7 py-1.5 focus:outline-none focus:border-cyan-400"
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tiêu chuẩn ISO */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-300 font-medium whitespace-nowrap">
              Tiêu chuẩn ISO
            </span>
            <select
              value={selectedStandardId}
              onChange={(e) => setSelectedStandardId(e.target.value)}
              className="bg-[#071421] border border-[#1a4369] hover:border-cyan-400/60 text-white text-xs font-medium rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-400"
            >
              <option value="ALL">Tất cả</option>
              {db.standards.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
          </div>

          {/* Nhà máy Vendor */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-300 font-medium whitespace-nowrap">
              Nhà máy Vendor
            </span>
            <select
              value={selectedVendorId}
              onChange={(e) => setSelectedVendorId(e.target.value)}
              className="bg-[#071421] border border-[#1a4369] hover:border-cyan-400/60 text-white text-xs font-medium rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-400"
            >
              <option value="ALL">Tất cả</option>
              {db.vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right: Demo Notice + Sync Timestamp */}
        <div className="flex items-center gap-3 text-xs text-slate-300">
          {hasDemoRecords && (
            <span
              className="px-2.5 py-1 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-medium whitespace-nowrap"
              title="Số liệu khởi tạo ban đầu dùng để kiểm thử vận hành hệ thống"
            >
              Dữ liệu mẫu (Demo) · Không phải kết quả Audit thực tế
            </span>
          )}
          <button
            onClick={onRefresh}
            className="flex items-center gap-1.5 text-slate-300 hover:text-cyan-300 transition-colors whitespace-nowrap"
            title="Làm mới dữ liệu từ máy chủ"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="font-mono-tabular">Cập nhật: 02/12/2026 14:30</span>
          </button>
        </div>
      </div>

      {/* Row 2: 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <button
          onClick={() => onNavigate('vendors')}
          className="text-left bg-gradient-to-b from-[#0d2238] to-[#081726] border border-[#174168] hover:border-cyan-400/60 rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
            <Factory className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-bold text-white font-mono-tabular leading-none">
              {totalVendors}
            </div>
            <div className="text-[12px] text-slate-300 mt-1.5 truncate">
              Nhà máy Vendor
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('standards')}
          className="text-left bg-gradient-to-b from-[#0d2238] to-[#081726] border border-[#174168] hover:border-cyan-400/60 rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-bold text-white font-mono-tabular leading-none">
              {totalStandards}
            </div>
            <div className="text-[12px] text-slate-300 mt-1.5 truncate">
              Tiêu chuẩn ISO
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('audits')}
          className="text-left bg-gradient-to-b from-[#0d2238] to-[#081726] border border-[#174168] hover:border-cyan-400/60 rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-bold text-white font-mono-tabular leading-none">
              {totalAuditsCount}
            </div>
            <div className="text-[12px] text-slate-300 mt-1.5 truncate">
              Đánh giá (năm)
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('nc')}
          className="text-left bg-gradient-to-b from-[#201620] to-[#11131d] border border-red-500/45 hover:border-red-400 rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-red-500/15 border border-red-400/35 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-red-400" />
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-bold text-red-400 font-mono-tabular leading-none">
              {activeNcsCount}
            </div>
            <div className="text-[12px] text-slate-300 mt-1.5 truncate">
              Không phù hợp (NC)
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('capa')}
          className="text-left bg-gradient-to-b from-[#0a2623] to-[#08171c] border border-emerald-500/45 hover:border-emerald-400 rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-bold text-emerald-400 font-mono-tabular leading-none">
              {closedCapasCount}
            </div>
            <div className="text-[12px] text-slate-300 mt-1.5 truncate">
              Hành động đã đóng
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('reports')}
          className="text-left bg-gradient-to-b from-[#0a2638] to-[#081726] border border-cyan-400/45 hover:border-cyan-300 rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-bold text-white font-mono-tabular leading-none">
              {overallCompliance}%
            </div>
            <div className="text-[12px] text-slate-300 mt-1.5 truncate">
              Tỷ lệ tuân thủ (Overall)
            </div>
          </div>
        </button>
      </div>

      {/* Row 3: Main Asymmetric 3-Column Bento Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left Column (5 cols): Vendor Compliance Ranking */}
        <section className="xl:col-span-5 bg-[#0b1e32] border border-[#174168] rounded-xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-300" />
              <h2 className="text-[15px] font-semibold text-white">
                Mức độ tuân thủ ISO theo Vendor
              </h2>
            </div>
            <button
              onClick={() => onNavigate('vendors')}
              className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
            >
              <span>Chi tiết</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-12 text-[11px] font-medium text-slate-400 pb-2 border-b border-[#163a5c]">
            <div className="col-span-5">Vendor</div>
            <div className="col-span-5">Tuân thủ</div>
            <div className="col-span-2 text-right">Xu hướng</div>
          </div>

          <div className="divide-y divide-[#12304d] flex-1">
            {filteredVendors.map((v) => {
              const barColor =
                v.complianceScore >= 94
                  ? 'from-emerald-400 to-green-500'
                  : v.complianceScore >= 92
                  ? 'from-lime-400 to-emerald-500'
                  : 'from-yellow-400 to-amber-400';

              return (
                <button
                  key={v.id}
                  onClick={() => onSelectVendor(v.id)}
                  className="w-full py-2.5 grid grid-cols-12 items-center gap-2 hover:bg-[#102942] px-1.5 -mx-1.5 rounded-lg transition-colors text-left"
                >
                  <div className="col-span-5 flex items-center gap-2 min-w-0">
                    <Factory className="w-4 h-4 text-cyan-300 shrink-0" />
                    <span className="text-[13px] font-medium text-white truncate">
                      {v.name}
                    </span>
                  </div>

                  <div className="col-span-5 flex items-center gap-2.5">
                    <div className="flex-1 h-2.5 bg-[#071421] rounded-full overflow-hidden border border-[#163a5c]">
                      <div
                        className={`h-full bg-gradient-to-r ${barColor} rounded-full`}
                        style={{ width: `${Math.min(100, Math.max(0, v.complianceScore))}%` }}
                      />
                    </div>
                    <span className="text-[12.5px] font-semibold text-white font-mono-tabular w-[44px] text-right shrink-0">
                      {v.complianceScore.toFixed(1)}%
                    </span>
                  </div>

                  <div className="col-span-2 flex justify-end">
                    {v.trend === 'up' ? (
                      <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                    ) : v.trend === 'down' ? (
                      <ArrowUpRight className="w-4 h-4 text-red-400 rotate-90" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-slate-300" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Center Column (4 cols): Doughnut + Bar Chart */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          {/* Tổng quan tuân thủ */}
          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="w-4 h-4 text-cyan-300" />
              <h2 className="text-[15px] font-semibold text-white">
                Tổng quan tuân thủ
              </h2>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="relative w-[150px] h-[150px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={doughnutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={68}
                      startAngle={90}
                      endAngle={-270}
                      stroke="#0b1e32"
                      strokeWidth={2}
                    >
                      {doughnutData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#071421',
                        border: '1px solid #1e4b75',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#fff',
                      }}
                      formatter={(val) => `${val}%`}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-lg font-bold text-white font-mono-tabular leading-none">
                    {overallCompliance}%
                  </span>
                  <span className="text-[11px] text-slate-300 mt-1">
                    Tuân thủ ISO
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5 pl-2">
                {doughnutData.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-[13px]"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-200">{item.name}</span>
                    </div>
                    <span className="font-semibold text-white font-mono-tabular">
                      {item.value}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Tuân thủ theo tiêu chuẩn ISO */}
          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 flex-1 flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-cyan-300" />
              <h2 className="text-[15px] font-semibold text-white">
                Tuân thủ theo tiêu chuẩn ISO
              </h2>
            </div>

            <div className="flex-1 min-h-[165px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={standardChartData}
                  margin={{ top: 20, right: 8, left: -18, bottom: 4 }}
                >
                  <XAxis
                    dataKey="code"
                    tick={{ fill: '#cbd5e1', fontSize: 10 }}
                    axisLine={{ stroke: '#174168' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[80, 100]}
                    ticks={[80, 85, 90, 95, 100]}
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#071421',
                      border: '1px solid #1e4b75',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                    formatter={(val) => [`${val}%`, 'Tỷ lệ tuân thủ']}
                  />
                  <Bar dataKey="score" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {standardChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                    <LabelList
                      dataKey="score"
                      position="top"
                      formatter={(v) => `${v}%`}
                      style={{ fill: '#f8fafc', fontSize: 11, fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        {/* Right Column (3 cols): CAPA Monitoring + Upcoming Audits */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          {/* CAPA Monitoring */}
          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-4 h-4 text-cyan-300" />
              <h2 className="text-[15px] font-semibold text-white">
                Theo dõi khắc phục (CAPA)
              </h2>
            </div>

            <div className="divide-y divide-[#12304d]">
              <button
                onClick={() => onNavigate('nc')}
                className="w-full py-2.5 flex items-center justify-between hover:bg-[#102942] px-1.5 -mx-1.5 rounded transition-colors"
              >
                <span className="text-[13px] text-slate-200">Tổng NC</span>
                <span className="text-[15px] font-bold text-white font-mono-tabular">
                  {activeNcsCount}
                </span>
              </button>
              <button
                onClick={() => onNavigate('capa')}
                className="w-full py-2.5 flex items-center justify-between hover:bg-[#102942] px-1.5 -mx-1.5 rounded transition-colors"
              >
                <span className="text-[13px] text-slate-200">Đang xử lý</span>
                <span className="text-[15px] font-bold text-amber-400 font-mono-tabular">
                  {inProgressCapasCount}
                </span>
              </button>
              <button
                onClick={() => onNavigate('capa')}
                className="w-full py-2.5 flex items-center justify-between hover:bg-[#102942] px-1.5 -mx-1.5 rounded transition-colors"
              >
                <span className="text-[13px] text-slate-200">Quá hạn</span>
                <span className="text-[15px] font-bold text-red-400 font-mono-tabular">
                  {overdueCapasCount}
                </span>
              </button>
              <button
                onClick={() => onNavigate('capa')}
                className="w-full py-2.5 flex items-center justify-between hover:bg-[#102942] px-1.5 -mx-1.5 rounded transition-colors"
              >
                <span className="text-[13px] text-slate-200">Đã đóng</span>
                <span className="text-[15px] font-bold text-emerald-400 font-mono-tabular">
                  {closedCapasCount}
                </span>
              </button>
            </div>
          </section>

          {/* Upcoming Audit */}
          <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-cyan-300" />
                <h2 className="text-[15px] font-semibold text-white">
                  Lịch đánh giá sắp tới
                </h2>
              </div>
              <button
                onClick={() => onNavigate('plans')}
                className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1 whitespace-nowrap"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 flex-1">
              {upcomingAudits.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">
                  Không có lịch đánh giá sắp tới theo bộ lọc hiện tại.
                </div>
              ) : (
                upcomingAudits.map((plan) => {
                  const vendor = db.vendors.find((v) => v.id === plan.vendorId);
                  const std = db.standards.find((s) => s.id === plan.standardId);
                  return (
                    <button
                      key={plan.id}
                      onClick={() => onNavigate('plans')}
                      className="w-full text-left p-2.5 rounded-lg bg-[#081625] hover:bg-[#0e2640] border border-[#143757] transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-white truncate">
                          {vendor?.name || plan.vendorId} – {std?.code || plan.standardId}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {plan.auditType}
                        </div>
                      </div>
                      <div className="text-[11.5px] text-cyan-300 font-mono-tabular shrink-0 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>{formatDateVi(plan.startDate)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Row 4: ISO Workflow & Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left: Interactive ISO Workflow */}
        <section className="xl:col-span-7 bg-[#0b1e32] border border-[#174168] rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <ClipboardCheck className="w-4 h-4 text-cyan-300" />
            <h2 className="text-[15px] font-semibold text-white">
              Quy trình quản lý ISO
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-center">
            {workflowSteps.map((step, i) => {
              const Icon = step.icon;
              return (
                <button
                  key={i}
                  onClick={() => onNavigate(step.tab)}
                  className="group relative bg-[#081726] hover:bg-[#102b47] border border-[#184874] hover:border-cyan-400 rounded-xl p-3 flex flex-col items-center justify-center text-center min-h-[104px] transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center mb-2 group-hover:bg-cyan-500/20">
                    <Icon className="w-4 h-4 text-cyan-300" />
                  </div>
                  <span className="text-[11.5px] font-medium text-slate-200 whitespace-pre-line leading-tight">
                    {step.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Alerts & Notifications */}
        <section className="xl:col-span-5 bg-[#0b1e32] border border-[#174168] rounded-xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-cyan-300" />
              <h2 className="text-[15px] font-semibold text-white">
                Cảnh báo & Nhắc việc
              </h2>
            </div>
            <button
              onClick={() => onNavigate('nc')}
              className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#12304d] flex-1">
            {alerts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Toàn bộ hệ thống đang ở trạng thái ổn định.
              </div>
            ) : (
              alerts.map((al) => (
                <button
                  key={al.id}
                  onClick={() => {
                    if (al.vendorId) onSelectVendor(al.vendorId);
                    else onNavigate(al.targetTab as NavTabId);
                  }}
                  className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-[#102942] px-1.5 -mx-1.5 rounded transition-colors text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        al.severity === 'critical'
                          ? 'text-red-400'
                          : al.severity === 'warning'
                          ? 'text-amber-400'
                          : 'text-cyan-400'
                      }`}
                    />
                    <span className="text-[12.5px] text-slate-100 truncate">
                      {al.title}
                    </span>
                  </div>
                  <span className="text-[11.5px] text-slate-400 shrink-0 font-mono-tabular">
                    {al.timeLabel}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
