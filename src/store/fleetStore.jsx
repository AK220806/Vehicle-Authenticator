import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const TOKEN_KEY = 'logixtrack_jwt_token';
const FleetContext = createContext(null);

async function apiRequest(path, options = {}, token = null) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 500 && !data.error) {
      throw new Error(
        'Backend API server is not running on port 4000. Run "npm install" and "npm run dev" (or "npm run dev:server") in the project root.'
      );
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function FleetProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [currentUser, setCurrentUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [trips, setTrips] = useState([]);
  const [emailNotifications, setEmailNotifications] = useState([]);
  const [loading, setLoading] = useState(Boolean(sessionStorage.getItem(TOKEN_KEY)));
  const [apiError, setApiError] = useState('');

  const refreshState = useCallback(
    async (activeToken = token) => {
      if (!activeToken) return;
      try {
        const state = await apiRequest('/api/state', {}, activeToken);
        setProfiles(state.profiles || []);
        setVehicles(state.vehicles || []);
        setTrips(state.trips || []);
        setEmailNotifications(state.email_notifications || []);
        setApiError('');
      } catch (err) {
        if (err.message.includes('Authentication required')) {
          sessionStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setCurrentUser(null);
        } else {
          setApiError(err.message);
        }
      }
    },
    [token]
  );

  // Restore session on mount
  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const me = await apiRequest('/api/auth/me', {}, token);
        setCurrentUser(me.user);
        await refreshState(token);
      } catch {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setCurrentUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [token, refreshState]);

  // Live polling for multi-user / multi-tab real-time updates
  useEffect(() => {
    if (!token || !currentUser) return;
    const id = setInterval(() => {
      refreshState(token);
    }, 3000);
    return () => clearInterval(id);
  }, [token, currentUser, refreshState]);

  const login = async (email, password) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    sessionStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setCurrentUser(data.user);
    await refreshState(data.token);
    return data.user;
  };

  const logout = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setCurrentUser(null);
    setProfiles([]);
    setVehicles([]);
    setTrips([]);
    setEmailNotifications([]);
  };

  // Employee actions
  const requestCab = async (payload) => {
    const res = await apiRequest('/api/bookings', { method: 'POST', body: JSON.stringify(payload) }, token);
    await refreshState();
    return res.trip;
  };

  const verifyTripQr = async (tripId, qrToken) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/verify-qr`,
      { method: 'POST', body: JSON.stringify({ qr_token: qrToken }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  // Approver actions
  const approveBooking = async (tripId) => {
    const res = await apiRequest(`/api/bookings/${tripId}/approve`, { method: 'POST' }, token);
    await refreshState();
    return res.trip;
  };

  const declineBooking = async (tripId, rejectionReason) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/decline`,
      { method: 'POST', body: JSON.stringify({ rejection_reason: rejectionReason }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  // SPOC actions (Cab selection only; driver is auto-mapped on backend)
  const assignCabToTrip = async (tripId, vehicleId) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/assign-cab`,
      { method: 'POST', body: JSON.stringify({ vehicle_id: vehicleId }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  // Driver actions (START / ONBOARD / END)
  const startTrip = async (tripId, startKm, startOdoPhoto) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/start`,
      { method: 'POST', body: JSON.stringify({ start_km: startKm, start_odo_photo: startOdoPhoto }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  const addOnboardPassenger = async (tripId, fullName, email) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/passengers`,
      { method: 'POST', body: JSON.stringify({ full_name: fullName, email }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  const addTripExpense = async (tripId, expensePayload) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/expenses`,
      { method: 'POST', body: JSON.stringify(expensePayload) },
      token
    );
    await refreshState();
    return res.trip;
  };

  const updateDriverLocation = async (tripId, lat, lng, locationName) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/location`,
      { method: 'POST', body: JSON.stringify({ lat, lng, location_name: locationName }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  const completeTrip = async (tripId, endKm, endOdoPhoto) => {
    const res = await apiRequest(
      `/api/bookings/${tripId}/complete`,
      { method: 'POST', body: JSON.stringify({ end_km: endKm, end_odo_photo: endOdoPhoto }) },
      token
    );
    await refreshState();
    return res.trip;
  };

  // Admin actions
  const addCab = async (payload) => {
    const res = await apiRequest('/api/admin/cabs', { method: 'POST', body: JSON.stringify(payload) }, token);
    await refreshState();
    return res.vehicle;
  };

  const updateCab = async (cabId, payload) => {
    const res = await apiRequest(`/api/admin/cabs/${cabId}`, { method: 'PUT', body: JSON.stringify(payload) }, token);
    await refreshState();
    return res.vehicle;
  };

  const deleteCab = async (cabId) => {
    await apiRequest(`/api/admin/cabs/${cabId}`, { method: 'DELETE' }, token);
    await refreshState();
  };

  const addDriver = async (payload) => {
    const res = await apiRequest('/api/admin/drivers', { method: 'POST', body: JSON.stringify(payload) }, token);
    await refreshState();
    return res.driver;
  };

  const updateDriver = async (driverId, payload) => {
    const res = await apiRequest(`/api/admin/drivers/${driverId}`, { method: 'PUT', body: JSON.stringify(payload) }, token);
    await refreshState();
    return res.driver;
  };

  const deleteDriver = async (driverId) => {
    await apiRequest(`/api/admin/drivers/${driverId}`, { method: 'DELETE' }, token);
    await refreshState();
  };

  const resetDemoData = async () => {
    await apiRequest('/api/admin/reset-demo', { method: 'POST' }, token);
    await refreshState();
  };

  return (
    <FleetContext.Provider
      value={{
        token,
        currentUser,
        loading,
        apiError,
        profiles,
        vehicles,
        trips,
        emailNotifications,
        login,
        logout,
        refreshState,
        requestCab,
        verifyTripQr,
        approveBooking,
        declineBooking,
        assignCabToTrip,
        startTrip,
        addOnboardPassenger,
        addTripExpense,
        updateDriverLocation,
        completeTrip,
        addCab,
        updateCab,
        deleteCab,
        addDriver,
        updateDriver,
        deleteDriver,
        resetDemoData,
      }}
    >
      {children}
    </FleetContext.Provider>
  );
}

export function useFleet() {
  const ctx = useContext(FleetContext);
  if (!ctx) throw new Error('useFleet must be used inside FleetProvider');
  return ctx;
}
