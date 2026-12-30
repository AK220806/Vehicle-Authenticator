import React from 'react';
import {
  Shield,
  LogOut,
  UserCircle2,
  Send,
  ListChecks,
  Clock,
  CheckCircle2,
  UserCheck,
  MapPin,
  FileSpreadsheet,
  Play,
  Navigation,
  Square,
  Car,
  Users,
  Mail,
  X,
} from 'lucide-react';

export const ROLE_MENUS = {
  employee: [
    { id: 'book', label: 'New Cab Request', icon: Send },
    { id: 'rides', label: 'My Bookings & Status', icon: ListChecks },
  ],
  approver: [
    { id: 'pending', label: 'Pending Approvals', icon: Clock },
    { id: 'history', label: 'Reviewed Requests', icon: CheckCircle2 },
  ],
  spoc: [
    { id: 'dispatch', label: 'Dispatch Queue', icon: UserCheck },
    { id: 'map', label: 'Live Fleet Map', icon: MapPin },
    { id: 'reports', label: 'Trip Reports', icon: FileSpreadsheet },
  ],
  driver: [
    { id: 'start', label: '1. Start Trip & QR', icon: Play },
    { id: 'onboard', label: '2. Onboard & Expenses', icon: Navigation },
    { id: 'end', label: '3. End Trip', icon: Square },
    { id: 'history', label: 'Completed Trips', icon: CheckCircle2 },
  ],
  admin: [
    { id: 'cabs', label: 'Cabs & Driver Mapping', icon: Car },
    { id: 'drivers', label: 'Drivers Management', icon: Users },
    { id: 'reports', label: 'Trip Reports', icon: FileSpreadsheet },
    { id: 'emails', label: 'Email Notifications', icon: Mail },
  ],
};

export default function Sidebar({ currentUser, activeSection, onSelectSection, onLogout, open, onClose }) {
  const menu = ROLE_MENUS[currentUser?.role] || [];

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-slate-900 text-slate-100 flex flex-col justify-between border-r border-slate-800 transition-transform duration-200 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 space-y-6 overflow-y-auto">
          {/* Brand */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 flex items-center justify-center text-slate-950 shadow-lg shadow-sky-500/20">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-bold tracking-tight text-white">LogixTrack</div>
                <div className="text-[11px] text-slate-400">TN Fleet Operations</div>
              </div>
            </div>
            <button onClick={onClose} className="lg:hidden text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Role Nav */}
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {currentUser?.role} Workspace
            </div>
            {menu.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectSection(item.id);
                    onClose?.();
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-slate-950 font-semibold shadow-md shadow-sky-500/25'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3 bg-slate-950/40">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="w-8 h-8 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {currentUser?.full_name}
              </div>
              <div className="text-[11px] text-slate-400 truncate">{currentUser?.email}</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/15 hover:text-rose-300 text-slate-300 border border-slate-700/80 text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
