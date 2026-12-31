-- Seed / Update Thoothukudi (Digisailor HQ — Jayam Towers, Teachers Colony) Data in Supabase
-- Safe to re-run in Supabase SQL Editor.

INSERT INTO public.profiles (full_name, email, password_hash, phone, role, department, license_number, rate_per_km, rate_per_hour, is_available)
VALUES
  ('Aravindhan Sundaram', 'admin@fleetdemo.com', crypt('Admin@123', gen_salt('bf')), '+91 98401 11001', 'admin', 'Digisailor Thoothukudi HQ — Fleet Admin', NULL, 0, 0, true),
  ('Karthikeyan Natarajan', 'employee@fleetdemo.com', crypt('Employee@123', gen_salt('bf')), '+91 98401 33003', 'employee', 'Thoothukudi Enterprise Sales', NULL, 0, 0, true),
  ('Divya Subramanian', 'divya.s@fleetdemo.com', crypt('Employee@123', gen_salt('bf')), '+91 98401 33004', 'employee', 'Digisailor Product Engineering', NULL, 0, 0, true),
  ('Meenakshi Venkataraman', 'approver@fleetdemo.com', crypt('Approver@123', gen_salt('bf')), '+91 98401 22001', 'approver', 'Digisailor Operations Approval', NULL, 0, 0, true),
  ('Priyadharshini Balaji', 'spoc@fleetdemo.com', crypt('Spoc@123', gen_salt('bf')), '+91 98401 22002', 'spoc', 'Thoothukudi Dispatch SPOC', NULL, 0, 0, true),
  ('Murugan Selvam', 'driver@fleetdemo.com', crypt('Driver@123', gen_salt('bf')), '+91 98401 44001', 'driver', 'Thoothukudi Fleet Drivers', 'TN-69-2019004821', 14, 180, true),
  ('Senthil Velan', 'driver2@fleetdemo.com', crypt('Driver2@123', gen_salt('bf')), '+91 98401 44002', 'driver', 'Thoothukudi Fleet Drivers', 'TN-69-2020007193', 13, 170, true),
  ('Saravanan Pandian', 'driver3@fleetdemo.com', crypt('Driver3@123', gen_salt('bf')), '+91 98401 44003', 'driver', 'Thoothukudi Fleet Drivers', 'TN-69-2019008821', 14, 175, true),
  ('Vigneshwaran Durai', 'driver4@fleetdemo.com', crypt('Driver4@123', gen_salt('bf')), '+91 98401 44004', 'driver', 'Thoothukudi Fleet Drivers', 'TN-69-2022003144', 12, 165, true)
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  phone = EXCLUDED.phone,
  role = EXCLUDED.role,
  department = EXCLUDED.department,
  license_number = EXCLUDED.license_number,
  rate_per_km = EXCLUDED.rate_per_km,
  rate_per_hour = EXCLUDED.rate_per_hour;

-- Seed / Update Thoothukudi (TN-69) Vehicles
INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-69-LX-4821', 'Toyota Innova Hycross', 'SUV', 6, 42180, id, 'verified', 'AUTH-TN69-9941-VER', 'RC-TN69-88412', '2027-08-15', 'GPS-TCR-101', 'available', 8.8049, 78.1460, 'Digisailor Thoothukudi — Jayam Towers, Teachers Colony (HQ)'
FROM public.profiles WHERE email = 'driver@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-69-LX-7720', 'Hyundai Ioniq 5 EV', 'EV Crossover', 4, 18450, id, 'verified', 'AUTH-TN69-7720-VER', 'RC-TN69-55210', '2027-11-30', 'GPS-TCR-102', 'available', 8.7540, 78.1856, 'V.O. Chidambaranar Port Trust, Thoothukudi'
FROM public.profiles WHERE email = 'driver2@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-69-LX-3109', 'Maruti Suzuki Ciaz', 'Sedan', 4, 61320, id, 'verified', 'AUTH-TN69-3109-VER', 'RC-TN69-31098', '2027-04-20', 'GPS-TCR-103', 'available', 8.7918, 78.1436, 'Bryant Nagar Commercial Hub, Thoothukudi'
FROM public.profiles WHERE email = 'driver3@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-69-LX-9012', 'Tata Tigor EV', 'Sedan', 4, 24100, id, 'verified', 'AUTH-TN69-9012-VER', 'RC-TN69-90124', '2027-09-10', 'GPS-TCR-104', 'available', 8.7746, 78.0977, 'SIPCOT Industrial Complex, Thoothukudi'
FROM public.profiles WHERE email = 'driver4@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

-- Optional: Clean up old Chennai/old-plate vehicles if not linked to active trips
DELETE FROM public.vehicles
WHERE plate_number IN ('TN-01-LX-4821', 'TN-09-LX-7720', 'TN-38-LX-3109', 'TN-45-LX-9012')
  AND id NOT IN (SELECT vehicle_id FROM public.trips WHERE vehicle_id IS NOT NULL);
