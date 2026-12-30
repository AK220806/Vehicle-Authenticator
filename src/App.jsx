import React, { useEffect, useState } from 'react';
import { Menu, Radio, RefreshCw } from 'lucide-react';
import { FleetProvider, useFleet } from './store/fleetStore';
import LoginView from './components/LoginView';
import Sidebar, { ROLE_MENUS } from './components/Sidebar';
import AdminDashboard from './components/AdminDashboard';
import ApproverDashboard from './components/ApproverDashboard';
import SpocDashboard from './components/SpocDashboard';
import EmployeeDashboard from './components/EmployeeDashboard';
import DriverDashboard from './components/DriverDashboard';
import { PageLoader } from './components/TableControls';

function AppShell() {
  const { currentUser, loading, logout, refreshState } = useFleet();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (currentUser?.role) {
      const firstItem = ROLE_MENUS[currentUser.role]?.[0]?.id || '';
      setActiveSection(firstItem);
    }
  }, [currentUser?.role]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <PageLoader label="Restoring your LogixTrack session..." />
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView />;
  }

  const currentMenu = ROLE_MENUS[currentUser.role] || [];
  const currentLabel =
    currentMenu.find((m) => m.id === activeSection)?.label || 'Dashboard';

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await refreshState();
    setRefreshing(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        currentUser={currentUser}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onLogout={logout}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900">{currentLabel}</h1>
                <span className="uppercase font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-gradient-to-r from-sky-500/15 to-indigo-500/15 text-indigo-700 border border-indigo-200">
                  {currentUser.role}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Tamil Nadu Fleet &amp; Vehicle Authentication Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Radio className="w-3 h-3 animate-pulse text-emerald-500" />
              Live Sync
            </span>
            <button
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 shadow-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-sky-500' : ''}`} />
              Refresh
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          {currentUser.role === 'admin' && (
            <AdminDashboard activeSection={activeSection} setActiveSection={setActiveSection} />
          )}
          {currentUser.role === 'approver' && (
            <ApproverDashboard activeSection={activeSection} setActiveSection={setActiveSection} />
          )}
          {currentUser.role === 'spoc' && (
            <SpocDashboard activeSection={activeSection} setActiveSection={setActiveSection} />
          )}
          {currentUser.role === 'employee' && (
            <EmployeeDashboard activeSection={activeSection} setActiveSection={setActiveSection} />
          )}
          {currentUser.role === 'driver' && (
            <DriverDashboard activeSection={activeSection} setActiveSection={setActiveSection} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <FleetProvider>
      <AppShell />
    </FleetProvider>
  );
}
