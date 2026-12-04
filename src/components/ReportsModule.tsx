import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { BarChart3, FileSpreadsheet, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { IsoDatabase } from '../types/iso';
import { formatDateVi } from '../utils/api';

interface ReportsModuleProps {
  db: IsoDatabase;
}

type ReportType =
  | 'vendor-compliance'
  | 'standard-compliance'
  | 'audit-history'
  | 'nc-report'
  | 'capa-effectiveness'
  | 'vendor-ranking'
  | 'cert-expiry';

const REPORT_TABS: { id: ReportType; label: string }[] = [
  { id: 'vendor-compliance', label: 'Tuân thủ theo Vendor' },
  { id: 'standard-compliance', label: 'Tuân thủ theo Standard' },
  { id: 'audit-history', label: 'Lịch sử Audit' },
  { id: 'nc-report', label: 'Báo cáo NC' },
  { id: 'capa-effectiveness', label: 'Hiệu lực CAPA' },
  { id: 'vendor-ranking', label: 'Xếp hạng Vendor' },
  { id: 'cert-expiry', label: 'Hết hạn Chứng chỉ ISO' },
];

export const ReportsModule: React.FC<ReportsModuleProps> = ({ db }) => {
  const [reportType, setReportType] = useState<ReportType>('vendor-compliance');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [stdFilter, setStdFilter] = useState('ALL');

  const exportRows = useMemo(() => {
    if (reportType === 'vendor-compliance' || reportType === 'vendor-ranking') {
      return db.vendors
        .filter((v) => vendorFilter === 'ALL' || v.id === vendorFilter)
        .filter((v) => stdFilter === 'ALL' || v.applicableStandardIds.includes(stdFilter))
        .slice()
        .sort((a, b) => b.complianceScore - a.complianceScore)
        .map((v, idx) => ({
          'Hạng': idx + 1,
          'Mã Vendor': v.code,
          'Nhà máy': v.name,
          'Tỷ lệ tuân thủ (%)': v.complianceScore,
          'Số ISO áp dụng': v.applicableStandardIds.length,
          'NC đang mở': db.ncs.filter((n) => n.vendorId === v.id && n.status !== 'Closed').length,
          'CAPA đã đóng': db.capas.filter((c) => c.vendorId === v.id && c.status === 'Closed').length,
          'Xu hướng': v.trend.toUpperCase(),
        }));
    }

    if (reportType === 'standard-compliance') {
      return db.standards
        .filter((s) => stdFilter === 'ALL' || s.id === stdFilter)
        .map((s) => {
          const audits = db.audits.filter(
            (a) =>
              a.standardId === s.id &&
              (vendorFilter === 'ALL' || a.vendorId === vendorFilter) &&
              (periodFilter === 'ALL' || a.period === periodFilter)
          );
          const avg =
            audits.length > 0
              ? Number((audits.reduce((sum, a) => sum + a.score, 0) / audits.length).toFixed(1))
              : 0;
          return {
            'Mã ISO': s.code,
            'Tên tiêu chuẩn': s.name,
            'Số Vendor áp dụng': db.vendors.filter((v) => v.applicableStandardIds.includes(s.id)).length,
            'Số cuộc Audit': audits.length,
            'Điểm tuân thủ TB (%)': avg,
            'NC liên quan': db.ncs.filter((n) => n.standardId === s.id).length,
          };
        });
    }

    if (reportType === 'audit-history') {
      return db.audits
        .filter((a) => vendorFilter === 'ALL' || a.vendorId === vendorFilter)
        .filter((a) => stdFilter === 'ALL' || a.standardId === stdFilter)
        .filter((a) => periodFilter === 'ALL' || a.period === periodFilter)
        .map((a) => ({
          'Mã Audit': a.code,
          'Kỳ': a.period,
          'Ngày': formatDateVi(a.auditDate),
          'Vendor': db.vendors.find((v) => v.id === a.vendorId)?.name || a.vendorId,
          'Tiêu chuẩn': db.standards.find((s) => s.id === a.standardId)?.code || a.standardId,
          'Auditor': a.auditorName,
          'Điểm (%)': a.score,
          'Trạng thái': a.status,
        }));
    }

    if (reportType === 'nc-report') {
      return db.ncs
        .filter((n) => vendorFilter === 'ALL' || n.vendorId === vendorFilter)
        .filter((n) => stdFilter === 'ALL' || n.standardId === stdFilter)
        .map((n) => ({
          'Mã NC': n.ncCode,
          'Vendor': db.vendors.find((v) => v.id === n.vendorId)?.name || n.vendorId,
          'Tiêu chuẩn': db.standards.find((s) => s.id === n.standardId)?.code || n.standardId,
          'Điều khoản': n.clauseNumber,
          'Mức độ': n.severity,
          'Ngày phát hiện': formatDateVi(n.detectedDate),
          'Deadline': formatDateVi(n.deadline),
          'Trạng thái': n.status,
          'Nội dung': n.description,
        }));
    }

    if (reportType === 'capa-effectiveness') {
      return db.capas
        .filter((c) => vendorFilter === 'ALL' || c.vendorId === vendorFilter)
        .filter((c) => stdFilter === 'ALL' || c.standardId === stdFilter)
        .map((c) => ({
          'Mã CAPA': c.capaCode,
          'Mã NC': c.ncCode,
          'Vendor': db.vendors.find((v) => v.id === c.vendorId)?.name || c.vendorId,
          'Phương pháp RCA': c.method,
          'Phụ trách': c.assigneeName,
          'Deadline': formatDateVi(c.dueDate),
          'Trạng thái': c.status,
          'Xác minh hiệu lực': c.verificationStatus,
          'Auditor duyệt': c.verifiedBy || '—',
        }));
    }

    // cert-expiry
    return db.vendors
      .filter((v) => vendorFilter === 'ALL' || v.id === vendorFilter)
      .flatMap((v) =>
        v.certificates
          .filter((c) => stdFilter === 'ALL' || c.standardId === stdFilter)
          .map((c) => ({
            'Vendor': v.name,
            'Tiêu chuẩn': c.standardCode,
            'Phiên bản': c.version,
            'Số chứng chỉ': c.certificateNumber,
            'Tổ chức cấp': c.issuingBody,
            'Ngày cấp': formatDateVi(c.issuedDate),
            'Ngày hết hạn': formatDateVi(c.expiryDate),
            'Tình trạng': c.status,
          }))
      );
  }, [db, reportType, periodFilter, vendorFilter, stdFilter]);

  const chartData = useMemo(() => {
    return db.vendors
      .slice()
      .sort((a, b) => b.complianceScore - a.complianceScore)
      .map((v) => ({
        name: v.code,
        score: v.complianceScore,
      }));
  }, [db.vendors]);

  const handleExportExcel = () => {
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'OOS_ISO_Report');
    XLSX.writeFile(wb, `OOS_ISO_${reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportPdf = () => {
    window.print();
  };

  const columns = exportRows.length > 0 ? Object.keys(exportRows[0]) : [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-cyan-300" />
            <span>Báo cáo & KPI Tuân thủ ISO</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tổng hợp số liệu theo Vendor, Tiêu chuẩn ISO, Lịch sử Audit, NC, Hiệu lực CAPA và Xuất Excel / PDF
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Xuất Excel (.xlsx)</span>
          </button>
          <button
            onClick={handleExportPdf}
            className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Xuất PDF / In báo cáo</span>
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 bg-[#0b1e32] border border-[#174168] rounded-xl p-2">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setReportType(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              reportType === t.id
                ? 'bg-[#12426e] text-white border border-cyan-400/40'
                : 'text-slate-400 hover:text-white hover:bg-[#081523]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="no-print flex flex-wrap items-center gap-3 bg-[#0b1e32] border border-[#174168] rounded-xl px-4 py-2.5 text-xs">
        <select
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="ALL">Tất cả kỳ 2026</option>
          <option value="2026 - Q4">2026 - Q4</option>
          <option value="2026 - Q3">2026 - Q3</option>
          <option value="2026 - Q2">2026 - Q2</option>
          <option value="2026 - Q1">2026 - Q1</option>
        </select>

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
          <option value="ALL">Tất cả tiêu chuẩn ISO</option>
          {db.standards.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code}
            </option>
          ))}
        </select>
      </div>

      {/* Chart Comparison */}
      <section className="bg-[#0b1e32] border border-[#174168] rounded-xl p-4">
        <h3 className="text-sm font-semibold text-white mb-3">
          Biểu đồ so sánh năng lực tuân thủ ISO các nhà máy Vendor
        </h3>
        <div className="h-[210px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#143554" />
              <XAxis dataKey="name" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
              <YAxis domain={[80, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#071421',
                  border: '1px solid #1e4b75',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#fff',
                }}
              />
              <Bar dataKey="score" name="Tỷ lệ tuân thủ (%)" fill="#22c55e" radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Printable Report Header */}
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">OOS ISO – ISO VENDOR MANAGEMENT PRO</h1>
        <p className="text-sm">
          Báo cáo: {REPORT_TABS.find((t) => t.id === reportType)?.label} · Ngày xuất: {formatDateVi(db.config.referenceToday)}
        </p>
      </div>

      {/* Data Table */}
      <section className="bg-[#0b1e32] border border-[#174168] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#163a5c] bg-[#081726] text-slate-400">
                {columns.map((col) => (
                  <th key={col} className="py-3 px-3.5 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12304d]">
              {exportRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Không có dữ liệu phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                exportRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#0f2942]">
                    {columns.map((col) => (
                      <td key={col} className="py-2.5 px-3.5 text-slate-200 font-mono-tabular">
                        {String((row as Record<string, unknown>)[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
