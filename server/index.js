import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { getDb, saveDb, resetDb, sanitizeProfile } from './db.js';
import { hashPassword, verifyPassword, signToken, requireAuth } from './auth.js';
import { sendEmailNotification } from './mailer.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '15mb' }));

function haversineKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseTimeMinutes(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isOverlappingTrip(tripA, tripB) {
  if (!tripA.travel_date || !tripB.travel_date) return false;
  if (tripA.travel_date !== tripB.travel_date) return false;
  const diff = Math.abs(parseTimeMinutes(tripA.travel_time) - parseTimeMinutes(tripB.travel_time));
  return diff < 120; // 2-hour overlap window
}

function isCabUnavailableForTrip(db, cabId, targetTrip) {
  const cab = db.vehicles.find((v) => v.id === cabId);
  if (!cab) return 'Cab not found';
  if (cab.auth_status !== 'verified') return 'Cab is not authenticated/verified';
  if (cab.status === 'maintenance') return 'Cab is under maintenance';
  if (!cab.assigned_driver_id) return 'Cab has no driver mapped by Admin';

  const conflicting = db.trips.find(
    (t) =>
      t.id !== targetTrip.id &&
      t.vehicle_id === cabId &&
      ['assigned', 'in_progress'].includes(t.status) &&
      (t.status === 'in_progress' || isOverlappingTrip(t, targetTrip))
  );
  if (conflicting) {
    return `Cab is already booked for overlapping trip ${conflicting.trip_code} (${conflicting.travel_date} ${conflicting.travel_time})`;
  }
  return null;
}

// 1. Authentication
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const db = getDb();
  const user = db.profiles.find((p) => p.email.toLowerCase() === String(email).trim().toLowerCase());
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = signToken({ id: user.id, email: user.email, role: user.role, full_name: user.full_name });
  res.json({ token, user: sanitizeProfile(user) });
});

app.get('/api/auth/me', requireAuth(), (req, res) => {
  const db = getDb();
  const user = db.profiles.find((p) => p.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: sanitizeProfile(user) });
});

// 2. Full State Endpoint (authenticated)
app.get('/api/state', requireAuth(), (req, res) => {
  const db = getDb();
  res.json({
    profiles: db.profiles.map(sanitizeProfile),
    vehicles: db.vehicles,
    trips: db.trips,
    email_notifications: db.email_notifications.slice(0, 50),
  });
});

// 3. Employee: Create Booking Request
app.post('/api/bookings', requireAuth(['employee', 'admin']), (req, res) => {
  const db = getDb();
  const {
    travel_date,
    travel_time,
    pickup_location,
    pickup_lat,
    pickup_lng,
    destination,
    dest_lat,
    dest_lng,
    purpose,
    additional_passengers = [],
  } = req.body || {};

  if (!travel_date || !travel_time || !pickup_location || !destination || !purpose) {
    return res.status(400).json({ error: 'All booking fields (date, time, pickup, destination, purpose) are required' });
  }

  const emp = db.profiles.find((p) => p.id === req.user.id);
  const newTrip = {
    id: `trip-${Date.now()}`,
    trip_code: `TRP-2026-${Math.floor(100 + Math.random() * 900)}`,
    employee_id: emp.id,
    employee_name: emp.full_name,
    employee_email: emp.email,
    additional_passengers,
    travel_date,
    travel_time,
    pickup_location,
    pickup_lat: Number(pickup_lat ?? 12.9896),
    pickup_lng: Number(pickup_lng ?? 80.2485),
    destination,
    dest_lat: Number(dest_lat ?? 12.9941),
    dest_lng: Number(dest_lng ?? 80.1709),
    purpose,
    approver_id: null,
    approved_at: null,
    rejection_reason: null,
    spoc_id: null,
    driver_id: null,
    driver_name: null,
    vehicle_id: null,
    vehicle_plate: null,
    qr_token: null,
    qr_verified: false,
    qr_verified_at: null,
    status: 'requested',
    start_km: null,
    start_odo_photo: null,
    end_km: null,
    end_odo_photo: null,
    distance_km: 0,
    start_time: null,
    end_time: null,
    working_hours: 0,
    driver_salary: 0,
    expenses: [],
    total_expenses: 0,
    current_lat: Number(pickup_lat ?? 12.9896),
    current_lng: Number(pickup_lng ?? 80.2485),
    route_history: [],
    requested_time: new Date().toISOString(),
  };

  db.trips.unshift(newTrip);
  saveDb(db);
  res.status(201).json({ trip: newTrip });
});

// 4. Approver: Approve Request -> Forward to SPOC + Email
app.post('/api/bookings/:id/approve', requireAuth(['approver', 'admin']), async (req, res) => {
  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  if (trip.status !== 'requested') return res.status(400).json({ error: 'Booking is not pending approval' });

  trip.status = 'approved';
  trip.approver_id = req.user.id;
  trip.approved_at = new Date().toISOString();
  trip.rejection_reason = null;

  await sendEmailNotification(db, {
    tripId: trip.id,
    to: trip.employee_email,
    eventType: 'BOOKING_APPROVED',
    subject: `[LogixTrack] Booking ${trip.trip_code} Approved`,
    body: `Hello ${trip.employee_name}, your cab request (${trip.pickup_location} -> ${trip.destination} on ${trip.travel_date} at ${trip.travel_time}) has been approved and forwarded to the Fleet SPOC for cab assignment.`,
  });

  saveDb(db);
  res.json({ trip });
});

// 5. Approver: Decline Request (reason required) + Email
app.post('/api/bookings/:id/decline', requireAuth(['approver', 'admin']), async (req, res) => {
  const db = getDb();
  const { rejection_reason } = req.body || {};
  if (!rejection_reason || !String(rejection_reason).trim()) {
    return res.status(400).json({ error: 'Rejection reason is required' });
  }
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  if (trip.status !== 'requested') return res.status(400).json({ error: 'Booking is not pending approval' });

  trip.status = 'declined';
  trip.approver_id = req.user.id;
  trip.rejection_reason = String(rejection_reason).trim();

  await sendEmailNotification(db, {
    tripId: trip.id,
    to: trip.employee_email,
    eventType: 'BOOKING_DECLINED',
    subject: `[LogixTrack] Booking ${trip.trip_code} Declined`,
    body: `Hello ${trip.employee_name}, your cab request (${trip.trip_code}) was declined. Reason: ${trip.rejection_reason}`,
  });

  saveDb(db);
  res.json({ trip });
});

// 6. SPOC: Select Cab -> Auto-assign mapped Driver + Generate QR + Email
app.post('/api/bookings/:id/assign-cab', requireAuth(['spoc', 'admin']), async (req, res) => {
  const db = getDb();
  const { vehicle_id } = req.body || {};
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  if (trip.status !== 'approved') return res.status(400).json({ error: 'Booking must be approved before SPOC assignment' });

  const conflictError = isCabUnavailableForTrip(db, vehicle_id, trip);
  if (conflictError) return res.status(400).json({ error: conflictError });

  const cab = db.vehicles.find((v) => v.id === vehicle_id);
  const driver = db.profiles.find((p) => p.id === cab.assigned_driver_id && p.role === 'driver');
  if (!driver) return res.status(400).json({ error: 'Mapped driver not found for selected cab' });

  const qrToken = `QR-${trip.trip_code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  trip.spoc_id = req.user.id;
  trip.vehicle_id = cab.id;
  trip.vehicle_plate = cab.plate_number;
  trip.driver_id = driver.id;
  trip.driver_name = driver.full_name;
  trip.qr_token = qrToken;
  trip.qr_verified = false;
  trip.status = 'assigned';

  await sendEmailNotification(db, {
    tripId: trip.id,
    to: trip.employee_email,
    eventType: 'CAB_ASSIGNED',
    subject: `[LogixTrack] Cab Assigned for ${trip.trip_code}`,
    body: `Hello ${trip.employee_name}, Cab ${cab.plate_number} (${cab.model}) with Driver ${driver.full_name} (${driver.phone}) has been assigned for ${trip.travel_date} at ${trip.travel_time}. Scan the driver's QR code when boarding.`,
  });

  saveDb(db);
  res.json({ trip });
});

// 7. Employee: Scan/Verify Driver's QR Code
app.post('/api/bookings/:id/verify-qr', requireAuth(['employee', 'admin']), (req, res) => {
  const db = getDb();
  const { qr_token } = req.body || {};
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  if (trip.status !== 'assigned') return res.status(400).json({ error: 'Trip is not in assigned state' });
  if (!qr_token || String(qr_token).trim() !== trip.qr_token) {
    return res.status(400).json({ error: 'Invalid QR code. Please scan the QR code displayed by your assigned driver.' });
  }

  trip.qr_verified = true;
  trip.qr_verified_at = new Date().toISOString();
  saveDb(db);
  res.json({ trip });
});

// 8. Driver START: Submit Starting KM + Odometer Photo (requires QR verified)
app.post('/api/bookings/:id/start', requireAuth(['driver', 'admin']), (req, res) => {
  const db = getDb();
  const { start_km, start_odo_photo } = req.body || {};
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  if (trip.status !== 'assigned') return res.status(400).json({ error: 'Trip cannot be started' });
  if (!trip.qr_verified) {
    return res.status(400).json({ error: 'Employee must scan and verify the trip QR code before starting.' });
  }
  if (start_km == null || start_km === '' || !start_odo_photo) {
    return res.status(400).json({ error: 'Starting KM and odometer photo are required.' });
  }

  const now = new Date().toISOString();
  const numericStartKm = Number(start_km);

  trip.status = 'in_progress';
  trip.start_km = numericStartKm;
  trip.start_odo_photo = start_odo_photo;
  trip.start_time = now;
  trip.current_lat = trip.pickup_lat;
  trip.current_lng = trip.pickup_lng;
  trip.route_history = [{ lat: trip.pickup_lat, lng: trip.pickup_lng, ts: now }];

  const cab = db.vehicles.find((v) => v.id === trip.vehicle_id);
  if (cab) {
    cab.status = 'on_trip';
    cab.odometer_km = numericStartKm;
    cab.current_lat = trip.pickup_lat;
    cab.current_lng = trip.pickup_lng;
    cab.current_location_name = trip.pickup_location;
    cab.last_ping_at = now;
  }

  const drv = db.profiles.find((p) => p.id === trip.driver_id);
  if (drv) drv.is_available = false;

  saveDb(db);
  res.json({ trip });
});

// 9. Driver ONBOARD: Add Passenger
app.post('/api/bookings/:id/passengers', requireAuth(['driver', 'admin']), (req, res) => {
  const db = getDb();
  const { full_name, email } = req.body || {};
  if (!full_name) return res.status(400).json({ error: 'Passenger name is required' });
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });

  trip.additional_passengers = trip.additional_passengers || [];
  trip.additional_passengers.push({
    id: `pax-${Date.now()}`,
    full_name: String(full_name).trim(),
    email: email ? String(email).trim() : '',
    added_onboard: true,
  });

  saveDb(db);
  res.json({ trip });
});

// 10. Driver ONBOARD: Add Toll / Other Expense
app.post('/api/bookings/:id/expenses', requireAuth(['driver', 'admin']), (req, res) => {
  const db = getDb();
  const { type, amount, location, description, receipt_photo } = req.body || {};
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'Valid expense amount is required' });
  if (type === 'toll' && (!location || !receipt_photo)) {
    return res.status(400).json({ error: 'Toll location and receipt photo are required for toll expenses' });
  }

  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });

  trip.expenses = trip.expenses || [];
  trip.expenses.push({
    id: `exp-${Date.now()}`,
    type: type || 'other',
    amount: Number(amount),
    location: location || '',
    description: description || (type === 'toll' ? 'Highway Toll' : 'Trip Expense'),
    receipt_photo: receipt_photo || null,
    recorded_at: new Date().toISOString(),
  });
  trip.total_expenses = Math.round(trip.expenses.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;

  saveDb(db);
  res.json({ trip });
});

// 11. Driver ONBOARD: Live GPS Location Ping
app.post('/api/bookings/:id/location', requireAuth(['driver', 'admin']), (req, res) => {
  const db = getDb();
  const { lat, lng, location_name } = req.body || {};
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip || trip.status !== 'in_progress') return res.status(400).json({ error: 'Trip is not active' });

  const now = new Date().toISOString();
  const deltaKm = haversineKm(trip.current_lat, trip.current_lng, Number(lat), Number(lng));
  trip.current_lat = Number(lat);
  trip.current_lng = Number(lng);
  trip.distance_km = Math.round(((trip.distance_km || 0) + deltaKm) * 100) / 100;
  trip.working_hours = trip.start_time
    ? Math.max(0.01, Math.round(((Date.now() - new Date(trip.start_time).getTime()) / 3600000) * 100) / 100)
    : 0;
  trip.route_history = [...(trip.route_history || []), { lat: Number(lat), lng: Number(lng), ts: now }];

  const cab = db.vehicles.find((v) => v.id === trip.vehicle_id);
  if (cab) {
    cab.current_lat = Number(lat);
    cab.current_lng = Number(lng);
    cab.current_location_name = location_name || `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`;
    cab.last_ping_at = now;
  }

  saveDb(db);
  res.json({ trip });
});

// 12. Driver END: Submit Ending KM + Photo -> Calculate Distance & Complete Trip + Email
app.post('/api/bookings/:id/complete', requireAuth(['driver', 'admin']), async (req, res) => {
  const db = getDb();
  const { end_km, end_odo_photo } = req.body || {};
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  if (trip.status !== 'in_progress') return res.status(400).json({ error: 'Trip must be in progress to complete' });
  if (end_km == null || end_km === '' || !end_odo_photo) {
    return res.status(400).json({ error: 'Ending KM and ending odometer photo are required.' });
  }

  const numericEndKm = Number(end_km);
  if (numericEndKm < Number(trip.start_km || 0)) {
    return res.status(400).json({ error: 'Ending KM cannot be less than Starting KM.' });
  }

  const now = new Date().toISOString();
  const distanceKm = Math.round((numericEndKm - Number(trip.start_km || 0)) * 100) / 100;
  const startMs = trip.start_time ? new Date(trip.start_time).getTime() : Date.now() - 1800000;
  const workingHours = Math.max(0.25, Math.round(((Date.now() - startMs) / 3600000) * 100) / 100);

  const drv = db.profiles.find((p) => p.id === trip.driver_id);
  const salary = Math.round((distanceKm * Number(drv?.rate_per_km ?? 12) + workingHours * Number(drv?.rate_per_hour ?? 160)) * 100) / 100;

  trip.status = 'completed';
  trip.end_km = numericEndKm;
  trip.end_odo_photo = end_odo_photo;
  trip.end_time = now;
  trip.distance_km = distanceKm;
  trip.working_hours = workingHours;
  trip.driver_salary = salary;
  trip.current_lat = trip.dest_lat;
  trip.current_lng = trip.dest_lng;

  const cab = db.vehicles.find((v) => v.id === trip.vehicle_id);
  if (cab) {
    cab.status = 'available';
    cab.odometer_km = numericEndKm;
    cab.current_lat = trip.dest_lat;
    cab.current_lng = trip.dest_lng;
    cab.current_location_name = trip.destination;
    cab.last_ping_at = now;
  }
  if (drv) drv.is_available = true;

  await sendEmailNotification(db, {
    tripId: trip.id,
    to: trip.employee_email,
    eventType: 'TRIP_COMPLETED',
    subject: `[LogixTrack] Trip ${trip.trip_code} Completed`,
    body: `Hello ${trip.employee_name}, your trip (${trip.pickup_location} -> ${trip.destination}) is completed. Total Distance: ${distanceKm} km. Total Expenses: ₹${trip.total_expenses || 0}.`,
  });

  saveDb(db);
  res.json({ trip });
});

// 13. Admin: Cabs CRUD + Driver Mapping (Protected against active trip edits/deletes)
function isCabInActiveTrip(db, cabId) {
  return db.trips.some((t) => t.vehicle_id === cabId && ['assigned', 'in_progress'].includes(t.status));
}

function isDriverInActiveTrip(db, driverId) {
  return db.trips.some((t) => t.driver_id === driverId && ['assigned', 'in_progress'].includes(t.status));
}

app.post('/api/admin/cabs', requireAuth(['admin']), (req, res) => {
  const db = getDb();
  const { plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, rc_number } = req.body || {};
  if (!plate_number || !model || !assigned_driver_id) {
    return res.status(400).json({ error: 'Plate number, model, and assigned driver are required' });
  }
  const newCab = {
    id: `veh-${Date.now()}`,
    plate_number: String(plate_number).toUpperCase(),
    model,
    vehicle_type: vehicle_type || 'Sedan',
    capacity: Number(capacity || 4),
    odometer_km: Number(odometer_km || 0),
    assigned_driver_id,
    auth_status: 'verified',
    auth_token: `AUTH-LX-${Math.floor(1000 + Math.random() * 9000)}-VER`,
    rc_number: rc_number || `RC-${Math.floor(10000 + Math.random() * 89999)}`,
    insurance_expiry: '2027-12-31',
    gps_device_id: `GPS-TN-${Math.floor(200 + Math.random() * 799)}`,
    status: 'available',
    current_lat: 12.9896,
    current_lng: 80.2485,
    current_location_name: 'TIDEL Park — Taramani, Chennai',
    last_ping_at: new Date().toISOString(),
  };
  db.vehicles.unshift(newCab);
  saveDb(db);
  res.status(201).json({ vehicle: newCab });
});

app.put('/api/admin/cabs/:id', requireAuth(['admin']), (req, res) => {
  const db = getDb();
  const cab = db.vehicles.find((v) => v.id === req.params.id);
  if (!cab) return res.status(404).json({ error: 'Cab not found' });

  const { assigned_driver_id, plate_number, model, vehicle_type, auth_status, status } = req.body || {};

  if (assigned_driver_id && assigned_driver_id !== cab.assigned_driver_id) {
    if (isCabInActiveTrip(db, cab.id)) {
      return res.status(400).json({ error: 'Cannot reassign driver while cab is in an active trip.' });
    }
    if (isDriverInActiveTrip(db, cab.assigned_driver_id) || isDriverInActiveTrip(db, assigned_driver_id)) {
      return res.status(400).json({ error: 'Cannot reassign while driver is in an active trip.' });
    }
    cab.assigned_driver_id = assigned_driver_id;
  }

  if (plate_number) cab.plate_number = String(plate_number).toUpperCase();
  if (model) cab.model = model;
  if (vehicle_type) cab.vehicle_type = vehicle_type;
  if (auth_status) cab.auth_status = auth_status;
  if (status) cab.status = status;

  saveDb(db);
  res.json({ vehicle: cab });
});

app.delete('/api/admin/cabs/:id', requireAuth(['admin']), (req, res) => {
  const db = getDb();
  if (isCabInActiveTrip(db, req.params.id)) {
    return res.status(400).json({ error: 'Cannot delete cab while it is assigned to an active trip.' });
  }
  db.vehicles = db.vehicles.filter((v) => v.id !== req.params.id);
  saveDb(db);
  res.json({ deleted: true });
});

// 14. Admin: Drivers CRUD
app.post('/api/admin/drivers', requireAuth(['admin']), (req, res) => {
  const db = getDb();
  const { full_name, email, phone, password, license_number, rate_per_km, rate_per_hour } = req.body || {};
  if (!full_name || !email) return res.status(400).json({ error: 'Driver name and email are required' });
  if (db.profiles.some((p) => p.email.toLowerCase() === String(email).toLowerCase())) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  const newDriver = {
    id: `prof-drv-${Date.now()}`,
    full_name,
    email,
    password_hash: hashPassword(password || 'Driver@123'),
    phone: phone || '+91 98450 00000',
    role: 'driver',
    department: 'Fleet Drivers',
    license_number: license_number || 'KA-01-NEW',
    rate_per_km: Number(rate_per_km || 12),
    rate_per_hour: Number(rate_per_hour || 160),
    is_available: true,
  };
  db.profiles.push(newDriver);
  saveDb(db);
  res.status(201).json({ driver: sanitizeProfile(newDriver) });
});

app.put('/api/admin/drivers/:id', requireAuth(['admin']), (req, res) => {
  const db = getDb();
  const drv = db.profiles.find((p) => p.id === req.params.id && p.role === 'driver');
  if (!drv) return res.status(404).json({ error: 'Driver not found' });

  const { full_name, phone, license_number, rate_per_km, rate_per_hour } = req.body || {};
  if (full_name) drv.full_name = full_name;
  if (phone) drv.phone = phone;
  if (license_number) drv.license_number = license_number;
  if (rate_per_km != null) drv.rate_per_km = Number(rate_per_km);
  if (rate_per_hour != null) drv.rate_per_hour = Number(rate_per_hour);

  saveDb(db);
  res.json({ driver: sanitizeProfile(drv) });
});

app.delete('/api/admin/drivers/:id', requireAuth(['admin']), (req, res) => {
  const db = getDb();
  if (isDriverInActiveTrip(db, req.params.id)) {
    return res.status(400).json({ error: 'Cannot delete driver while they are involved in an active trip.' });
  }
  db.vehicles.forEach((v) => {
    if (v.assigned_driver_id === req.params.id) v.assigned_driver_id = null;
  });
  db.profiles = db.profiles.filter((p) => p.id !== req.params.id);
  saveDb(db);
  res.json({ deleted: true });
});

app.post('/api/admin/reset-demo', requireAuth(['admin']), (req, res) => {
  const next = resetDb();
  res.json({ reset: true, trips: next.trips.length });
});

app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  getDb();
  console.log(`LogixTrack API server running on http://localhost:${PORT}`);
});
