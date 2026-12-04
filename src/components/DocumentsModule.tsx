import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  FileUp,
  History,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type {
  AppUser,
  DocumentCategory,
  IsoDatabase,
  IsoDocument,
  UploadedFileRef,
} from '../types/iso';
import {
  apiRequest,
  daysBetween,
  formatDateVi,
  getRolePermissions,
  uploadFileToServer,
} from '../utils/api';

interface DocumentsModuleProps {
  db: IsoDatabase;
  currentUser: AppUser;
  onRefresh: () => Promise<void>;
}

const CATEGORIES: DocumentCategory[] = [
  'ISO Certificate',
  'Procedure',
  'Work Instruction',
  'Form',
  'Quality Record',
  'Audit Report',
  'CAPA Evidence',
];

export const DocumentsModule: React.FC<DocumentsModuleProps> = ({
  db,
  currentUser,
  onRefresh,
}) => {
  const perms = getRolePermissions(currentUser, db.config);
  const today = db.config.referenceToday;

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [revisionDoc, setRevisionDoc] = useState<IsoDocument | null>(null);
  const [newVersionNum, setNewVersionNum] = useState('');
  const [newVersionNote, setNewVersionNote] = useState('');
  const [uploadedFile, setUploadedFile] = useState<UploadedFileRef | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const [form, setForm] = useState({
    docCode: '',
    title: '',
    category: 'Procedure' as DocumentCategory,
    vendorId: currentUser.scopedVendorId || db.vendors[0]?.id || '',
    standardId: db.standards[0]?.id || '',
    version: 'v1.0',
    issueDate: today,
    expiryDate: '2027-12-31',
    approverName: currentUser.name,
  });

  const docsWithComputedStatus = useMemo(() => {
    return db.documents.map((d) => {
      let computedStatus = d.status;
      if (d.expiryDate && d.status !== 'Obsolete' && d.status !== 'Draft') {
        const diff = daysBetween(today, d.expiryDate);
        if (diff < 0) computedStatus = 'Expired';
        else if (diff <= db.config.documentWarningDays) computedStatus = 'Expiring Soon';
        else computedStatus = 'Active';
      }
      return { ...d, computedStatus };
    });
  }, [db.documents, today, db.config.documentWarningDays]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docsWithComputedStatus.filter((d) => {
      if (catFilter !== 'ALL' && d.category !== catFilter) return false;
      if (vendorFilter !== 'ALL' && d.vendorId !== vendorFilter) return false;
      if (
        q &&
        !d.docCode.toLowerCase().includes(q) &&
        !d.title.toLowerCase().includes(q) &&
        !d.approverName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [docsWithComputedStatus, search, catFilter, vendorFilter]);

  const expiringCount = docsWithComputedStatus.filter(
    (d) => d.computedStatus === 'Expiring Soon'
  ).length;
  const expiredCount = docsWithComputedStatus.filter(
    (d) => d.computedStatus === 'Expired'
  ).length;

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    try {
      await apiRequest('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          file: uploadedFile,
          status: 'Active',
        }),
      });
      setShowCreate(false);
      setUploadedFile(undefined);
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi tải lên tài liệu');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionDoc || !newVersionNum.trim()) return;
    setSaving(true);
    try {
      await apiRequest(`/api/documents/${revisionDoc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          version: newVersionNum.trim(),
          changeNote: newVersionNote.trim() || 'Cập nhật phiên bản mới',
          file: uploadedFile || revisionDoc.file,
        }),
      });
      setRevisionDoc(null);
      setNewVersionNum('');
      setNewVersionNote('');
      setUploadedFile(undefined);
      await onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Lỗi cập nhật phiên bản');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a1c2e] border border-[#153657] rounded-xl px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-cyan-300" />
            <span>Hồ sơ & Tài liệu ISO ({filteredDocs.length})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Quản lý Chứng chỉ ISO, Quy trình, Hướng dẫn công việc, Biểu mẫu, Báo cáo Audit & Bằng chứng khắc phục
          </p>
        </div>

        {perms.canUploadDocuments && (
          <button
            onClick={() => setShowCreate(true)}
            className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tải lên tài liệu mới</span>
          </button>
        )}
      </div>

      {/* Expiry Warnings */}
      {(expiringCount > 0 || expiredCount > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#1b1b13] border border-amber-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <span className="text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Tài liệu sắp hết hạn hiệu lực ({db.config.documentWarningDays} ngày)</span>
            </span>
            <span className="font-bold text-amber-400 font-mono-tabular text-base">
              {expiringCount}
            </span>
          </div>
          <div className="bg-[#1b141a] border border-red-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <span className="text-red-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span>Tài liệu đã hết hiệu lực cần gia hạn</span>
            </span>
            <span className="font-bold text-red-400 font-mono-tabular text-base">
              {expiredCount}
            </span>
          </div>
        </div>
      )}

      {errMsg && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
          {errMsg}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5 bg-[#0b1e32] border border-[#174168] rounded-xl p-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã tài liệu, tiêu đề, người phê duyệt..."
            className="w-full bg-[#071421] border border-[#1a4369] rounded-lg pl-8 pr-3 py-1.5 text-white placeholder-slate-400"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="bg-[#071421] border border-[#1a4369] rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="ALL">Tất cả loại hồ sơ</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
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
      </div>

      {/* Documents Table */}
      <section className="bg-[#0b1e32] border border-[#174168] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#163a5c] bg-[#081726] text-slate-400">
                <th className="py-3 px-4">Mã tài liệu</th>
                <th className="py-3 px-3">Tên tài liệu & Phân loại</th>
                <th className="py-3 px-3">Vendor / ISO</th>
                <th className="py-3 px-3">Phiên bản</th>
                <th className="py-3 px-3">Ban hành / Hết hạn</th>
                <th className="py-3 px-3">Người duyệt</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12304d]">
              {filteredDocs.map((doc) => {
                const v = db.vendors.find((x) => x.id === doc.vendorId);
                const s = db.standards.find((x) => x.id === doc.standardId);
                return (
                  <tr key={doc.id} className="hover:bg-[#0f2942]">
                    <td className="py-3 px-4 font-mono-tabular text-cyan-300 whitespace-nowrap">
                      {doc.docCode}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{doc.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{doc.category}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-white font-medium">{v?.name || '—'}</div>
                      <div className="text-[11px] text-slate-400">{s?.code || 'Chung'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-200 whitespace-nowrap">
                      {doc.version}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-300 whitespace-nowrap">
                      <div>Cấp: {formatDateVi(doc.issueDate)}</div>
                      {doc.expiryDate && (
                        <div className="text-[11px] text-slate-400">
                          Hạn: {formatDateVi(doc.expiryDate)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {doc.approverName}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          doc.computedStatus === 'Active'
                            ? 'text-emerald-400'
                            : doc.computedStatus === 'Expiring Soon'
                            ? 'text-amber-400'
                            : doc.computedStatus === 'Expired'
                            ? 'text-red-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {doc.computedStatus === 'Active'
                          ? 'Hiệu lực'
                          : doc.computedStatus === 'Expiring Soon'
                          ? 'Sắp hết hạn'
                          : doc.computedStatus === 'Expired'
                          ? 'Hết hiệu lực'
                          : doc.computedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {doc.file && (
                        <a
                          href={doc.file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Tải về</span>
                        </a>
                      )}
                      <button
                        onClick={() => {
                          setRevisionDoc(doc);
                          setNewVersionNum('');
                          setNewVersionNote('');
                        }}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Phiên bản</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Upload New Document */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDoc}
            className="w-full max-w-lg bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Tải lên Hồ sơ & Tài liệu ISO</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mã tài liệu</label>
                <input
                  value={form.docCode}
                  onChange={(e) => setForm({ ...form, docCode: e.target.value })}
                  placeholder="Tự động nếu để trống"
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Loại tài liệu *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as DocumentCategory })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Tiêu đề tài liệu *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="VD: Quy trình kiểm soát hóa chất công nghiệp"
                className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Vendor</label>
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
                <label className="block text-xs text-slate-300 mb-1">Tiêu chuẩn ISO</label>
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
              <div>
                <label className="block text-xs text-slate-300 mb-1">Phiên bản</label>
                <input
                  required
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ngày ban hành</label>
                <input
                  type="date"
                  required
                  value={form.issueDate}
                  onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ngày hết hạn</label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Người phê duyệt</label>
                <input
                  required
                  value={form.approverName}
                  onChange={(e) => setForm({ ...form, approverName: e.target.value })}
                  className="w-full bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#081523] border border-dashed border-[#1a4369]">
              <label className="flex items-center gap-2 text-xs text-cyan-300 cursor-pointer">
                <FileUp className="w-4 h-4" />
                <span>
                  {uploadedFile
                    ? `Đã chọn: ${uploadedFile.name}`
                    : 'Chọn tệp PDF, Word, Excel hoặc Hình ảnh...'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const ref = await uploadFileToServer(f);
                      setUploadedFile(ref);
                    }
                  }}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-[#081523] text-xs text-slate-300">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                {saving ? 'Đang lưu...' : 'Lưu tài liệu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Version History & Revision */}
      {revisionDoc && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0b1e32] border border-[#1e4b75] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Lịch sử chỉnh sửa · {revisionDoc.docCode}
              </h3>
              <button onClick={() => setRevisionDoc(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-2 max-h-[200px] overflow-y-auto text-xs">
              {revisionDoc.revisions.map((r, i) => (
                <div key={i} className="p-2.5 rounded-lg bg-[#081523] border border-[#153657]">
                  <div className="flex justify-between font-semibold text-white">
                    <span className="font-mono-tabular text-cyan-300">{r.version}</span>
                    <span className="text-slate-400 font-mono-tabular">
                      {formatDateVi(r.updatedAt)} · {r.updatedBy}
                    </span>
                  </div>
                  <div className="text-slate-300 mt-1">{r.changeNote}</div>
                </div>
              ))}
            </div>

            {perms.canUploadDocuments && (
              <form onSubmit={handleUpdateRevision} className="space-y-2.5 border-t border-[#153657] pt-3">
                <div className="text-xs font-semibold text-cyan-300">
                  Ban hành phiên bản mới
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    value={newVersionNum}
                    onChange={(e) => setNewVersionNum(e.target.value)}
                    placeholder="VD: v2.0"
                    className="bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    required
                    value={newVersionNote}
                    onChange={(e) => setNewVersionNote(e.target.value)}
                    placeholder="Nội dung thay đổi..."
                    className="col-span-2 bg-[#071421] border border-[#1a4369] rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="text-xs text-cyan-300 cursor-pointer flex items-center gap-1">
                    <FileUp className="w-3.5 h-3.5" />
                    <span>{uploadedFile ? uploadedFile.name : 'Đính kèm tệp mới (tùy chọn)'}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setUploadedFile(await uploadFileToServer(f));
                      }}
                    />
                  </label>
                  <button type="submit" disabled={saving} className="px-3.5 py-1.5 rounded-lg bg-cyan-600 text-xs font-semibold text-white">
                    Cập nhật phiên bản
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
