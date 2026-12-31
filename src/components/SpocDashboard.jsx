import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Car,
  CheckCircle2,
  Crosshair,
  MapPin,
  Navigation,
  UserCheck,
  Users,
  AlertCircle,
  Calendar,
  FileText,
  Eye,
  X,
  Image as ImageIcon,
  Receipt,
} from 'lucide-react';
import { useFleet } from '../store/fleetStore';
import LiveMap from './LiveMap';
import { TripStatusBadge, VehicleAuthBadge } from './StatusBadge';
import { SearchBar, Pagination, InlineSpinner } from './TableControls';

const PAGE_SIZE = 5;

function formatDuration(startTime, endTime) {
  if (!startTime) return 'Not started';
  const start = new Date(startTime).getTime();
  const end = endTime ? new Date(endTime).getTime() : Date.now();
  const totalMins = Math.max(0, Math.floor((end - start) / 60000));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function parseMinutes(t) {
  if (!t || !t.includes(':')) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function checkCabConflict(cab, trips, targetTrip) {
  if (cab.auth_status !== 'verified') return 'Not Authenticated';
  if (cab.status === 'maintenance') return 'Under Maintenance';
  if (!cab.assigned_driver_id) return 'No Driver Mapped';
  const conflict = trips.find(
    (t) =>
      t.id !== targetTrip.id &&
      t.vehicle_id === cab.id &&
      ['assigned', 'in_progress'].includes(t.status) &&
      (t.status === 'in_progress' ||
        (t.travel_date === targetTrip.travel_date &&
          Math.abs(parseMinutes(t.travel_time) - parseMinutes(targetTrip.travel_time)) < 120))
  );
  if (conflict) return `Booked (${conflict.trip_code})`;
  return null;
}

export default function SpocDashboard({ activeSection = 'dispatch', setActiveSection }) {
  const { trips, vehicles, profiles, assignCabToTrip } = useFleet();
  const [focusedTripId, setFocusedTripId] = useState(null);
  const [selectedProofTrip, setSelectedProofTrip] = useState(null);
  const [selectedCabs, setSelectedCabs] = useState({});
  const [assigningId, setAssigningId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const approvedForDispatch = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips
      .filter((t) => t.status === 'approved')
      .filter(
        (t) =>
          !q ||
          t.trip_code?.toLowerCase().includes(q) ||
          t.employee_name?.toLowerCase().includes(q) ||
          t.destination?.toLowerCase().includes(q)
      );
  }, [trips, search]);

  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trips;
    return trips.filter(
      (t) =>
        t.trip_code?.toLowerCase().includes(q) ||
        t.employee_name?.toLowerCase().includes(q) ||
        t.driver_name?.toLowerCase().includes(q) ||
        t.vehicle_plate?.toLowerCase().includes(q) ||
        t.destination?.toLowerCase().includes(q) ||
        t.status?.toLowerCase().includes(q)
    );
  }, [trips, search]);

  const activeTrips = trips.filter((t) => t.status === 'in_progress' || t.status === 'assigned');
  const completedTrips = trips.filter((t) => t.status === 'completed');

  const pagedDispatch = approvedForDispatch.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pagedReports = filteredTrips.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleConfirmAssignment = async (tripId, cabId) => {
    setErrorMsg('');
    if (!cabId) {
      setErrorMsg('Please select an available cab.');
      return;
    }
    setAssigningId(tripId);
    try {
      await assignCabToTrip(tripId, cabId);
    } catch (err) {
      setErrorMsg(err.message || 'Assignment failed');
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="space-y-6" data-tick={tick}>
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-md shadow-cyan-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-cyan-100 font-medium">Approved for Dispatch</p>
            <p className="text-2xl font-bold mt-1">
              {trips.filter((t) => t.status === 'approved').length}
            </p>
          </div>
          <UserCheck className="w-7 h-7 text-cyan-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-emerald-100 font-medium">Live Trips</p>
            <p className="text-2xl font-bold mt-1">
              {trips.filter((t) => t.status === 'in_progress').length}
            </p>
          </div>
          <Navigation className="w-7 h-7 text-emerald-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-blue-100 font-medium">Verified TN Cabs</p>
            <p className="text-2xl font-bold mt-1">
              {vehicles.filter((v) => v.auth_status === 'verified').length}
            </p>
          </div>
          <Car className="w-7 h-7 text-blue-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-violet-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-violet-100 font-medium">Completed Trips</p>
            <p className="text-2xl font-bold mt-1">{completedTrips.length}</p>
          </div>
          <CheckCircle2 className="w-7 h-7 text-violet-100" />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* SECTION: DISPATCH QUEUE */}
      {activeSection === 'dispatch' && (
        <div className="fleet-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Approved Requests Ready for Cab Assignment ({approvedForDispatch.length})
              </h2>
              <p className="text-xs text-slate-500">
                Select a cab only — its Admin-mapped driver is fetched and assigned automatically.
              </p>
            </div>
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search approved requests..."
            />
          </div>

          {pagedDispatch.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No approved requests waiting for cab assignment.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {pagedDispatch.map((req, idx) => {
                const sNo = (page - 1) * PAGE_SIZE + idx + 1;
                const cabOptions = vehicles.map((cab) => ({
                  cab,
                  conflict: checkCabConflict(cab, trips, req),
                }));
                const firstFree = cabOptions.find((o) => !o.conflict)?.cab.id || '';
                const chosenCabId = selectedCabs[req.id] ?? firstFree;
                const chosenCab = vehicles.find((v) => v.id === chosenCabId);
                const mappedDriver = chosenCab
                  ? profiles.find((p) => p.id === chosenCab.assigned_driver_id)
                  : null;
                const chosenConflict = chosenCab
                  ? checkCabConflict(chosenCab, trips, req)
                  : 'No cab selected';

                return (
                  <div
                    key={req.id}
                    className="rounded-xl bg-slate-50/70 border border-cyan-200 p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-cyan-100 text-cyan-800">
                              {sNo}
                            </span>
                            <span className="font-mono text-xs font-semibold text-cyan-700">
                              {req.trip_code}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 mt-1">{req.employee_name}</h3>
                          <p className="text-[11px] text-slate-500">{req.employee_email}</p>
                        </div>
                        <TripStatusBadge status={req.status} />
                      </div>

                      <div className="text-xs text-slate-700 space-y-1 bg-white p-2.5 rounded-lg border border-slate-200">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-sky-500" />
                          <span>
                            {req.travel_date} • Pickup {req.travel_time}
                          </span>
                        </div>
                        <div>
                          <strong>From:</strong> {req.pickup_location}
                        </div>
                        <div>
                          <strong>To:</strong> {req.destination}
                        </div>
                        {req.additional_passengers?.length > 0 && (
                          <div className="flex items-center gap-1.5 text-indigo-700 pt-0.5">
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              +{req.additional_passengers.length}:{' '}
                              {req.additional_passengers.map((p) => p.full_name).join(', ')}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Select Available Cab
                        </label>
                        <select
                          value={chosenCabId}
                          onChange={(e) =>
                            setSelectedCabs((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          className="w-full rounded-lg bg-white border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                        >
                          <option value="">-- Choose Cab --</option>
                          {cabOptions.map(({ cab, conflict }) => (
                            <option key={cab.id} value={cab.id} disabled={Boolean(conflict)}>
                              {cab.plate_number} — {cab.model}{' '}
                              {conflict ? `[${conflict}]` : '✓ Available'}
                            </option>
                          ))}
                        </select>
                      </div>

                      {chosenCab && mappedDriver && !chosenConflict && (
                        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                          <div className="text-emerald-800 font-semibold">Assignment Preview</div>
                          <div className="text-slate-700">
                            <strong>Cab:</strong> {chosenCab.plate_number} ({chosenCab.model})
                          </div>
                          <div className="text-slate-700">
                            <strong>Mapped Driver:</strong> {mappedDriver.full_name} ({mappedDriver.phone})
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => handleConfirmAssignment(req.id, chosenCabId)}
                      disabled={!chosenCabId || Boolean(chosenConflict) || assigningId === req.id}
                      className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {assigningId === req.id && <InlineSpinner />}
                      Confirm Cab &amp; Auto-Assigned Driver
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <Pagination
            currentPage={page}
            totalItems={approvedForDispatch.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* SECTION: LIVE FLEET MAP (SPOC ONLY) */}
      {activeSection === 'map' && (
        <div className="fleet-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              Live Thoothukudi Fleet GPS Map
            </h2>
            <span className="text-xs text-slate-500">Click any vehicle pin for live telemetry</span>
          </div>
          <LiveMap
            vehicles={vehicles}
            activeTrips={activeTrips}
            focusedTripId={focusedTripId}
            heightClass="h-[460px]"
          />
        </div>
      )}

      {/* SECTION: TRIP REPORTS */}
      {activeSection === 'reports' && (
        <div className="fleet-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-600" />
                SPOC Live Trip Monitor &amp; Complete Trip Reports
              </h2>
              <p className="text-xs text-slate-500">
                Real-time location, kilometres, working hours, expenses &amp; completion status
              </p>
            </div>
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search trip, employee, driver, or plate..."
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">S.No</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Current Location</th>
                  <th className="px-4 py-3">Employee(s)</th>
                  <th className="px-4 py-3">Mapped Driver</th>
                  <th className="px-4 py-3">Distance / Hours</th>
                  <th className="px-4 py-3">Expenses</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedReports.map((trip, idx) => {
                  const sNo = (page - 1) * PAGE_SIZE + idx + 1;
                  const vehicle = vehicles.find((v) => v.id === trip.vehicle_id);
                  const locationLabel =
                    trip.status === 'completed'
                      ? trip.destination
                      : vehicle?.current_location_name || trip.pickup_location;

                  return (
                    <tr key={trip.id} className="hover:bg-sky-50/40">
                      <td className="px-4 py-3 font-mono font-bold text-slate-500">{sNo}</td>
                      <td className="px-4 py-3">
                        {vehicle ? (
                          <div className="space-y-1">
                            <div className="font-mono font-semibold text-slate-900">
                              {vehicle.plate_number}
                            </div>
                            <VehicleAuthBadge authStatus={vehicle.auth_status} />
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-1.5 text-slate-700 max-w-[190px]">
                          <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                          <span>{locationLabel}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{trip.employee_name}</div>
                        {trip.additional_passengers?.length > 0 && (
                          <div className="text-[11px] text-slate-500">
                            +{trip.additional_passengers.length} passenger(s)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {trip.driver_name || <span className="text-slate-400 italic">Pending</span>}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <div className="text-emerald-600 font-semibold">
                          {Number(trip.distance_km || 0).toFixed(1)} km
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDuration(trip.start_time, trip.end_time)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-700 font-semibold">
                        ₹{Number(trip.total_expenses || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <TripStatusBadge status={trip.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedProofTrip(trip)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Proofs
                          </button>
                          {trip.current_lat && trip.status !== 'completed' && (
                            <button
                              onClick={() => {
                                setFocusedTripId(trip.id);
                                setActiveSection?.('map');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 cursor-pointer"
                            >
                              <Crosshair className="w-3.5 h-3.5" />
                              Track
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={page}
            totalItems={filteredTrips.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Trip Proofs Modal: Odometer Photos, Expenses & Bill Photos */}
      {selectedProofTrip && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedProofTrip(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-sky-600">
                    {selectedProofTrip.trip_code}
                  </span>
                  <TripStatusBadge status={selectedProofTrip.status} />
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  Trip Odometer Proofs &amp; Expenses
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedProofTrip.employee_name} • {selectedProofTrip.pickup_location} →{' '}
                  {selectedProofTrip.destination}
                </p>
              </div>
              <button
                onClick={() => setSelectedProofTrip(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Start KM</div>
                <div className="font-mono font-bold text-sky-700 mt-0.5">
                  {selectedProofTrip.start_km != null ? `${selectedProofTrip.start_km} km` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">End KM</div>
                <div className="font-mono font-bold text-rose-700 mt-0.5">
                  {selectedProofTrip.end_km != null ? `${selectedProofTrip.end_km} km` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Distance</div>
                <div className="font-mono font-bold text-emerald-700 mt-0.5">
                  {Number(selectedProofTrip.distance_km || 0).toFixed(1)} km
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-amber-700">Total Expenses</div>
                <div className="font-mono font-bold text-amber-800 mt-0.5">
                  ₹{Number(selectedProofTrip.total_expenses || 0).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Odometer Photos */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-sky-600" />
                Odometer Photos
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Starting Odometer Photo ({selectedProofTrip.start_km ?? '—'} km)
                  </div>
                  {selectedProofTrip.start_odo_photo ? (
                    <a
                      href={selectedProofTrip.start_odo_photo}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <img
                        src={selectedProofTrip.start_odo_photo}
                        alt="Starting odometer"
                        className="w-full h-44 object-cover rounded-lg border border-slate-200"
                      />
                    </a>
                  ) : (
                    <div className="h-32 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                      Not uploaded yet
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Ending Odometer Photo ({selectedProofTrip.end_km ?? '—'} km)
                  </div>
                  {selectedProofTrip.end_odo_photo ? (
                    <a
                      href={selectedProofTrip.end_odo_photo}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <img
                        src={selectedProofTrip.end_odo_photo}
                        alt="Ending odometer"
                        className="w-full h-44 object-cover rounded-lg border border-slate-200"
                      />
                    </a>
                  ) : (
                    <div className="h-32 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                      Not uploaded yet
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Expenses & Bill Photos */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-amber-600" />
                  Recorded Expenses &amp; Bill Photos ({(selectedProofTrip.expenses || []).length})
                </h4>
                <span className="font-mono text-xs font-bold text-amber-700">
                  Total: ₹{Number(selectedProofTrip.total_expenses || 0).toFixed(2)}
                </span>
              </div>

              {(selectedProofTrip.expenses || []).length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                  No toll or trip expenses recorded for this trip.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(selectedProofTrip.expenses || []).map((exp, idx) => (
                    <div
                      key={exp.id || idx}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs">
                          <span className="uppercase font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 mr-1.5">
                            {exp.type}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {exp.location || exp.description}
                          </span>
                          {exp.recorded_at && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {new Date(exp.recorded_at).toLocaleString()}
                            </div>
                          )}
                        </div>
                        <span className="font-mono font-bold text-amber-700 text-xs shrink-0">
                          ₹{Number(exp.amount || 0).toFixed(2)}
                        </span>
                      </div>

                      {exp.receipt_photo ? (
                        <a href={exp.receipt_photo} target="_blank" rel="noreferrer" className="block">
                          <img
                            src={exp.receipt_photo}
                            alt={`Bill for ${exp.location || exp.description}`}
                            className="w-full h-36 object-cover rounded-lg border border-slate-200"
                          />
                        </a>
                      ) : (
                        <div className="h-20 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-[11px] text-slate-400">
                          No bill photo attached
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
