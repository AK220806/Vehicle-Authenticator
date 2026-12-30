import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Navigation,
  Truck,
  ThumbsUp,
  XCircle,
} from 'lucide-react';

export function TripStatusBadge({ status }) {
  const styles = {
    requested: {
      bg: 'bg-amber-50 text-amber-700 border-amber-200',
      label: 'Pending Approval',
      icon: Clock,
    },
    approved: {
      bg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      label: 'Approved • Ready for SPOC',
      icon: ThumbsUp,
    },
    declined: {
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'Declined',
      icon: XCircle,
    },
    assigned: {
      bg: 'bg-sky-50 text-sky-700 border-sky-200',
      label: 'Cab Assigned',
      icon: Truck,
    },
    in_progress: {
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      label: 'In Progress • Live',
      icon: Navigation,
    },
    completed: {
      bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      label: 'Completed',
      icon: CheckCircle2,
    },
    cancelled: {
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'Cancelled',
      icon: ShieldAlert,
    },
  };

  const cfg = styles[status] || styles.requested;
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${cfg.bg}`}
    >
      <Icon className="w-3.5 h-3.5" />
      {cfg.label}
    </span>
  );
}

export function VehicleAuthBadge({ authStatus }) {
  const map = {
    verified: {
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      label: 'Authenticated',
      icon: ShieldCheck,
    },
    pending: {
      cls: 'bg-amber-50 text-amber-700 border-amber-200',
      label: 'Auth Pending',
      icon: Clock,
    },
    expired: {
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'Expired',
      icon: ShieldAlert,
    },
    revoked: {
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'Revoked',
      icon: ShieldAlert,
    },
  };

  const cfg = map[authStatus] || map.pending;
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${cfg.cls}`}
    >
      <Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  );
}
