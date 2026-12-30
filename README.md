# LogixTrack — Vehicle Authentication & 5-Role Fleet Management System

A full-stack real-time fleet tracking, cab booking, approval, dispatch, and vehicle authentication web application built with **React**, **Tailwind CSS**, **Leaflet**, **Express.js**, and **Supabase** (PostgreSQL schema + seed).

## 5-Role Workflow

1. **Employee** ([EmployeeDashboard.jsx](src/components/EmployeeDashboard.jsx))
   - Create cab booking requests with travel date, time, pickup location, destination, purpose, and additional employee passengers.
   - View booking status, rejection reasons, and assigned cab/driver details.
   - Scan the Driver's QR code (via camera or token entry) to verify the correct cab has arrived.

2. **Approver** ([ApproverDashboard.jsx](src/components/ApproverDashboard.jsx))
   - View all employee booking requests and check cab availability for the requested date & time.
   - Approve (auto-forwards to SPOC) or Decline (rejection reason required).

3. **SPOC** ([SpocDashboard.jsx](src/components/SpocDashboard.jsx))
   - Approved requests appear as separate SPOC cards with employee, co-passengers, date, time, and destination.
   - Select an available cab only (no separate driver selector). The Admin-mapped driver is automatically fetched and previewed before confirmation.
   - Prevents assigning unavailable cabs or cabs booked for overlapping trips.
   - Includes Live Fleet GPS Map and Complete Trip Reports.

4. **Driver** ([DriverDashboard.jsx](src/components/DriverDashboard.jsx))
   - **1. START**: Displays assigned trip details and a unique trip QR code; requires Employee QR verification, Starting KM, and Starting Odometer Photo before starting.
   - **2. ONBOARD**: Displays passengers, allows adding additional passengers, maintains pickup/drop-off, logs toll expenses (amount, location, receipt photo) and other expenses, displays total expenses, and broadcasts live GPS.
   - **3. END**: Requires Ending KM and Ending Odometer Photo, calculates `distance = end_km - start_km` and driver salary, and completes the trip report.

5. **Admin** ([AdminDashboard.jsx](src/components/AdminDashboard.jsx))
   - Add, edit, and delete cabs and drivers (blocked if involved in an active trip).
   - Map a specific driver to each cab and reassign when idle.
   - View Complete Trip Reports and the Email Notification log.

## Quick Start

```bash
npm install
npm run seed
npm run dev
```

This starts both the Express API server (`http://localhost:4000`) and the Vite frontend (`http://localhost:5173`).

## Database-Seeded Demo Accounts

Accounts are seeded in [server/seed.js](server/seed.js) (and [supabase/seed.sql](supabase/seed.sql)) using `scrypt` salted password hashing:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@fleetdemo.com` | `Admin@123` |
| **Employee** | `employee@fleetdemo.com` | `Employee@123` |
| **Approver** | `approver@fleetdemo.com` | `Approver@123` |
| **SPOC** | `spoc@fleetdemo.com` | `Spoc@123` |
| **Driver 1** | `driver@fleetdemo.com` | `Driver@123` |
| **Driver 2** | `driver2@fleetdemo.com` | `Driver2@123` |
| **Driver 3** | `driver3@fleetdemo.com` | `Driver3@123` |
| **Driver 4** | `driver4@fleetdemo.com` | `Driver4@123` |

## Email Notifications

Email notifications are triggered on **Booking Approval**, **Booking Rejection**, **Cab Assignment**, and **Trip Completion**. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` in `.env` to send real SMTP emails; otherwise they are logged in the database outbox and viewable in the Admin **Email Notifications** tab.
