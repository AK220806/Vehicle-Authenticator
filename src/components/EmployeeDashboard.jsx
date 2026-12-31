import React, { useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Navigation,
  Send,
  Car,
  User,
  Users,
  Plus,
  X,
  QrCode,
  CheckCircle2,
  AlertCircle,
  Camera,
  Calendar,
} from 'lucide-react';
import { PRESET_LOCATIONS } from '../data/seedData';
import { useFleet } from '../store/fleetStore';
import { TripStatusBadge, VehicleAuthBadge } from './StatusBadge';
import { SearchBar, Pagination, InlineSpinner } from './TableControls';

const PAGE_SIZE = 4;

export default function EmployeeDashboard({ activeSection = 'book', setActiveSection }) {
  const { currentUser, trips, vehicles, profiles, requestCab, verifyTripQr } = useFleet();

  const today = new Date().toISOString().slice(0, 10);
  const [travelDate, setTravelDate] = useState(today);
  const [travelTime, setTravelTime] = useState('10:00');
  const [pickupName, setPickupName] = useState(PRESET_LOCATIONS[0].name);
  const [destName, setDestName] = useState(PRESET_LOCATIONS[1].name);
  const [purpose, setPurpose] = useState('');
  const [additionalPassengers, setAdditionalPassengers] = useState([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [submittedCode, setSubmittedCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Search & Pagination
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // QR Verification state
  const [qrInputs, setQrInputs] = useState({});
  const [verifyingId, setVerifyingId] = useState(null);
  const [qrError, setQrError] = useState('');
  const [scanningTripId, setScanningTripId] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const otherEmployees = profiles.filter(
    (p) =>
      p.role === 'employee' &&
      p.id !== currentUser?.id &&
      !additionalPassengers.some((ap) => ap.id === p.id)
  );

  const myTrips = useMemo(() => {
    const list = trips.filter(
      (t) =>
        t.employee_id === currentUser?.id ||
        t.additional_passengers?.some(
          (ap) => ap.id === currentUser?.id || ap.email === currentUser?.email
        )
    );
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.trip_code?.toLowerCase().includes(q) ||
        t.pickup_location?.toLowerCase().includes(q) ||
        t.destination?.toLowerCase().includes(q) ||
        t.vehicle_plate?.toLowerCase().includes(q) ||
        t.driver_name?.toLowerCase().includes(q) ||
        t.status?.toLowerCase().includes(q)
    );
  }, [trips, currentUser, search]);

  const pagedTrips = myTrips.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleAddPassenger = () => {
    const emp = otherEmployees.find((e) => e.id === selectedEmpId) || otherEmployees[0];
    if (!emp) return;
    setAdditionalPassengers((prev) => [
      ...prev,
      { id: emp.id, full_name: emp.full_name, email: emp.email },
    ]);
    setSelectedEmpId('');
  };

  const handleRemovePassenger = (id) => {
    setAdditionalPassengers((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmittedCode('');
    setSubmitting(true);
    const pickupObj = PRESET_LOCATIONS.find((l) => l.name === pickupName) || PRESET_LOCATIONS[0];
    const destObj = PRESET_LOCATIONS.find((l) => l.name === destName) || PRESET_LOCATIONS[1];

    try {
      const created = await requestCab({
        travel_date: travelDate,
        travel_time: travelTime,
        pickup_location: pickupName,
        pickup_lat: pickupObj.lat,
        pickup_lng: pickupObj.lng,
        destination: destName,
        dest_lat: destObj.lat,
        dest_lng: destObj.lng,
        purpose,
        additional_passengers: additionalPassengers,
      });
      setSubmittedCode(created.trip_code);
      setPurpose('');
      setAdditionalPassengers([]);
      setActiveSection?.('rides');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const stopCameraScan = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningTripId(null);
  };

  const startCameraScan = async (tripId) => {
    setQrError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setQrError('Camera not available in this browser. Enter the QR token displayed by your driver.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanningTripId(tripId);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 100);

      if ('BarcodeDetector' in window) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const poll = setInterval(async () => {
          if (!videoRef.current || !streamRef.current) {
            clearInterval(poll);
            return;
          }
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              clearInterval(poll);
              stopCameraScan();
              await verifyTripQr(tripId, codes[0].rawValue);
            }
          } catch {
            // keep scanning
          }
        }, 600);
      }
    } catch {
      setQrError('Camera permission denied. Enter the QR token displayed by your driver.');
    }
  };

  const handleVerifyQr = async (tripId) => {
    setQrError('');
    setVerifyingId(tripId);
    try {
      await verifyTripQr(tripId, qrInputs[tripId] || '');
    } catch (err) {
      setQrError(err.message);
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/20">
          <div className="text-xs font-medium text-indigo-100">Total My Requests</div>
          <div className="text-2xl font-bold mt-1">{myTrips.length}</div>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-sky-500 to-cyan-600 text-white shadow-md shadow-sky-500/20">
          <div className="text-xs font-medium text-sky-100">Active / Assigned Rides</div>
          <div className="text-2xl font-bold mt-1">
            {myTrips.filter((t) => ['assigned', 'in_progress'].includes(t.status)).length}
          </div>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20">
          <div className="text-xs font-medium text-emerald-100">Completed Trips</div>
          <div className="text-2xl font-bold mt-1">
            {myTrips.filter((t) => t.status === 'completed').length}
          </div>
        </div>
      </div>

      {/* SECTION: BOOK CAB (Full Width) */}
      {activeSection === 'book' && (
        <div className="w-full fleet-card rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-sky-600" />
              Create Cab Booking Request
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Submit your Tamil Nadu travel details. Your request will be reviewed by the Approver and dispatched by the SPOC.
            </p>
          </div>

          {submittedCode && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
              Booking <span className="font-mono font-bold">{submittedCode}</span> submitted for approval!
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Travel Date
                </label>
                <input
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  required
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pickup Time
                </label>
                <input
                  type="time"
                  value={travelTime}
                  onChange={(e) => setTravelTime(e.target.value)}
                  required
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pickup Location
                </label>
                <select
                  value={pickupName}
                  onChange={(e) => setPickupName(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-sky-500"
                >
                  {PRESET_LOCATIONS.map((loc) => (
                    <option key={loc.name} value={loc.name}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Destination
                </label>
                <select
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-sky-500"
                >
                  {PRESET_LOCATIONS.map((loc) => (
                    <option key={loc.name} value={loc.name}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Purpose of Travel
              </label>
              <textarea
                rows={2}
                required
                placeholder="e.g. Client visit at Digisailor Thoothukudi, Jayam Towers..."
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Additional Passengers (Other Employees)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={selectedEmpId || otherEmployees[0]?.id || ''}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  disabled={otherEmployees.length === 0}
                  className="flex-1 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
                >
                  {otherEmployees.length === 0 ? (
                    <option value="">No more employees to add</option>
                  ) : (
                    otherEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name} ({emp.department})
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleAddPassenger}
                  disabled={otherEmployees.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              {additionalPassengers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {additionalPassengers.map((pax) => (
                    <span
                      key={pax.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-medium"
                    >
                      {pax.full_name}
                      <button
                        type="button"
                        onClick={() => handleRemovePassenger(pax.id)}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
            >
              {submitting ? <InlineSpinner /> : <Send className="w-3.5 h-3.5" />}
              {submitting ? 'Submitting Booking...' : 'Submit Booking Request'}
            </button>
          </form>
        </div>
      )}

      {/* SECTION: MY BOOKINGS & RIDES (No Map View for Employee) */}
      {activeSection === 'rides' && (
        <div className="fleet-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">My Cab Bookings &amp; Ride Status</h3>
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search trip code, route, cab, or status..."
            />
          </div>

          {qrError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {qrError}
            </div>
          )}

          {pagedTrips.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No matching booking requests found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 w-12">#</th>
                    <th className="px-3 py-3">Trip &amp; Date</th>
                    <th className="px-3 py-3">Route &amp; Purpose</th>
                    <th className="px-3 py-3">Assigned Cab &amp; Driver</th>
                    <th className="px-3 py-3">Status &amp; Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedTrips.map((trip, idx) => {
                    const num = (page - 1) * PAGE_SIZE + idx + 1;
                    const vehicle = vehicles.find((v) => v.id === trip.vehicle_id);
                    const driver = profiles.find((p) => p.id === trip.driver_id);

                    return (
                      <tr key={trip.id} className="hover:bg-sky-50/40 align-top">
                        <td className="px-3 py-3.5 font-mono font-bold text-indigo-700">
                          {num}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-sky-600">{trip.trip_code}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3" />
                            {trip.travel_date} • {trip.travel_time}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 min-w-[240px]">
                          <div className="flex items-center gap-1.5 text-slate-800">
                            <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span>{trip.pickup_location}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-800 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>{trip.destination}</span>
                          </div>
                          {trip.purpose && (
                            <div className="text-[11px] text-slate-500 mt-1">{trip.purpose}</div>
                          )}
                          {trip.additional_passengers?.length > 0 && (
                            <div className="flex items-center gap-1 text-[11px] text-indigo-700 mt-1">
                              <Users className="w-3 h-3 shrink-0" />
                              <span>
                                +{trip.additional_passengers.map((p) => p.full_name).join(', ')}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3.5 min-w-[200px]">
                          {vehicle && driver ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900">
                                <Car className="w-3.5 h-3.5 text-sky-600" />
                                {vehicle.plate_number}
                              </div>
                              <div className="text-[11px] text-slate-500">{vehicle.model}</div>
                              <VehicleAuthBadge authStatus={vehicle.auth_status} />
                              <div className="flex items-center gap-1 text-[11px] text-slate-700 pt-0.5">
                                <User className="w-3 h-3 text-emerald-600" />
                                <span>
                                  {driver.full_name} ({driver.phone})
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Pending assignment</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 min-w-[250px] space-y-2">
                          <TripStatusBadge status={trip.status} />

                          {trip.status === 'declined' && trip.rejection_reason && (
                            <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                              <strong>Reason:</strong> {trip.rejection_reason}
                            </div>
                          )}

                          {trip.status === 'assigned' && (
                            <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                              {trip.qr_verified ? (
                                <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    QR Verified! Waiting for driver to start the journey.
                                  </span>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-sky-800 flex items-center gap-1">
                                      <QrCode className="w-3.5 h-3.5" />
                                      Scan Driver QR
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        scanningTripId === trip.id
                                          ? stopCameraScan()
                                          : startCameraScan(trip.id)
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-sky-700 border border-sky-200 text-[10px] font-medium cursor-pointer"
                                    >
                                      <Camera className="w-3 h-3" />
                                      {scanningTripId === trip.id ? 'Close' : 'Camera'}
                                    </button>
                                  </div>

                                  {scanningTripId === trip.id && (
                                    <video
                                      ref={videoRef}
                                      className="w-full max-h-36 rounded-lg bg-black object-cover"
                                      muted
                                    />
                                  )}

                                  <div className="flex gap-1.5">
                                    <input
                                      type="text"
                                      placeholder="QR token..."
                                      value={qrInputs[trip.id] || ''}
                                      onChange={(e) =>
                                        setQrInputs((prev) => ({
                                          ...prev,
                                          [trip.id]: e.target.value,
                                        }))
                                      }
                                      className="flex-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-mono text-slate-900"
                                    />
                                    <button
                                      type="button"
                                      disabled={verifyingId === trip.id}
                                      onClick={() => handleVerifyQr(trip.id)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      {verifyingId === trip.id && <InlineSpinner />}
                                      Verify
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          )}

                          {trip.status === 'in_progress' && (
                            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                              <Navigation className="w-3.5 h-3.5 text-emerald-600 animate-pulse shrink-0" />
                              <span>Journey Started! (Start KM: {trip.start_km})</span>
                            </div>
                          )}

                          {trip.status === 'completed' && (
                            <div className="text-[11px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5">
                              {trip.distance_km} km • {trip.working_hours}h • Exp: ₹{trip.total_expenses || 0}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            currentPage={page}
            totalItems={myTrips.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
