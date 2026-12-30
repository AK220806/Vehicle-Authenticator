import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Car,
  Users,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useFleet } from '../store/fleetStore';
import { TripStatusBadge, VehicleAuthBadge } from './StatusBadge';
import { SearchBar, Pagination, InlineSpinner } from './TableControls';

const PAGE_SIZE = 5;

export default function AdminDashboard({ activeSection = 'cabs' }) {
  const {
    vehicles,
    profiles,
    trips,
    emailNotifications,
    addCab,
    updateCab,
    deleteCab,
    addDriver,
    deleteDriver,
    resetDemoData,
  } = useFleet();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const drivers = profiles.filter((p) => p.role === 'driver');

  const [newCab, setNewCab] = useState({
    plate_number: '',
    model: '',
    vehicle_type: 'Sedan',
    odometer_km: 12000,
    assigned_driver_id: '',
  });

  const [newDriver, setNewDriver] = useState({
    full_name: '',
    email: '',
    phone: '',
    license_number: '',
    rate_per_km: 13,
    rate_per_hour: 170,
  });

  const totalPayroll = trips
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + Number(t.driver_salary || 0), 0);

  const totalKm = trips.reduce((sum, t) => sum + Number(t.distance_km || 0), 0);

  const q = search.trim().toLowerCase();

  const filteredCabs = useMemo(
    () =>
      vehicles.filter(
        (v) =>
          !q ||
          v.plate_number?.toLowerCase().includes(q) ||
          v.model?.toLowerCase().includes(q) ||
          v.current_location_name?.toLowerCase().includes(q)
      ),
    [vehicles, q]
  );

  const filteredDrivers = useMemo(
    () =>
      drivers.filter(
        (d) =>
          !q ||
          d.full_name?.toLowerCase().includes(q) ||
          d.email?.toLowerCase().includes(q) ||
          d.license_number?.toLowerCase().includes(q)
      ),
    [drivers, q]
  );

  const filteredTrips = useMemo(
    () =>
      trips.filter(
        (t) =>
          !q ||
          t.trip_code?.toLowerCase().includes(q) ||
          t.employee_name?.toLowerCase().includes(q) ||
          t.driver_name?.toLowerCase().includes(q) ||
          t.vehicle_plate?.toLowerCase().includes(q)
      ),
    [trips, q]
  );

  const filteredEmails = useMemo(
    () =>
      emailNotifications.filter(
        (m) =>
          !q ||
          m.recipient_email?.toLowerCase().includes(q) ||
          m.subject?.toLowerCase().includes(q) ||
          m.event_type?.toLowerCase().includes(q)
      ),
    [emailNotifications, q]
  );

  const handleAddCab = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await addCab({ ...newCab, assigned_driver_id: newCab.assigned_driver_id || drivers[0]?.id });
      setNewCab({ plate_number: '', model: '', vehicle_type: 'Sedan', odometer_km: 12000, assigned_driver_id: '' });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleChangeCabDriver = async (cabId, driverId) => {
    setErrorMsg('');
    try {
      await updateCab(cabId, { assigned_driver_id: driverId });
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleToggleAuth = async (cab) => {
    setErrorMsg('');
    try {
      await updateCab(cab.id, { auth_status: cab.auth_status === 'verified' ? 'revoked' : 'verified' });
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteCab = async (cabId) => {
    setErrorMsg('');
    try {
      await deleteCab(cabId);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddDriver = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await addDriver(newDriver);
      setNewDriver({ full_name: '', email: '', phone: '', license_number: '', rate_per_km: 13, rate_per_hour: 170 });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDriver = async (driverId) => {
    setErrorMsg('');
    try {
      await deleteDriver(driverId);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-emerald-100 font-medium">Authenticated Cabs</p>
            <p className="text-2xl font-bold mt-1">
              {vehicles.filter((v) => v.auth_status === 'verified').length} / {vehicles.length}
            </p>
          </div>
          <ShieldCheck className="w-7 h-7 text-emerald-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-sky-100 font-medium">Registered Drivers</p>
            <p className="text-2xl font-bold mt-1">{drivers.length}</p>
          </div>
          <Users className="w-7 h-7 text-sky-100" />
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20 flex items-center justify-between">
          <div>
            <p className="text-xs text-indigo-100 font-medium">Total Distance</p>
            <p className="text-2xl font-bold mt-1">{totalKm.toFixed(1)} km</p>
          </div>
          <Car className="w-7 h-7 text-indigo-100" />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search + Reset Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search cabs, drivers, trips, or emails..."
        />
        <button
          onClick={resetDemoData}
          className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs cursor-pointer"
        >
          Reset TN Seed Data
        </button>
      </div>

      {/* SECTION: CABS & DRIVER MAPPING */}
      {activeSection === 'cabs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 fleet-card rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Cab Fleet &amp; Mapped Drivers</h3>
              <p className="text-xs text-slate-500">
                Each cab is mapped to a driver. SPOC cab selection auto-assigns the mapped driver.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">S.No</th>
                    <th className="px-3 py-2.5">Cab</th>
                    <th className="px-3 py-2.5">Mapped Driver</th>
                    <th className="px-3 py-2.5">Auth</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCabs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((v, idx) => (
                    <tr key={v.id} className="hover:bg-sky-50/40">
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-500">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-bold text-slate-900">{v.plate_number}</div>
                        <div className="text-slate-500">
                          {v.model} • {v.odometer_km} km
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={v.assigned_driver_id || ''}
                          onChange={(e) => handleChangeCabDriver(v.id, e.target.value)}
                          className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          <option value="">-- Unassigned --</option>
                          {drivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} ({d.phone})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <button onClick={() => handleToggleAuth(v)} className="cursor-pointer">
                          <VehicleAuthBadge authStatus={v.auth_status} />
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          onClick={() => handleDeleteCab(v.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={page}
              totalItems={filteredCabs.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>

          <form onSubmit={handleAddCab} className="fleet-card rounded-2xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-600" />
              Add Cab &amp; Map Driver
            </h3>
            <input
              type="text"
              placeholder="Plate Number (e.g. TN-01-LX-5501)"
              value={newCab.plate_number}
              onChange={(e) => setNewCab({ ...newCab, plate_number: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              required
            />
            <input
              type="text"
              placeholder="Model (e.g. Kia Carens)"
              value={newCab.model}
              onChange={(e) => setNewCab({ ...newCab, model: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              required
            />
            <select
              value={newCab.assigned_driver_id || drivers[0]?.id || ''}
              onChange={(e) => setNewCab({ ...newCab, assigned_driver_id: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              required
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  Map Driver: {d.full_name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newCab.vehicle_type}
                onChange={(e) => setNewCab({ ...newCab, vehicle_type: e.target.value })}
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              >
                <option value="Sedan">Sedan</option>
                <option value="SUV">SUV</option>
                <option value="EV Crossover">EV Crossover</option>
              </select>
              <input
                type="number"
                placeholder="Odometer KM"
                value={newCab.odometer_km}
                onChange={(e) => setNewCab({ ...newCab, odometer_km: e.target.value })}
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy && <InlineSpinner />}
              Add Cab &amp; Map Driver
            </button>
          </form>
        </div>
      )}

      {/* SECTION: DRIVERS */}
      {activeSection === 'drivers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 fleet-card rounded-2xl p-5 space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">S.No</th>
                    <th className="px-3 py-2.5">Driver</th>
                    <th className="px-3 py-2.5">License</th>
                    <th className="px-3 py-2.5">Rates</th>
                    <th className="px-3 py-2.5">Assigned Cab</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredDrivers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((d, idx) => {
                    const mappedCab = vehicles.find((v) => v.assigned_driver_id === d.id);
                    return (
                      <tr key={d.id} className="hover:bg-sky-50/40">
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-500">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{d.full_name}</div>
                          <div className="text-slate-500">{d.email}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">{d.license_number}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">
                          ₹{d.rate_per_km}/km • ₹{d.rate_per_hour}/hr
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-sky-700">
                          {mappedCab ? mappedCab.plate_number : 'Unmapped'}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            onClick={() => handleDeleteDriver(d.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={page}
              totalItems={filteredDrivers.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>

          <form onSubmit={handleAddDriver} className="fleet-card rounded-2xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-600" />
              Add Driver
            </h3>
            <input
              type="text"
              placeholder="Full Name"
              value={newDriver.full_name}
              onChange={(e) => setNewDriver({ ...newDriver, full_name: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              required
            />
            <input
              type="email"
              placeholder="Email Address"
              value={newDriver.email}
              onChange={(e) => setNewDriver({ ...newDriver, email: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              required
            />
            <input
              type="text"
              placeholder="Phone"
              value={newDriver.phone}
              onChange={(e) => setNewDriver({ ...newDriver, phone: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
            />
            <input
              type="text"
              placeholder="License (e.g. TN-01-2023...)"
              value={newDriver.license_number}
              onChange={(e) => setNewDriver({ ...newDriver, license_number: e.target.value })}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="₹/km"
                value={newDriver.rate_per_km}
                onChange={(e) => setNewDriver({ ...newDriver, rate_per_km: e.target.value })}
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="number"
                placeholder="₹/hr"
                value={newDriver.rate_per_hour}
                onChange={(e) => setNewDriver({ ...newDriver, rate_per_hour: e.target.value })}
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy && <InlineSpinner />}
              Create Driver
            </button>
          </form>
        </div>
      )}

      {/* SECTION: TRIP REPORTS */}
      {activeSection === 'reports' && (
        <div className="fleet-card rounded-2xl p-5 space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gradient-to-r from-slate-50 to-sky-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5">S.No</th>
                  <th className="px-3 py-2.5">Trip Code</th>
                  <th className="px-3 py-2.5">Employee &amp; Route</th>
                  <th className="px-3 py-2.5">Cab &amp; Driver</th>
                  <th className="px-3 py-2.5">Odometer (Start → End)</th>
                  <th className="px-3 py-2.5">Distance / Expenses</th>
                  <th className="px-3 py-2.5">Salary</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTrips.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((t, idx) => (
                  <tr key={t.id} className="hover:bg-sky-50/40">
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-500">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-sky-600">{t.trip_code}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">{t.employee_name}</div>
                      <div className="text-slate-500">
                        {t.pickup_location} → {t.destination}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-mono text-slate-800">{t.vehicle_plate || '—'}</div>
                      <div className="text-slate-500">{t.driver_name || '—'}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">
                      {t.start_km != null ? `${t.start_km} → ${t.end_km ?? '...'}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      <div>{Number(t.distance_km || 0).toFixed(1)} km</div>
                      <div className="text-amber-700">Exp: ₹{Number(t.total_expenses || 0).toFixed(2)}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-emerald-600">
                      ₹{Number(t.driver_salary || 0).toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5">
                      <TripStatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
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

      {/* SECTION: EMAIL NOTIFICATIONS */}
      {activeSection === 'emails' && (
        <div className="fleet-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            Automated Email Notification Log ({filteredEmails.length})
          </h3>
          {filteredEmails.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No email notifications dispatched yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredEmails.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((mail, idx) => (
                <div
                  key={mail.id}
                  className="p-3.5 rounded-xl bg-gradient-to-r from-slate-50 to-sky-50/40 border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      <span className="font-mono text-sky-600 mr-2">
                        #{(page - 1) * PAGE_SIZE + idx + 1}
                      </span>
                      {mail.subject}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {mail.event_type} • {mail.delivery_status}
                    </span>
                  </div>
                  <div className="text-slate-500">To: {mail.recipient_email}</div>
                  <div className="text-slate-700">{mail.body}</div>
                </div>
              ))}
            </div>
          )}
          <Pagination
            currentPage={page}
            totalItems={filteredEmails.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
