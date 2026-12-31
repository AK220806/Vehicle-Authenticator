import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  Navigation,
  Radio,
  CheckCircle2,
  MapPin,
  QrCode,
  Upload,
  Users,
  Plus,
  Receipt,
  AlertCircle,
} from 'lucide-react';
import { useFleet } from '../store/fleetStore';
import { TripStatusBadge } from './StatusBadge';
import { SearchBar, Pagination, InlineSpinner } from './TableControls';

const PAGE_SIZE = 5;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export default function DriverDashboard({ activeSection = 'start', setActiveSection }) {
  const {
    currentUser,
    trips,
    vehicles,
    startTrip,
    addOnboardPassenger,
    addTripExpense,
    updateDriverLocation,
    completeTrip,
  } = useFleet();

  const [generatedQrIds, setGeneratedQrIds] = useState({});
  const [startKmInputs, setStartKmInputs] = useState({});
  const [startPhotos, setStartPhotos] = useState({});
  const [endKm, setEndKm] = useState('');
  const [endPhoto, setEndPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // History Search & Pagination
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Onboard passenger & expense forms
  const [newPaxName, setNewPaxName] = useState('');
  const [newPaxEmail, setNewPaxEmail] = useState('');
  const [expType, setExpType] = useState('toll');
  const [expAmount, setExpAmount] = useState('');
  const [expLocation, setExpLocation] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expReceipt, setExpReceipt] = useState('');

  // GPS Simulation / Browser Geo
  const [simulatingTripId, setSimulatingTripId] = useState(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsMsg, setGpsMsg] = useState('');
  const simTimerRef = useRef(null);
  const geoWatchRef = useRef(null);

  const myTrips = trips.filter((t) => t.driver_id === currentUser?.id);
  const assignedTrips = myTrips.filter((t) => t.status === 'assigned');
  const activeTrip = myTrips.find((t) => t.status === 'in_progress');
  const completedTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myTrips
      .filter((t) => t.status === 'completed')
      .filter(
        (t) =>
          !q ||
          t.trip_code?.toLowerCase().includes(q) ||
          t.employee_name?.toLowerCase().includes(q) ||
          t.destination?.toLowerCase().includes(q)
      );
  }, [myTrips, search]);

  const pagedCompleted = completedTrips.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totalEarnings = myTrips
    .filter((t) => t.status === 'completed')
    .reduce((s, t) => s + Number(t.driver_salary || 0), 0);
  const totalKm = myTrips
    .filter((t) => t.status === 'completed')
    .reduce((s, t) => s + Number(t.distance_km || 0), 0);

  useEffect(() => {
    return () => {
      if (simTimerRef.current) clearInterval(simTimerRef.current);
      if (geoWatchRef.current != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!simulatingTripId || !activeTrip || activeTrip.id !== simulatingTripId) {
      if (simTimerRef.current) clearInterval(simTimerRef.current);
      return;
    }
    simTimerRef.current = setInterval(() => {
      const curLat = activeTrip.current_lat ?? activeTrip.pickup_lat;
      const curLng = activeTrip.current_lng ?? activeTrip.pickup_lng;
      const nextLat = curLat + (activeTrip.dest_lat - curLat) * 0.18;
      const nextLng = curLng + (activeTrip.dest_lng - curLng) * 0.18;
      updateDriverLocation(activeTrip.id, nextLat, nextLng, `En route to ${activeTrip.destination}`);
    }, 2500);
    return () => clearInterval(simTimerRef.current);
  }, [simulatingTripId, activeTrip, updateDriverLocation]);

  const toggleBrowserGps = (tripId) => {
    if (gpsActive) {
      if (geoWatchRef.current != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchRef.current);
      }
      setGpsActive(false);
      setGpsMsg('');
      return;
    }
    if (!navigator.geolocation) {
      setGpsMsg('Geolocation is not supported on this device/browser.');
      return;
    }
    setGpsMsg('Requesting mobile location permission...');
    setGpsActive(true);
    geoWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setGpsCoords({ lat, lng });
        setGpsMsg('Live Mobile GPS connected — location streaming to SPOC map.');
        updateDriverLocation(tripId, lat, lng, 'Live Mobile GPS');
      },
      () => {
        setGpsActive(false);
        setGpsMsg('Please turn on Location/GPS in your mobile settings and allow browser permission.');
      },
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  };

  const handleStartTrip = async (trip) => {
    setErrorMsg('');
    setBusy(true);
    const vehicle = vehicles.find((v) => v.id === trip.vehicle_id);
    const startKmVal = startKmInputs[trip.id] ?? vehicle?.odometer_km ?? 10000;
    const photo = startPhotos[trip.id];
    try {
      await startTrip(trip.id, startKmVal, photo);
      setActiveSection?.('onboard');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddPassenger = async (e) => {
    e.preventDefault();
    if (!activeTrip || !newPaxName.trim()) return;
    setErrorMsg('');
    setBusy(true);
    try {
      await addOnboardPassenger(activeTrip.id, newPaxName, newPaxEmail);
      setNewPaxName('');
      setNewPaxEmail('');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!activeTrip) return;
    setErrorMsg('');
    setBusy(true);
    try {
      await addTripExpense(activeTrip.id, {
        type: expType,
        amount: Number(expAmount),
        location: expLocation,
        description: expDesc,
        receipt_photo: expReceipt,
      });
      setExpAmount('');
      setExpLocation('');
      setExpDesc('');
      setExpReceipt('');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteTrip = async (e) => {
    e.preventDefault();
    if (!activeTrip) return;
    setErrorMsg('');
    setBusy(true);
    try {
      if (simulatingTripId === activeTrip.id) setSimulatingTripId(null);
      if (gpsActive) toggleBrowserGps(activeTrip.id);
      await completeTrip(activeTrip.id, endKm, endPhoto);
      setEndKm('');
      setEndPhoto('');
      setActiveSection?.('history');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const previewDistance =
    activeTrip && endKm !== ''
      ? Math.max(0, Number(endKm) - Number(activeTrip.start_km || 0))
      : null;

  return (
    <div className="space-y-6">
      {/* Driver Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-emerald-100 font-medium">Completed Trips</p>
            <p className="text-2xl font-bold mt-1">
              {myTrips.filter((t) => t.status === 'completed').length}
            </p>
          </div>
          <CheckCircle2 className="w-7 h-7 text-emerald-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-sky-100 font-medium">Distance Driven</p>
            <p className="text-2xl font-bold mt-1">{totalKm.toFixed(1)} km</p>
          </div>
          <Navigation className="w-7 h-7 text-sky-100" />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* SECTION 1: START */}
      {activeSection === 'start' && (
        <div className="space-y-4">
          {assignedTrips.length === 0 ? (
            <div className="fleet-card rounded-2xl p-8 text-center text-xs text-slate-500">
              No assigned trips waiting to start.
            </div>
          ) : (
            assignedTrips.map((trip, idx) => {
              const vehicle = vehicles.find((v) => v.id === trip.vehicle_id);
              const defaultStartKm = vehicle?.odometer_km ?? 10000;
              const photoUrl = startPhotos[trip.id];
              const canStart = trip.qr_verified && Boolean(photoUrl);

              return (
                <div
                  key={trip.id}
                  className="fleet-card rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-3 gap-6"
                >
                  {/* Trip Details */}
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">
                        {idx + 1}
                      </span>
                      <span className="font-mono font-semibold text-sky-600">{trip.trip_code}</span>
                      <TripStatusBadge status={trip.status} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{trip.employee_name}</h3>
                    <div className="text-slate-700 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div>
                        <strong>Date/Time:</strong> {trip.travel_date} at {trip.travel_time}
                      </div>
                      <div>
                        <strong>Pickup:</strong> {trip.pickup_location}
                      </div>
                      <div>
                        <strong>Drop-off:</strong> {trip.destination}
                      </div>
                      <div>
                        <strong>Cab:</strong> <span className="font-mono">{trip.vehicle_plate}</span>
                      </div>
                    </div>
                    {trip.additional_passengers?.length > 0 && (
                      <div className="text-indigo-700">
                        <strong>Additional Passengers:</strong>{' '}
                        {trip.additional_passengers.map((p) => p.full_name).join(', ')}
                      </div>
                    )}
                  </div>

                  {/* Trip QR Code Generator */}
                  <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-sky-600" />
                      Trip QR Code Generator
                    </div>

                    {trip.qr_token && (generatedQrIds[trip.id] ?? true) && (
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(trip.qr_token)}`}
                        alt="Trip QR Code"
                        className="w-36 h-36 rounded-xl bg-white p-2 border border-slate-200 shadow-sm"
                      />
                    )}

                    <div className="font-mono text-[11px] px-2.5 py-1 rounded bg-white border border-slate-200 text-sky-700 select-all">
                      {trip.qr_token}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setGeneratedQrIds((prev) => ({
                          ...prev,
                          [trip.id]: !(prev[trip.id] ?? true),
                        }))
                      }
                      className="text-[11px] px-3 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 cursor-pointer"
                    >
                      {(generatedQrIds[trip.id] ?? true) ? 'Refresh QR Display' : 'Generate Trip QR'}
                    </button>

                    {trip.qr_verified ? (
                      <div className="w-full p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Confirmed: Employee has arrived and scanned the QR code!</span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-amber-700 text-center">
                        Show this QR code to the employee to confirm arrival.
                      </span>
                    )}
                  </div>

                  {/* Starting KM + Odometer Photo */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Starting KM
                      </label>
                      <input
                        type="number"
                        value={startKmInputs[trip.id] ?? defaultStartKm}
                        onChange={(e) =>
                          setStartKmInputs((prev) => ({ ...prev, [trip.id]: e.target.value }))
                        }
                        className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Starting Odometer Photo (Required)
                      </label>
                      <label className="flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:border-sky-500 cursor-pointer">
                        <Upload className="w-4 h-4 text-sky-600" />
                        <span>{photoUrl ? 'Odometer Photo Attached ✓' : 'Upload Odometer Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const dataUrl = await readFileAsDataUrl(f);
                              setStartPhotos((prev) => ({ ...prev, [trip.id]: dataUrl }));
                            }
                          }}
                        />
                      </label>
                      {photoUrl && (
                        <img
                          src={photoUrl}
                          alt="Start odometer"
                          className="mt-2 h-16 rounded-lg border border-slate-200 object-cover"
                        />
                      )}
                    </div>

                    <button
                      onClick={() => handleStartTrip(trip)}
                      disabled={!canStart || busy}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {busy ? <InlineSpinner /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      {trip.qr_verified ? 'Start Trip' : 'Awaiting QR Verification'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SECTION 2: ONBOARD */}
      {activeSection === 'onboard' && (
        <div className="space-y-4">
          {!activeTrip ? (
            <div className="fleet-card rounded-2xl p-8 text-center text-xs text-slate-500">
              No active trip in progress. Start an assigned trip first.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="fleet-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-semibold text-emerald-600">
                      {activeTrip.trip_code}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">Onboard Trip Management</h3>
                  </div>
                  <TripStatusBadge status={activeTrip.status} />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                  <div>
                    <strong>Pickup:</strong> {activeTrip.pickup_location}
                  </div>
                  <div>
                    <strong>Drop-off:</strong> {activeTrip.destination}
                  </div>
                  <div>
                    <strong>Starting KM:</strong>{' '}
                    <span className="font-mono font-semibold text-sky-700">{activeTrip.start_km} km</span>
                  </div>
                </div>

                {/* Mobile Location / GPS Prompt */}
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-200 space-y-2">
                  <div className="text-xs font-semibold text-sky-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-sky-600" />
                    Turn on your Mobile Location / GPS to show live tracking on SPOC map
                  </div>
                  {gpsMsg && (
                    <div className="text-[11px] text-slate-700 font-medium">
                      {gpsMsg}{' '}
                      {gpsCoords && (
                        <span className="font-mono text-emerald-700">
                          ({gpsCoords.lat.toFixed(4)}, {gpsCoords.lng.toFixed(4)})
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => toggleBrowserGps(activeTrip.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        gpsActive
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'bg-white text-sky-700 border border-sky-300 hover:bg-sky-50'
                      }`}
                    >
                      <MapPin className="w-4 h-4" />
                      {gpsActive ? 'Mobile GPS Active (Tap to Stop)' : 'Turn On Mobile Location'}
                    </button>
                    <button
                      onClick={() =>
                        setSimulatingTripId((prev) => (prev === activeTrip.id ? null : activeTrip.id))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        simulatingTripId === activeTrip.id
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50'
                      }`}
                    >
                      <Radio className="w-4 h-4" />
                      {simulatingTripId === activeTrip.id
                        ? 'Route Simulation Active...'
                        : 'Simulate Route GPS'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-600" />
                    Passengers Onboard
                  </h4>
                  <ul className="text-xs text-slate-700 space-y-1">
                    <li className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                      {activeTrip.employee_name} <span className="text-sky-600">(Primary)</span>
                    </li>
                    {(activeTrip.additional_passengers || []).map((p, idx) => (
                      <li
                        key={p.id || idx}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                      >
                        {p.full_name} {p.email ? `(${p.email})` : ''}
                      </li>
                    ))}
                  </ul>

                  <form onSubmit={handleAddPassenger} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add passenger name"
                      value={newPaxName}
                      onChange={(e) => setNewPaxName(e.target.value)}
                      required
                      className="flex-1 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="email"
                      placeholder="Email (optional)"
                      value={newPaxEmail}
                      onChange={(e) => setNewPaxEmail(e.target.value)}
                      className="flex-1 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </form>
                </div>
              </div>

              <div className="fleet-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-amber-600" />
                    Toll &amp; Trip Expenses
                  </h4>
                  <span className="text-sm font-mono font-bold text-amber-700">
                    Total: ₹{Number(activeTrip.total_expenses || 0).toFixed(2)}
                  </span>
                </div>

                <form onSubmit={handleAddExpense} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={expType}
                      onChange={(e) => setExpType(e.target.value)}
                      className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="toll">Toll Expense</option>
                      <option value="other">Other Trip Expense</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Amount (₹)"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      required
                      min="1"
                      className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                    />
                  </div>

                  {expType === 'toll' ? (
                    <input
                      type="text"
                      placeholder="Toll Plaza Location (required)"
                      value={expLocation}
                      onChange={(e) => setExpLocation(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  ) : (
                    <input
                      type="text"
                      placeholder="Expense Description"
                      value={expDesc}
                      onChange={(e) => setExpDesc(e.target.value)}
                      required
                      className="w-full rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  )}

                  <label className="flex items-center justify-center gap-2 w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 hover:border-amber-500 cursor-pointer">
                    <Upload className="w-4 h-4 text-amber-600" />
                    <span>
                      {expReceipt
                        ? 'Receipt Photo Attached ✓'
                        : expType === 'toll'
                        ? 'Upload Toll Receipt Photo (Required)'
                        : 'Upload Receipt Photo (Optional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setExpReceipt(await readFileAsDataUrl(f));
                      }}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white font-semibold text-xs cursor-pointer"
                  >
                    Add Expense
                  </button>
                </form>

                <div className="space-y-2 max-h-48 overflow-y-auto pt-2 border-t border-slate-200">
                  {(activeTrip.expenses || []).map((exp, idx) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div>
                        <span className="font-mono text-[10px] font-bold text-slate-500 mr-2">
                          #{idx + 1}
                        </span>
                        <span className="uppercase font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 mr-2">
                          {exp.type}
                        </span>
                        <span className="text-slate-700">{exp.location || exp.description}</span>
                      </div>
                      <span className="font-mono font-semibold text-amber-700">₹{exp.amount}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: END */}
      {activeSection === 'end' && (
        <div className="space-y-4">
          {!activeTrip ? (
            <div className="fleet-card rounded-2xl p-8 text-center text-xs text-slate-500">
              No active trip to complete.
            </div>
          ) : (
            <form
              onSubmit={handleCompleteTrip}
              className="max-w-xl fleet-card rounded-2xl p-6 space-y-4"
            >
              <div>
                <span className="font-mono text-xs font-semibold text-rose-600">
                  {activeTrip.trip_code}
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Complete Trip &amp; Submit Ending Odometer
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500">Starting KM:</span>
                  <div className="font-mono font-semibold text-sky-700">{activeTrip.start_km} km</div>
                </div>
                <div>
                  <span className="text-slate-500">Total Expenses:</span>
                  <div className="font-mono font-semibold text-amber-700">
                    ₹{Number(activeTrip.total_expenses || 0).toFixed(2)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ending KM (Required)
                </label>
                <input
                  type="number"
                  required
                  min={activeTrip.start_km || 0}
                  placeholder={`>= ${activeTrip.start_km}`}
                  value={endKm}
                  onChange={(e) => setEndKm(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
                />
                {previewDistance != null && (
                  <p className="text-xs text-emerald-600 font-mono mt-1 font-semibold">
                    Calculated Total Distance: {previewDistance.toFixed(1)} km
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ending Odometer Photo (Required)
                </label>
                <label className="flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-600 hover:border-rose-500 cursor-pointer">
                  <Upload className="w-4 h-4 text-rose-500" />
                  <span>{endPhoto ? 'Ending Odometer Photo Attached ✓' : 'Upload Ending Odometer Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setEndPhoto(await readFileAsDataUrl(f));
                    }}
                  />
                </label>
                {endPhoto && (
                  <img
                    src={endPhoto}
                    alt="End odometer"
                    className="mt-2 h-20 rounded-lg border border-slate-200 object-cover"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? <InlineSpinner /> : <Square className="w-3.5 h-3.5 fill-current" />}
                Complete Trip &amp; Generate Report
              </button>
            </form>
          )}
        </div>
      )}

      {/* SECTION 4: COMPLETED TRIPS HISTORY */}
      {activeSection === 'history' && (
        <div className="fleet-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">My Completed Trips</h3>
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search trip code, employee, or destination..."
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Trip</th>
                  <th className="px-3 py-2.5">Employee &amp; Route</th>
                  <th className="px-3 py-2.5">KM (Start → End)</th>
                  <th className="px-3 py-2.5">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedCompleted.map((t, idx) => (
                  <tr key={t.id} className="hover:bg-sky-50/40">
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-500">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-sky-600">{t.trip_code}</td>
                    <td className="px-3 py-2.5 text-slate-700">
                      <div className="font-semibold text-slate-900">{t.employee_name}</div>
                      {t.pickup_location} → {t.destination}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-800">
                      {t.start_km} → {t.end_km} ({t.distance_km} km)
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600">{t.working_hours}h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={page}
            totalItems={completedTrips.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
