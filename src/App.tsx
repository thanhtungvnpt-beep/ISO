import { useCallback, useEffect, useState } from 'react';
import { Layout, type NavTabId } from './components/Layout';
import { ControlTowerDashboard } from './components/ControlTowerDashboard';
import { VendorsModule } from './components/VendorsModule';
import { StandardsModule } from './components/StandardsModule';
import { AuditPlansModule } from './components/AuditPlansModule';
import { AuditExecutionModule } from './components/AuditExecutionModule';
import { NcModule } from './components/NcModule';
import { CapaModule } from './components/CapaModule';
import { DocumentsModule } from './components/DocumentsModule';
import { ReportsModule } from './components/ReportsModule';
import { SettingsModule } from './components/SettingsModule';
import type { AppUser, AuditPlan, AuditRecord, IsoDatabase } from './types/iso';
import { apiRequest, setActiveApiUserId } from './utils/api';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [db, setDb] = useState<IsoDatabase | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cross-module navigation state
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const [preselectedAuditVendorId, setPreselectedAuditVendorId] = useState<string | null>(null);
  const [selectedNcIdForCapa, setSelectedNcIdForCapa] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await apiRequest<{ currentUser: AppUser; database: IsoDatabase }>('/api/state');
      setCurrentUser(res.currentUser);
      setDb(res.database);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu hệ thống');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleSwitchUser = async (userId: string) => {
    setActiveApiUserId(userId);
    try {
      await apiRequest('/api/auth/session', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      setSelectedVendorId(null);
      setSelectedAuditId(null);
      setSelectedNcIdForCapa(null);
      await loadState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi chuyển tài khoản');
    }
  };

  const handleSelectVendorFromAnywhere = (vendorId: string) => {
    setSelectedVendorId(vendorId);
    setActiveTab('vendors');
  };

  const handleStartAuditFromPlan = async (plan: AuditPlan) => {
    try {
      const existing = db?.audits.find((a) => a.planId === plan.id);
      if (existing) {
        setSelectedAuditId(existing.id);
        setActiveTab('audits');
        return;
      }
      const res = await apiRequest<{ audit: AuditRecord }>('/api/audits', {
        method: 'POST',
        body: JSON.stringify({
          planId: plan.id,
          vendorId: plan.vendorId,
          standardId: plan.standardId,
          period: plan.period,
          auditDate: plan.startDate,
          scope: plan.scope,
        }),
      });
      await loadState();
      setSelectedAuditId(res.audit.id);
      setActiveTab('audits');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể khởi tạo Audit từ kế hoạch');
    }
  };

  if (loading || !db || !currentUser) {
    return (
      <div className="min-h-screen bg-[#071421] flex items-center justify-center p-6">
        <div className="bg-[#0b1e32] border border-[#174168] rounded-xl p-6 max-w-md w-full text-center space-y-2">
          <div className="text-base font-bold text-white">
            OOS ISO – ISO VENDOR MANAGEMENT PRO
          </div>
          {error ? (
            <div className="text-xs text-red-300">{error}</div>
          ) : (
            <div className="text-xs text-cyan-300">Đang kết nối dữ liệu quản lý ISO...</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={(tab) => {
        setActiveTab(tab);
        if (tab !== 'vendors') setSelectedVendorId(null);
        if (tab !== 'audits') setPreselectedAuditVendorId(null);
      }}
      db={db}
      currentUser={currentUser}
      onSwitchUser={handleSwitchUser}
      onSelectVendor={handleSelectVendorFromAnywhere}
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="underline">
            Đóng
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <ControlTowerDashboard
          db={db}
          onNavigate={setActiveTab}
          onSelectVendor={handleSelectVendorFromAnywhere}
          onRefresh={loadState}
        />
      )}

      {activeTab === 'vendors' && (
        <VendorsModule
          db={db}
          currentUser={currentUser}
          selectedVendorId={selectedVendorId}
          onSelectVendor={setSelectedVendorId}
          onRefresh={loadState}
          onJumpToAudit={(vId) => {
            setPreselectedAuditVendorId(vId);
            setSelectedAuditId(null);
            setActiveTab('audits');
          }}
        />
      )}

      {activeTab === 'standards' && (
        <StandardsModule db={db} currentUser={currentUser} onRefresh={loadState} />
      )}

      {activeTab === 'plans' && (
        <AuditPlansModule
          db={db}
          currentUser={currentUser}
          onRefresh={loadState}
          onStartAuditFromPlan={handleStartAuditFromPlan}
        />
      )}

      {activeTab === 'audits' && (
        <AuditExecutionModule
          db={db}
          currentUser={currentUser}
          activeAuditId={selectedAuditId}
          onSelectAudit={setSelectedAuditId}
          preselectedVendorId={preselectedAuditVendorId}
          onRefresh={loadState}
        />
      )}

      {activeTab === 'nc' && (
        <NcModule
          db={db}
          currentUser={currentUser}
          onRefresh={loadState}
          onOpenCapaByNcId={(ncId) => {
            setSelectedNcIdForCapa(ncId);
            setActiveTab('capa');
          }}
        />
      )}

      {activeTab === 'capa' && (
        <CapaModule
          db={db}
          currentUser={currentUser}
          selectedNcId={selectedNcIdForCapa}
          onRefresh={loadState}
        />
      )}

      {activeTab === 'documents' && (
        <DocumentsModule db={db} currentUser={currentUser} onRefresh={loadState} />
      )}

      {activeTab === 'reports' && <ReportsModule db={db} />}

      {activeTab === 'settings' && (
        <SettingsModule db={db} currentUser={currentUser} onRefresh={loadState} />
      )}
    </Layout>
  );
}
