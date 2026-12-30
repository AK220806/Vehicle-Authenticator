import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Car,
  Users,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { useFleet } from '../store/fleetStore';
import { TripStatusBadge } from './StatusBadge';
import { SearchBar, Pagination, InlineSpinner } from './TableControls';

const PAGE_SIZE = 4;

function parseMinutes(t) {
  if (!t || !t.includes(':')) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function getCabAvailabilityForRequest(vehicles, trips, req) {
  return vehicles.map((cab) => {
    if (cab.auth_status !== 'verified') return { cab, available: false, reason: 'Not Authenticated' };
    if (cab.status === 'maintenance') return { cab, available: false, reason: 'Maintenance' };
    if (!cab.assigned_driver_id) return { cab, available: false, reason: 'No Driver Mapped' };

    const conflict = trips.find(
      (t) =>
        t.id !== req.id &&
        t.vehicle_id === cab.id &&
        ['assigned', 'in_progress'].includes(t.status) &&
        (t.status === 'in_progress' ||
          (t.travel_date === req.travel_date &&
            Math.abs(parseMinutes(t.travel_time) - parseMinutes(req.travel_time)) < 120))
    );
    if (conflict) return { cab, available: false, reason: `Booked (${conflict.trip_code})` };
    return { cab, available: true, reason: 'Available' };
  });
}

export default function ApproverDashboard({ activeSection = 'pending' }) {
  const { trips, vehicles, approveBooking, declineBooking } = useFleet();
  const [declineReasons, setDeclineReasons] = useState({});
  const [decliningId, setDecliningId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const pendingRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips
      .filter((t) => t.status === 'requested')
      .filter(
        (t) =>
          !q ||
          t.trip_code?.toLowerCase().includes(q) ||
          t.employee_name?.toLowerCase().includes(q) ||
          t.pickup_location?.toLowerCase().includes(q) ||
          t.destination?.toLowerCase().includes(q)
      );
  }, [trips, search]);

  const reviewedRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips
      .filter((t) => t.status !== 'requested')
      .filter(
        (t) =>
          !q ||
          t.trip_code?.toLowerCase().includes(q) ||
          t.employee_name?.toLowerCase().includes(q) ||
          t.destination?.toLowerCase().includes(q) ||
          t.status?.toLowerCase().includes(q)
      );
  }, [trips, search]);

  const activeList = activeSection === 'pending' ? pendingRequests : reviewedRequests;
  const pagedList = activeList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleApprove = async (tripId) => {
    setErrorMsg('');
    setBusyId(tripId);
    try {
      await approveBooking(tripId);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (tripId) => {
    setErrorMsg('');
    const reason = (declineReasons[tripId] || '').trim();
    if (!reason) {
      setErrorMsg('Please provide a rejection reason before declining.');
      return;
    }
    setBusyId(tripId);
    try {
      await declineBooking(tripId, reason);
      setDecliningId(null);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-amber-100 font-medium">Pending Approval</p>
            <p className="text-2xl font-bold mt-1">
              {trips.filter((t) => t.status === 'requested').length}
            </p>
          </div>
          <Clock className="w-7 h-7 text-amber-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-sky-100 font-medium">Approved / Forwarded</p>
            <p className="text-2xl font-bold mt-1">
              {trips.filter((t) => ['approved', 'assigned', 'in_progress', 'completed'].includes(t.status)).length}
            </p>
          </div>
          <CheckCircle2 className="w-7 h-7 text-sky-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-rose-100 font-medium">Declined</p>
            <p className="text-2xl font-bold mt-1">
              {trips.filter((t) => t.status === 'declined').length}
            </p>
          </div>
          <XCircle className="w-7 h-7 text-rose-100" />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Search Bar */}
      <div className="fleet-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">
            {activeSection === 'pending'
              ? 'Employee Booking Requests Pending Approval'
              : 'Reviewed Booking Requests History'}
          </h2>
          <SearchBar
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search employee, trip code, or route..."
          />
        </div>

        {activeSection === 'pending' ? (
          pagedList.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No pending booking requests match your search.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {pagedList.map((req, idx) => {
                const sNo = (page - 1) * PAGE_SIZE + idx + 1;
                const availability = getCabAvailabilityForRequest(vehicles, trips, req);
                const freeCount = availability.filter((a) => a.available).length;

                return (
                  <div
                    key={req.id}
                    className="rounded-xl bg-gradient-to-br from-white to-amber-50/40 border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                            {sNo}
                          </span>
                          <span className="font-mono text-xs font-semibold text-sky-600">
                            {req.trip_code}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 mt-1">
                          {req.employee_name}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({req.employee_email})
                          </span>
                        </h3>
                      </div>
                      <TripStatusBadge status={req.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-sky-500" />
                        <span>
                          {req.travel_date} at {req.travel_time}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{1 + (req.additional_passengers?.length || 0)} Passenger(s)</span>
                      </div>
                      <div className="col-span-2">
                        <strong>Route:</strong> {req.pickup_location} → {req.destination}
                      </div>
                      <div className="col-span-2 text-slate-500">
                        <strong>Purpose:</strong> {req.purpose}
                      </div>
                    </div>

                    {/* Cab Availability Check */}
                    <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-emerald-600" />
                          Cab Availability ({req.travel_date} {req.travel_time})
                        </span>
                        <span
                          className={`font-semibold ${
                            freeCount > 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {freeCount} of {vehicles.length} available
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {availability.map(({ cab, available, reason }) => (
                          <span
                            key={cab.id}
                            className={`text-[11px] px-2 py-0.5 rounded border ${
                              available
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {cab.plate_number} ({reason})
                          </span>
                        ))}
                      </div>
                    </div>

                    {decliningId === req.id ? (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          placeholder="Enter rejection reason (required)..."
                          value={declineReasons[req.id] || ''}
                          onChange={(e) =>
                            setDeclineReasons((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          className="w-full rounded-lg bg-white border border-rose-300 px-3 py-2 text-xs text-slate-900"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleDecline(req.id)}
                            disabled={busyId === req.id}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            {busyId === req.id && <InlineSpinner />}
                            Confirm Decline
                          </button>
                          <button
                            onClick={() => setDecliningId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleApprove(req.id)}
                          disabled={busyId === req.id}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          {busyId === req.id ? <InlineSpinner /> : <CheckCircle2 className="w-4 h-4" />}
                          Approve &amp; Forward to SPOC
                        </button>
                        <button
                          onClick={() => setDecliningId(req.id)}
                          className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">S.No</th>
                  <th className="px-4 py-3">Trip</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Status / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedList.map((t, idx) => (
                  <tr key={t.id} className="hover:bg-sky-50/40">
                    <td className="px-4 py-3 font-mono font-bold text-slate-500">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-sky-600">{t.trip_code}</td>
                    <td className="px-4 py-3 text-slate-900 font-medium">{t.employee_name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {t.travel_date} {t.travel_time}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {t.pickup_location} → {t.destination}
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <TripStatusBadge status={t.status} />
                      {t.rejection_reason && (
                        <div className="text-[11px] text-rose-600">Reason: {t.rejection_reason}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={page}
          totalItems={activeList.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
