import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { getDb, saveDb, resetDb, sanitizeProfile } from './db.js';
import { hashPassword, verifyPassword, signToken, requireAuth } from './auth.js';
import { sendEmailNotification } from './mailer.js';
import { isSupabaseEnabled, supabase } from './supabaseClient.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '15mb' }));

// Helper to handle Supabase errors cleanly
function handleSbError(res, error, fallbackStatus = 500) {
  console.error('[Supabase Error]', error);
  return res.status(fallbackStatus).json({ error: error?.message || 'Database error' });
}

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

function checkCabConflict(vehicles, trips, cabId, targetTrip) {
  const cab = vehicles.find((v) => v.id === cabId);
  if (!cab) return 'Cab not found';
  if (cab.auth_status !== 'verified') return 'Cab is not authenticated/verified';
  if (cab.status === 'maintenance') return 'Cab is under maintenance';
  if (!cab.assigned_driver_id) return 'Cab has no driver mapped by Admin';

  const conflicting = trips.find(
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

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    database: isSupabaseEnabled ? 'supabase' : 'local-json',
  });
});

// 1. Authentication
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  let user = null;
  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    if (error) return handleSbError(res, error);
    user = data;
  } else {
    const db = getDb();
    user = db.profiles.find((p) => p.email.toLowerCase() === normalizedEmail);
  }

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = signToken({ id: user.id, email: user.email, role: user.role, full_name: user.full_name });
  res.json({ token, user: sanitizeProfile(user) });
});

app.get('/api/auth/me', requireAuth(), async (req, res) => {
  let user = null;
  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.user.id)
      .maybeSingle();
    if (error) return handleSbError(res, error);
    user = data;
  } else {
    const db = getDb();
    user = db.profiles.find((p) => p.id === req.user.id);
  }
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: sanitizeProfile(user) });
});

// 2. Full State Endpoint (authenticated)
app.get('/api/state', requireAuth(), async (req, res) => {
  if (isSupabaseEnabled && supabase) {
    const [pRes, vRes, tRes, mRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      supabase.from('vehicles').select('*').order('created_at', { ascending: false }),
      supabase.from('trips').select('*').order('created_at', { ascending: false }),
      supabase.from('email_notifications').select('*').order('sent_at', { ascending: false }).limit(50),
    ]);
    if (pRes.error) return handleSbError(res, pRes.error);
    if (vRes.error) return handleSbError(res, vRes.error);
    if (tRes.error) return handleSbError(res, tRes.error);
    if (mRes.error) return handleSbError(res, mRes.error);

    return res.json({
      database: 'supabase',
      profiles: (pRes.data || []).map(sanitizeProfile),
      vehicles: vRes.data || [],
      trips: tRes.data || [],
      email_notifications: mRes.data || [],
    });
  }

  const db = getDb();
  res.json({
    database: 'local-json',
    profiles: db.profiles.map(sanitizeProfile),
    vehicles: db.vehicles,
    trips: db.trips,
    email_notifications: db.email_notifications.slice(0, 50),
  });
});

// 3. Employee: Create Booking Request
app.post('/api/bookings', requireAuth(['employee', 'admin']), async (req, res) => {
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

  const tripData = {
    trip_code: `TRP-TN-${Math.floor(1000 + Math.random() * 9000)}`,
    employee_id: req.user.id,
    employee_name: req.user.full_name,
    employee_email: req.user.email,
    additional_passengers,
    travel_date,
    travel_time,
    pickup_location,
    pickup_lat: Number(pickup_lat ?? 8.8049),
    pickup_lng: Number(pickup_lng ?? 78.146),
    destination,
    dest_lat: Number(dest_lat ?? 8.7242),
    dest_lng: Number(dest_lng ?? 78.0258),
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
    current_lat: Number(pickup_lat ?? 8.8049),
    current_lng: Number(pickup_lng ?? 78.146),
    route_history: [],
  };

  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase.from('trips').insert(tripData).select().single();
    if (error) return handleSbError(res, error, 400);
    return res.status(201).json({ trip: data });
  }

  const db = getDb();
  const newTrip = { id: `trip-${Date.now()}`, ...tripData, requested_time: new Date().toISOString() };
  db.trips.unshift(newTrip);
  saveDb(db);
  res.status(201).json({ trip: newTrip });
});

// 4. Approver: Approve Request -> Forward to SPOC + Email
app.post('/api/bookings/:id/approve', requireAuth(['approver', 'admin']), async (req, res) => {
  const now = new Date().toISOString();

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Booking not found' });
    if (trip.status !== 'requested') return res.status(400).json({ error: 'Booking is not pending approval' });

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({ status: 'approved', approver_id: req.user.id, approved_at: now, rejection_reason: null })
      .eq('id', req.params.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);

    await sendEmailNotification(null, {
      tripId: updated.id,
      to: updated.employee_email,
      eventType: 'BOOKING_APPROVED',
      subject: `[LogixTrack] Booking ${updated.trip_code} Approved`,
      body: `Hello ${updated.employee_name}, your cab request (${updated.pickup_location} -> ${updated.destination} on ${updated.travel_date} at ${updated.travel_time}) has been approved and forwarded to the Fleet SPOC for cab assignment.`,
    });

    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  if (trip.status !== 'requested') return res.status(400).json({ error: 'Booking is not pending approval' });

  trip.status = 'approved';
  trip.approver_id = req.user.id;
  trip.approved_at = now;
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
  const { rejection_reason } = req.body || {};
  if (!rejection_reason || !String(rejection_reason).trim()) {
    return res.status(400).json({ error: 'Rejection reason is required' });
  }
  const reason = String(rejection_reason).trim();

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Booking not found' });
    if (trip.status !== 'requested') return res.status(400).json({ error: 'Booking is not pending approval' });

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({ status: 'declined', approver_id: req.user.id, rejection_reason: reason })
      .eq('id', req.params.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);

    await sendEmailNotification(null, {
      tripId: updated.id,
      to: updated.employee_email,
      eventType: 'BOOKING_DECLINED',
      subject: `[LogixTrack] Booking ${updated.trip_code} Declined`,
      body: `Hello ${updated.employee_name}, your cab request (${updated.trip_code}) was declined. Reason: ${reason}`,
    });

    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  if (trip.status !== 'requested') return res.status(400).json({ error: 'Booking is not pending approval' });

  trip.status = 'declined';
  trip.approver_id = req.user.id;
  trip.rejection_reason = reason;

  await sendEmailNotification(db, {
    tripId: trip.id,
    to: trip.employee_email,
    eventType: 'BOOKING_DECLINED',
    subject: `[LogixTrack] Booking ${trip.trip_code} Declined`,
    body: `Hello ${trip.employee_name}, your cab request (${trip.trip_code}) was declined. Reason: ${reason}`,
  });

  saveDb(db);
  res.json({ trip });
});

// 6. SPOC: Select Cab -> Auto-assign mapped Driver + Generate QR + Email
app.post('/api/bookings/:id/assign-cab', requireAuth(['spoc', 'admin']), async (req, res) => {
  const { vehicle_id } = req.body || {};

  if (isSupabaseEnabled && supabase) {
    const [tRes, vRes, allTRes] = await Promise.all([
      supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle(),
      supabase.from('vehicles').select('*'),
      supabase.from('trips').select('*'),
    ]);
    if (tRes.error) return handleSbError(res, tRes.error);
    const trip = tRes.data;
    if (!trip) return res.status(404).json({ error: 'Booking not found' });
    if (trip.status !== 'approved') return res.status(400).json({ error: 'Booking must be approved before SPOC assignment' });

    const conflictError = checkCabConflict(vRes.data || [], allTRes.data || [], vehicle_id, trip);
    if (conflictError) return res.status(400).json({ error: conflictError });

    const cab = (vRes.data || []).find((v) => v.id === vehicle_id);
    const { data: driver } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', cab.assigned_driver_id)
      .eq('role', 'driver')
      .maybeSingle();
    if (!driver) return res.status(400).json({ error: 'Mapped driver not found for selected cab' });

    const qrToken = `QR-${trip.trip_code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({
        spoc_id: req.user.id,
        vehicle_id: cab.id,
        vehicle_plate: cab.plate_number,
        driver_id: driver.id,
        driver_name: driver.full_name,
        qr_token: qrToken,
        qr_verified: false,
        status: 'assigned',
      })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);

    await sendEmailNotification(null, {
      tripId: updated.id,
      to: updated.employee_email,
      eventType: 'CAB_ASSIGNED',
      subject: `[LogixTrack] Cab Assigned for ${updated.trip_code}`,
      body: `Hello ${updated.employee_name}, Cab ${cab.plate_number} (${cab.model}) with Driver ${driver.full_name} (${driver.phone}) has been assigned for ${updated.travel_date} at ${updated.travel_time}. Scan the driver's QR code when boarding.`,
    });

    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  if (trip.status !== 'approved') return res.status(400).json({ error: 'Booking must be approved before SPOC assignment' });

  const conflictError = checkCabConflict(db.vehicles, db.trips, vehicle_id, trip);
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
app.post('/api/bookings/:id/verify-qr', requireAuth(['employee', 'admin']), async (req, res) => {
  const { qr_token } = req.body || {};
  const now = new Date().toISOString();

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.status !== 'assigned') return res.status(400).json({ error: 'Trip is not in assigned state' });
    if (!qr_token || String(qr_token).trim() !== trip.qr_token) {
      return res.status(400).json({ error: 'Invalid QR code. Please scan the QR code displayed by your assigned driver.' });
    }

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({ qr_verified: true, qr_verified_at: now })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);
    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  if (trip.status !== 'assigned') return res.status(400).json({ error: 'Trip is not in assigned state' });
  if (!qr_token || String(qr_token).trim() !== trip.qr_token) {
    return res.status(400).json({ error: 'Invalid QR code. Please scan the QR code displayed by your assigned driver.' });
  }

  trip.qr_verified = true;
  trip.qr_verified_at = now;
  saveDb(db);
  res.json({ trip });
});

// 8. Driver START: Submit Starting KM + Odometer Photo (requires QR verified)
app.post('/api/bookings/:id/start', requireAuth(['driver', 'admin']), async (req, res) => {
  const { start_km, start_odo_photo } = req.body || {};
  const now = new Date().toISOString();
  const numericStartKm = Number(start_km);

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.status !== 'assigned') return res.status(400).json({ error: 'Trip cannot be started' });
    if (!trip.qr_verified) return res.status(400).json({ error: 'Employee must scan and verify the trip QR code before starting.' });
    if (start_km == null || start_km === '' || !start_odo_photo) {
      return res.status(400).json({ error: 'Starting KM and odometer photo are required.' });
    }

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({
        status: 'in_progress',
        start_km: numericStartKm,
        start_odo_photo,
        start_time: now,
        current_lat: trip.pickup_lat,
        current_lng: trip.pickup_lng,
        route_history: [{ lat: trip.pickup_lat, lng: trip.pickup_lng, ts: now }],
      })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);

    await Promise.all([
      supabase
        .from('vehicles')
        .update({
          status: 'on_trip',
          odometer_km: numericStartKm,
          current_lat: trip.pickup_lat,
          current_lng: trip.pickup_lng,
          current_location_name: trip.pickup_location,
          last_ping_at: now,
        })
        .eq('id', trip.vehicle_id),
      supabase.from('profiles').update({ is_available: false }).eq('id', trip.driver_id),
    ]);

    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  if (trip.status !== 'assigned') return res.status(400).json({ error: 'Trip cannot be started' });
  if (!trip.qr_verified) return res.status(400).json({ error: 'Employee must scan and verify the trip QR code before starting.' });
  if (start_km == null || start_km === '' || !start_odo_photo) {
    return res.status(400).json({ error: 'Starting KM and odometer photo are required.' });
  }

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
app.post('/api/bookings/:id/passengers', requireAuth(['driver', 'admin']), async (req, res) => {
  const { full_name, email } = req.body || {};
  if (!full_name) return res.status(400).json({ error: 'Passenger name is required' });
  const newPax = {
    id: `pax-${Date.now()}`,
    full_name: String(full_name).trim(),
    email: email ? String(email).trim() : '',
    added_onboard: true,
  };

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const nextPax = [...(trip.additional_passengers || []), newPax];
    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({ additional_passengers: nextPax })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);
    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  trip.additional_passengers = [...(trip.additional_passengers || []), newPax];
  saveDb(db);
  res.json({ trip });
});

// 10. Driver ONBOARD: Add Toll / Other Expense
app.post('/api/bookings/:id/expenses', requireAuth(['driver', 'admin']), async (req, res) => {
  const { type, amount, location, description, receipt_photo } = req.body || {};
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'Valid expense amount is required' });
  if (type === 'toll' && (!location || !receipt_photo)) {
    return res.status(400).json({ error: 'Toll location and receipt photo are required for toll expenses' });
  }

  const newExp = {
    id: `exp-${Date.now()}`,
    type: type || 'other',
    amount: Number(amount),
    location: location || '',
    description: description || (type === 'toll' ? 'Highway Toll' : 'Trip Expense'),
    receipt_photo: receipt_photo || null,
    recorded_at: new Date().toISOString(),
  };

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const nextExpenses = [...(trip.expenses || []), newExp];
    const totalExpenses = Math.round(nextExpenses.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;
    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({ expenses: nextExpenses, total_expenses: totalExpenses })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);
    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  trip.expenses = [...(trip.expenses || []), newExp];
  trip.total_expenses = Math.round(trip.expenses.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;
  saveDb(db);
  res.json({ trip });
});

// 11. Driver ONBOARD: Live GPS Location Ping
app.post('/api/bookings/:id/location', requireAuth(['driver', 'admin']), async (req, res) => {
  const { lat, lng, location_name } = req.body || {};
  const now = new Date().toISOString();

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip || trip.status !== 'in_progress') return res.status(400).json({ error: 'Trip is not active' });

    const deltaKm = haversineKm(trip.current_lat, trip.current_lng, Number(lat), Number(lng));
    const nextDistance = Math.round(((Number(trip.distance_km) || 0) + deltaKm) * 100) / 100;
    const nextHours = trip.start_time
      ? Math.max(0.01, Math.round(((Date.now() - new Date(trip.start_time).getTime()) / 3600000) * 100) / 100)
      : 0;
    const nextHistory = [...(trip.route_history || []), { lat: Number(lat), lng: Number(lng), ts: now }];

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({
        current_lat: Number(lat),
        current_lng: Number(lng),
        distance_km: nextDistance,
        working_hours: nextHours,
        route_history: nextHistory,
      })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);

    await supabase
      .from('vehicles')
      .update({
        current_lat: Number(lat),
        current_lng: Number(lng),
        current_location_name: location_name || `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`,
        last_ping_at: now,
      })
      .eq('id', trip.vehicle_id);

    return res.json({ trip: updated });
  }

  const db = getDb();
  const trip = db.trips.find((t) => t.id === req.params.id);
  if (!trip || trip.status !== 'in_progress') return res.status(400).json({ error: 'Trip is not active' });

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
  const { end_km, end_odo_photo } = req.body || {};
  const now = new Date().toISOString();

  if (isSupabaseEnabled && supabase) {
    const { data: trip, error } = await supabase.from('trips').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return handleSbError(res, error);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.status !== 'in_progress') return res.status(400).json({ error: 'Trip must be in progress to complete' });
    if (end_km == null || end_km === '' || !end_odo_photo) {
      return res.status(400).json({ error: 'Ending KM and ending odometer photo are required.' });
    }
    const numericEndKm = Number(end_km);
    if (numericEndKm < Number(trip.start_km || 0)) {
      return res.status(400).json({ error: 'Ending KM cannot be less than Starting KM.' });
    }

    const distanceKm = Math.round((numericEndKm - Number(trip.start_km || 0)) * 100) / 100;
    const startMs = trip.start_time ? new Date(trip.start_time).getTime() : Date.now() - 1800000;
    const workingHours = Math.max(0.25, Math.round(((Date.now() - startMs) / 3600000) * 100) / 100);
    const { data: drv } = await supabase.from('profiles').select('*').eq('id', trip.driver_id).maybeSingle();
    const salary = Math.round((distanceKm * Number(drv?.rate_per_km ?? 12) + workingHours * Number(drv?.rate_per_hour ?? 160)) * 100) / 100;

    const { data: updated, error: uErr } = await supabase
      .from('trips')
      .update({
        status: 'completed',
        end_km: numericEndKm,
        end_odo_photo,
        end_time: now,
        distance_km: distanceKm,
        working_hours: workingHours,
        driver_salary: salary,
        current_lat: trip.dest_lat,
        current_lng: trip.dest_lng,
      })
      .eq('id', trip.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr);

    await Promise.all([
      supabase
        .from('vehicles')
        .update({
          status: 'available',
          odometer_km: numericEndKm,
          current_lat: trip.dest_lat,
          current_lng: trip.dest_lng,
          current_location_name: trip.destination,
          last_ping_at: now,
        })
        .eq('id', trip.vehicle_id),
      supabase.from('profiles').update({ is_available: true }).eq('id', trip.driver_id),
    ]);

    await sendEmailNotification(null, {
      tripId: updated.id,
      to: updated.employee_email,
      eventType: 'TRIP_COMPLETED',
      subject: `[LogixTrack] Trip ${updated.trip_code} Completed`,
      body: `Hello ${updated.employee_name}, your trip (${updated.pickup_location} -> ${updated.destination}) is completed. Total Distance: ${distanceKm} km. Total Expenses: ₹${updated.total_expenses || 0}.`,
    });

    return res.json({ trip: updated });
  }

  const db = getDb();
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

// 13. Admin: Cabs CRUD + Driver Mapping
function isCabInActiveTrip(trips, cabId) {
  return trips.some((t) => t.vehicle_id === cabId && ['assigned', 'in_progress'].includes(t.status));
}

function isDriverInActiveTrip(trips, driverId) {
  return trips.some((t) => t.driver_id === driverId && ['assigned', 'in_progress'].includes(t.status));
}

app.post('/api/admin/cabs', requireAuth(['admin']), async (req, res) => {
  const { plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, rc_number } = req.body || {};
  if (!plate_number || !model || !assigned_driver_id) {
    return res.status(400).json({ error: 'Plate number, model, and assigned driver are required' });
  }
  const cabData = {
    plate_number: String(plate_number).toUpperCase(),
    model,
    vehicle_type: vehicle_type || 'Sedan',
    capacity: Number(capacity || 4),
    odometer_km: Number(odometer_km || 0),
    assigned_driver_id,
    auth_status: 'verified',
    auth_token: `AUTH-TN-${Math.floor(1000 + Math.random() * 9000)}-VER`,
    rc_number: rc_number || `RC-TN-${Math.floor(10000 + Math.random() * 89999)}`,
    insurance_expiry: '2027-12-31',
    gps_device_id: `GPS-TCR-${Math.floor(200 + Math.random() * 799)}`,
    status: 'available',
    current_lat: 8.8049,
    current_lng: 78.146,
    current_location_name: 'Digisailor Thoothukudi — Jayam Towers, Teachers Colony (HQ)',
    last_ping_at: new Date().toISOString(),
  };

  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase.from('vehicles').insert(cabData).select().single();
    if (error) return handleSbError(res, error, 400);
    return res.status(201).json({ vehicle: data });
  }

  const db = getDb();
  const newCab = { id: `veh-${Date.now()}`, ...cabData };
  db.vehicles.unshift(newCab);
  saveDb(db);
  res.status(201).json({ vehicle: newCab });
});

app.put('/api/admin/cabs/:id', requireAuth(['admin']), async (req, res) => {
  const { assigned_driver_id, plate_number, model, vehicle_type, auth_status, status } = req.body || {};

  if (isSupabaseEnabled && supabase) {
    const [cabRes, tRes] = await Promise.all([
      supabase.from('vehicles').select('*').eq('id', req.params.id).maybeSingle(),
      supabase.from('trips').select('id, vehicle_id, driver_id, status'),
    ]);
    if (cabRes.error) return handleSbError(res, cabRes.error);
    const cab = cabRes.data;
    if (!cab) return res.status(404).json({ error: 'Cab not found' });

    const allTrips = tRes.data || [];
    const patch = {};
    if (assigned_driver_id && assigned_driver_id !== cab.assigned_driver_id) {
      if (isCabInActiveTrip(allTrips, cab.id)) {
        return res.status(400).json({ error: 'Cannot reassign driver while cab is in an active trip.' });
      }
      if (isDriverInActiveTrip(allTrips, cab.assigned_driver_id) || isDriverInActiveTrip(allTrips, assigned_driver_id)) {
        return res.status(400).json({ error: 'Cannot reassign while driver is in an active trip.' });
      }
      patch.assigned_driver_id = assigned_driver_id;
    }
    if (plate_number) patch.plate_number = String(plate_number).toUpperCase();
    if (model) patch.model = model;
    if (vehicle_type) patch.vehicle_type = vehicle_type;
    if (auth_status) patch.auth_status = auth_status;
    if (status) patch.status = status;

    const { data: updated, error: uErr } = await supabase
      .from('vehicles')
      .update(patch)
      .eq('id', cab.id)
      .select()
      .single();
    if (uErr) return handleSbError(res, uErr, 400);
    return res.json({ vehicle: updated });
  }

  const db = getDb();
  const cab = db.vehicles.find((v) => v.id === req.params.id);
  if (!cab) return res.status(404).json({ error: 'Cab not found' });
  if (assigned_driver_id && assigned_driver_id !== cab.assigned_driver_id) {
    if (isCabInActiveTrip(db.trips, cab.id)) {
      return res.status(400).json({ error: 'Cannot reassign driver while cab is in an active trip.' });
    }
    if (isDriverInActiveTrip(db.trips, cab.assigned_driver_id) || isDriverInActiveTrip(db.trips, assigned_driver_id)) {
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

app.delete('/api/admin/cabs/:id', requireAuth(['admin']), async (req, res) => {
  if (isSupabaseEnabled && supabase) {
    const { data: allTrips } = await supabase.from('trips').select('vehicle_id, status');
    if (isCabInActiveTrip(allTrips || [], req.params.id)) {
      return res.status(400).json({ error: 'Cannot delete cab while it is assigned to an active trip.' });
    }
    const { error } = await supabase.from('vehicles').delete().eq('id', req.params.id);
    if (error) return handleSbError(res, error, 400);
    return res.json({ deleted: true });
  }

  const db = getDb();
  if (isCabInActiveTrip(db.trips, req.params.id)) {
    return res.status(400).json({ error: 'Cannot delete cab while it is assigned to an active trip.' });
  }
  db.vehicles = db.vehicles.filter((v) => v.id !== req.params.id);
  saveDb(db);
  res.json({ deleted: true });
});

// 14. Admin: Drivers CRUD
app.post('/api/admin/drivers', requireAuth(['admin']), async (req, res) => {
  const { full_name, email, phone, password, license_number, rate_per_km, rate_per_hour } = req.body || {};
  if (!full_name || !email) return res.status(400).json({ error: 'Driver name and email are required' });

  const driverData = {
    full_name,
    email: String(email).trim().toLowerCase(),
    password_hash: hashPassword(password || 'Driver@123'),
    phone: phone || '+91 98401 00000',
    role: 'driver',
    department: 'TN Fleet Drivers',
    license_number: license_number || 'TN-01-NEW',
    rate_per_km: Number(rate_per_km || 12),
    rate_per_hour: Number(rate_per_hour || 160),
    is_available: true,
  };

  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase.from('profiles').insert(driverData).select().single();
    if (error) return handleSbError(res, error, 400);
    return res.status(201).json({ driver: sanitizeProfile(data) });
  }

  const db = getDb();
  if (db.profiles.some((p) => p.email.toLowerCase() === driverData.email)) {
    return res.status(400).json({ error: 'Email already exists' });
  }
  const newDriver = { id: `prof-drv-${Date.now()}`, ...driverData };
  db.profiles.push(newDriver);
  saveDb(db);
  res.status(201).json({ driver: sanitizeProfile(newDriver) });
});

app.put('/api/admin/drivers/:id', requireAuth(['admin']), async (req, res) => {
  const { full_name, phone, license_number, rate_per_km, rate_per_hour } = req.body || {};
  const patch = {};
  if (full_name) patch.full_name = full_name;
  if (phone) patch.phone = phone;
  if (license_number) patch.license_number = license_number;
  if (rate_per_km != null) patch.rate_per_km = Number(rate_per_km);
  if (rate_per_hour != null) patch.rate_per_hour = Number(rate_per_hour);

  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', req.params.id)
      .eq('role', 'driver')
      .select()
      .single();
    if (error) return handleSbError(res, error, 400);
    return res.json({ driver: sanitizeProfile(data) });
  }

  const db = getDb();
  const drv = db.profiles.find((p) => p.id === req.params.id && p.role === 'driver');
  if (!drv) return res.status(404).json({ error: 'Driver not found' });
  Object.assign(drv, patch);
  saveDb(db);
  res.json({ driver: sanitizeProfile(drv) });
});

app.delete('/api/admin/drivers/:id', requireAuth(['admin']), async (req, res) => {
  if (isSupabaseEnabled && supabase) {
    const { data: allTrips } = await supabase.from('trips').select('driver_id, status');
    if (isDriverInActiveTrip(allTrips || [], req.params.id)) {
      return res.status(400).json({ error: 'Cannot delete driver while they are involved in an active trip.' });
    }
    await supabase.from('vehicles').update({ assigned_driver_id: null }).eq('assigned_driver_id', req.params.id);
    const { error } = await supabase.from('profiles').delete().eq('id', req.params.id);
    if (error) return handleSbError(res, error, 400);
    return res.json({ deleted: true });
  }

  const db = getDb();
  if (isDriverInActiveTrip(db.trips, req.params.id)) {
    return res.status(400).json({ error: 'Cannot delete driver while they are involved in an active trip.' });
  }
  db.vehicles.forEach((v) => {
    if (v.assigned_driver_id === req.params.id) v.assigned_driver_id = null;
  });
  db.profiles = db.profiles.filter((p) => p.id !== req.params.id);
  saveDb(db);
  res.json({ deleted: true });
});

app.post('/api/admin/reset-demo', requireAuth(['admin']), async (req, res) => {
  if (isSupabaseEnabled && supabase) {
    return res.status(400).json({ error: 'Reset Demo is disabled in Supabase mode. Manage data in Supabase SQL Editor.' });
  }
  const next = resetDb();
  res.json({ reset: true, trips: next.trips.length });
});

app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  if (!isSupabaseEnabled) getDb();
  console.log(
    `LogixTrack API server running on http://localhost:${PORT} [db: ${isSupabaseEnabled ? 'SUPABASE' : 'LOCAL-JSON'}]`
  );
});
