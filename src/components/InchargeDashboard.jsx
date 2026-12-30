import React, { useEffect, useState } from 'react';
import {
  Activity,
  Car,
  CheckCircle2,
  Clock,
  Crosshair,
  MapPin,
  Navigation,
  UserCheck,
  Users,
  AlertCircle,
} from 'lucide-react';
import { useFleet } from '../store/fleetStore';
import LiveMap from './LiveMap';
import { TripStatusBadge, VehicleAuthBadge } from './StatusBadge';

function formatDuration(startTime, endTime) {
  if (!startTime) return 'Not started';
  const start = new Date(startTime).getTime();
  const end = endTime ? new Date(endTime).getTime() : Date.now();
  const totalMins = Math.max(0, Math.floor((end - start) / 60000));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export default function InchargeDashboard() {
  const { trips, vehicles, profiles, currentUser, assignCab } = useFleet();
  const [focusedTripId, setFocusedTripId] = useState(null);
  const [assignments, setAssignments] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [tick, setTick] = useState(0);

  // Live 30s ticker so "How long the driver has been working" updates automatically
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const pendingRequests = trips.filter((t) => t.status === 'requested');
  const activeTrips = trips.filter((t) => t.status === 'in_progress' || t.status === 'assigned');
  const completedTrips = trips.filter((t) => t.status === 'completed');

  const availableVerifiedVehicles = vehicles.filter(
    (v) => v.status === 'available' && v.auth_status === 'verified'
  );
  const availableDrivers = profiles.filter((p) => p.role === 'driver' && p.is_available);

  const handleAssign = async (tripId) => {
    setErrorMsg('');
    const sel = assignments[tripId] || {};
    const vehicleId = sel.vehicleId || availableVerifiedVehicles[0]?.id;
    const driverId = sel.driverId || availableDrivers[0]?.id;

    try {
      await assignCab({
        tripId,
        vehicleId,
        driverId,
        inchargeId: currentUser?.id,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Assignment failed');
    }
  };

  return (
    <div className="space-y-6" data-tick={tick}>
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Live Trips</p>
            <p className="text-2xl font-bold text-emerald-400 mt-1">
              {trips.filter((t) => t.status === 'in_progress').length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Navigation className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Pending Requests</p>
            <p className="text-2xl font-bold text-amber-400 mt-1">{pendingRequests.length}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Ready Verified Cabs</p>
            <p className="text-2xl font-bold text-sky-400 mt-1">{availableVerifiedVehicles.length}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
            <Car className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Available Drivers</p>
            <p className="text-2xl font-bold text-indigo-400 mt-1">{availableDrivers.length}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Live Tracking Map + Pending Assignment Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Live Fleet GPS Map
            </h2>
            <span className="text-xs text-slate-400">
              Click any vehicle pin for live telemetry
            </span>
          </div>
          <LiveMap
            vehicles={vehicles}
            activeTrips={activeTrips}
            focusedTripId={focusedTripId}
            heightClass="h-[430px]"
          />
        </div>

        {/* Cab Assignment Queue */}
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col max-h-[472px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-amber-400" />
              Cab Assignment Queue
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {pendingRequests.length} waiting
            </span>
          </div>

          {errorMsg && (
            <div className="mb-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          <div className="space-y-3 overflow-y-auto pr-1 flex-1">
            {pendingRequests.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center text-slate-500 text-sm">
                <CheckCircle2 className="w-8 h-8 mb-2 text-emerald-500/50" />
                All employee cab requests are assigned.
              </div>
            ) : (
              pendingRequests.map((req) => {
                const selected = assignments[req.id] || {};
                const selectedVehicleId = selected.vehicleId || availableVerifiedVehicles[0]?.id || '';
                const selectedDriverId = selected.driverId || availableDrivers[0]?.id || '';

                return (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono text-sky-400">{req.trip_code}</span>
                        <h3 className="text-sm font-semibold text-slate-100">{req.employee_name}</h3>
                      </div>
                      <TripStatusBadge status={req.status} />
                    </div>

                    <div className="text-xs text-slate-300 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                        <span className="truncate">{req.pickup_location}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                        <span className="truncate">{req.destination}</span>
                      </div>
                      {req.travel_details && (
                        <p className="text-slate-400 italic pt-0.5">{req.travel_details}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 pt-1">
                      <select
                        value={selectedVehicleId}
                        onChange={(e) =>
                          setAssignments((prev) => ({
                            ...prev,
                            [req.id]: { ...prev[req.id], vehicleId: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        {availableVerifiedVehicles.length === 0 ? (
                          <option value="">No verified vehicles available</option>
                        ) : (
                          availableVerifiedVehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.plate_number} — {v.model} ({v.vehicle_type})
                            </option>
                          ))
                        )}
                      </select>

                      <select
                        value={selectedDriverId}
                        onChange={(e) =>
                          setAssignments((prev) => ({
                            ...prev,
                            [req.id]: { ...prev[req.id], driverId: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        {availableDrivers.length === 0 ? (
                          <option value="">No drivers available</option>
                        ) : (
                          availableDrivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} (₹{d.rate_per_km}/km)
                            </option>
                          ))
                        )}
                      </select>

                      <button
                        onClick={() => handleAssign(req.id)}
                        disabled={!selectedVehicleId || !selectedDriverId}
                        className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs transition cursor-pointer"
                      >
                        Assign Verified Vehicle &amp; Driver
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Incharge Live Tracking Matrix (All 7 required live fields) */}
      <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Incharge Live Trip &amp; Fleet Monitor
            </h2>
            <p className="text-xs text-slate-400">
              Real-time view of travelling vehicles, locations, employees, drivers, kilometres, working hours &amp; completion status
            </p>
          </div>
          <span className="text-xs text-slate-400">
            Showing {trips.length} total trips ({completedTrips.length} completed)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/70 text-slate-400 uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Vehicle Travelling</th>
                <th className="px-4 py-3">Current Location</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Kilometres</th>
                <th className="px-4 py-3">Working Time</th>
                <th className="px-4 py-3">Completion</th>
                <th className="px-4 py-3 text-right">Map</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {trips.map((trip) => {
                const vehicle = vehicles.find((v) => v.id === trip.vehicle_id);
                const locationLabel =
                  trip.status === 'completed'
                    ? trip.destination
                    : vehicle?.current_location_name || trip.pickup_location;

                return (
                  <tr key={trip.id} className="hover:bg-slate-800/30 transition">
                    <td className="px-4 py-3">
                      {vehicle ? (
                        <div className="space-y-1">
                          <div className="font-mono font-semibold text-slate-100">
                            {vehicle.plate_number}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-400">{vehicle.model}</span>
                            <VehicleAuthBadge authStatus={vehicle.auth_status} />
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-1.5 text-slate-200 max-w-[200px]">
                        <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                        <span>{locationLabel}</span>
                      </div>
                      {trip.current_lat && (
                        <div className="text-[10px] font-mono text-slate-500 pl-5">
                          {Number(trip.current_lat).toFixed(4)}, {Number(trip.current_lng).toFixed(4)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-100">{trip.employee_name}</div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                        → {trip.destination}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-200">
                      {trip.driver_name || <span className="text-slate-500 italic">Pending</span>}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                      {Number(trip.distance_km || 0).toFixed(1)} km
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      {formatDuration(trip.start_time, trip.end_time)}
                    </td>
                    <td className="px-4 py-3">
                      <TripStatusBadge status={trip.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {trip.current_lat && trip.status !== 'completed' && (
                        <button
                          onClick={() => setFocusedTripId(trip.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 cursor-pointer"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          Track
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
