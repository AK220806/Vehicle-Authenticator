-- LogixTrack: Vehicle Authentication & Fleet Management System (5-Role Schema)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles (5 roles: admin, approver, spoc, employee, driver)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'approver', 'spoc', 'employee', 'driver')),
  department TEXT,
  license_number TEXT,
  rate_per_km NUMERIC(10, 2) DEFAULT 12.00,
  rate_per_hour NUMERIC(10, 2) DEFAULT 150.00,
  is_available BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Vehicles / Cabs (Each cab is mapped to a particular driver by Admin)
CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plate_number TEXT UNIQUE NOT NULL,
  model TEXT NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT 'Sedan',
  capacity INT DEFAULT 4,
  odometer_km NUMERIC(12, 2) DEFAULT 0,
  assigned_driver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  auth_status TEXT NOT NULL DEFAULT 'verified' CHECK (auth_status IN ('verified', 'pending', 'expired', 'revoked')),
  auth_token TEXT UNIQUE NOT NULL,
  rc_number TEXT,
  insurance_expiry DATE,
  gps_device_id TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'on_trip', 'maintenance')),
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  current_location_name TEXT,
  last_ping_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Trips / Cab Bookings (Employee -> Approver -> SPOC -> Driver START/ONBOARD/END)
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_code TEXT UNIQUE NOT NULL,
  employee_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_name TEXT NOT NULL,
  employee_email TEXT,
  additional_passengers JSONB DEFAULT '[]'::jsonb,
  travel_date DATE NOT NULL,
  travel_time TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  destination TEXT NOT NULL,
  dest_lat DOUBLE PRECISION NOT NULL,
  dest_lng DOUBLE PRECISION NOT NULL,
  purpose TEXT,
  approver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  spoc_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  driver_name TEXT,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  vehicle_plate TEXT,
  qr_token TEXT,
  qr_verified BOOLEAN DEFAULT false,
  qr_verified_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'declined', 'assigned', 'in_progress', 'completed', 'cancelled')),
  start_km NUMERIC(12, 2),
  start_odo_photo TEXT,
  end_km NUMERIC(12, 2),
  end_odo_photo TEXT,
  distance_km NUMERIC(12, 2) DEFAULT 0,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  working_hours NUMERIC(10, 2) DEFAULT 0,
  driver_salary NUMERIC(12, 2) DEFAULT 0,
  expenses JSONB DEFAULT '[]'::jsonb,
  total_expenses NUMERIC(12, 2) DEFAULT 0,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  route_history JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Email Notification Logs
CREATE TABLE IF NOT EXISTS public.email_notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  event_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  delivery_status TEXT DEFAULT 'logged',
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER PUBLICATION supabase_realtime ADD TABLE public.vehicles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trips;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;

-- Grant table privileges to Supabase API roles (fixes "permission denied for table profiles")
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.profiles TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.vehicles TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.trips TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.email_notifications TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- Disable RLS only if using custom backend JWT auth, or allow service_role/API policies
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all profiles" ON public.profiles;
CREATE POLICY "Allow all profiles" ON public.profiles FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all vehicles" ON public.vehicles;
CREATE POLICY "Allow all vehicles" ON public.vehicles FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all trips" ON public.trips;
CREATE POLICY "Allow all trips" ON public.trips FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all email_notifications" ON public.email_notifications;
CREATE POLICY "Allow all email_notifications" ON public.email_notifications FOR ALL USING (true) WITH CHECK (true);
