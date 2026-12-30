-- Seed / Update Tamil Nadu 5-Role Accounts + 4 Drivers + Tamil Nadu Vehicles
-- Uses ON CONFLICT DO UPDATE so running this in Supabase SQL Editor replaces any old North Indian names/plates.

INSERT INTO public.profiles (full_name, email, password_hash, phone, role, department, license_number, rate_per_km, rate_per_hour, is_available)
VALUES
  ('Aravindhan Sundaram', 'admin@fleetdemo.com', crypt('Admin@123', gen_salt('bf')), '+91 98401 11001', 'admin', 'Tamil Nadu Fleet Administration', NULL, 0, 0, true),
  ('Karthikeyan Natarajan', 'employee@fleetdemo.com', crypt('Employee@123', gen_salt('bf')), '+91 98401 33003', 'employee', 'Chennai Enterprise Sales', NULL, 0, 0, true),
  ('Divya Subramanian', 'divya.s@fleetdemo.com', crypt('Employee@123', gen_salt('bf')), '+91 98401 33004', 'employee', 'OMR Product Engineering', NULL, 0, 0, true),
  ('Meenakshi Venkataraman', 'approver@fleetdemo.com', crypt('Approver@123', gen_salt('bf')), '+91 98401 22001', 'approver', 'TN Operations Approval', NULL, 0, 0, true),
  ('Priyadharshini Balaji', 'spoc@fleetdemo.com', crypt('Spoc@123', gen_salt('bf')), '+91 98401 22002', 'spoc', 'Chennai Dispatch SPOC', NULL, 0, 0, true),
  ('Murugan Selvam', 'driver@fleetdemo.com', crypt('Driver@123', gen_salt('bf')), '+91 98401 44001', 'driver', 'TN Fleet Drivers', 'TN-01-2019004821', 14, 180, true),
  ('Senthil Velan', 'driver2@fleetdemo.com', crypt('Driver2@123', gen_salt('bf')), '+91 98401 44002', 'driver', 'TN Fleet Drivers', 'TN-09-2020007193', 13, 170, true),
  ('Saravanan Pandian', 'driver3@fleetdemo.com', crypt('Driver3@123', gen_salt('bf')), '+91 98401 44003', 'driver', 'TN Fleet Drivers', 'TN-38-2019008821', 14, 175, true),
  ('Vigneshwaran Durai', 'driver4@fleetdemo.com', crypt('Driver4@123', gen_salt('bf')), '+91 98401 44004', 'driver', 'TN Fleet Drivers', 'TN-45-2022003144', 12, 165, true)
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  phone = EXCLUDED.phone,
  role = EXCLUDED.role,
  department = EXCLUDED.department,
  license_number = EXCLUDED.license_number,
  rate_per_km = EXCLUDED.rate_per_km,
  rate_per_hour = EXCLUDED.rate_per_hour;

-- Seed / Update Tamil Nadu Cabs mapped to their respective drivers
INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-01-LX-4821', 'Toyota Innova Hycross', 'SUV', 6, 42180, id, 'verified', 'AUTH-TN01-9941-VER', 'RC-TN01-88412', '2027-08-15', 'GPS-TN-101', 'available', 12.9896, 80.2485, 'TIDEL Park — Taramani, Chennai'
FROM public.profiles WHERE email = 'driver@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-09-LX-7720', 'Hyundai Ioniq 5 EV', 'EV Crossover', 4, 18450, id, 'verified', 'AUTH-TN09-7720-VER', 'RC-TN09-55210', '2027-11-30', 'GPS-TN-102', 'available', 13.0067, 80.2206, 'Guindy Industrial Estate, Chennai'
FROM public.profiles WHERE email = 'driver2@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-38-LX-3109', 'Maruti Suzuki Ciaz', 'Sedan', 4, 61320, id, 'verified', 'AUTH-TN38-3109-VER', 'RC-TN38-31098', '2027-04-20', 'GPS-TN-103', 'available', 12.9010, 80.2279, 'OMR Sholinganallur IT Hub, Chennai'
FROM public.profiles WHERE email = 'driver3@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;

INSERT INTO public.vehicles (plate_number, model, vehicle_type, capacity, odometer_km, assigned_driver_id, auth_status, auth_token, rc_number, insurance_expiry, gps_device_id, status, current_lat, current_lng, current_location_name)
SELECT 'TN-45-LX-9012', 'Tata Tigor EV', 'Sedan', 4, 24100, id, 'verified', 'AUTH-TN45-9012-VER', 'RC-TN45-90124', '2027-09-10', 'GPS-TN-104', 'available', 12.9675, 79.9419, 'Sriperumbudur Logistics Park, Kanchipuram'
FROM public.profiles WHERE email = 'driver4@fleetdemo.com'
ON CONFLICT (plate_number) DO UPDATE SET
  assigned_driver_id = EXCLUDED.assigned_driver_id,
  current_lat = EXCLUDED.current_lat,
  current_lng = EXCLUDED.current_lng,
  current_location_name = EXCLUDED.current_location_name;
