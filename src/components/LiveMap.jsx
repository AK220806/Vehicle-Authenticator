import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN;
const cartoApiKey = import.meta.env.VITE_CARTO_API_KEY;

export default function LiveMap({ vehicles = [], activeTrips = [], focusedTripId = null, heightClass = 'h-[420px]' }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.9896, 80.2000],
      zoom: 11,
      zoomControl: true,
    });

    const tileUrl = mapboxToken
      ? `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/{z}/{x}/{y}?access_token=${mapboxToken}`
      : cartoApiKey
      ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?api_key=${cartoApiKey}`
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    L.tileLayer(tileUrl, {
      attribution: mapboxToken
        ? '&copy; Mapbox &copy; OpenStreetMap'
        : '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Draw routes for active trips
    activeTrips.forEach((trip) => {
      const isFocused = trip.id === focusedTripId;
      if (trip.pickup_lat && trip.pickup_lng && trip.dest_lat && trip.dest_lng) {
        // Planned dashed line from pickup to destination
        L.polyline(
          [
            [trip.pickup_lat, trip.pickup_lng],
            [trip.dest_lat, trip.dest_lng],
          ],
          {
            color: isFocused ? '#38bdf8' : '#475569',
            weight: isFocused ? 3 : 2,
            dashArray: '6 6',
            opacity: 0.7,
          }
        ).addTo(group);

        // Actual travelled breadcrumb trail
        if (trip.route_history?.length > 1) {
          L.polyline(
            trip.route_history.map((pt) => [pt.lat, pt.lng]),
            {
              color: '#10b981',
              weight: isFocused ? 5 : 3.5,
              opacity: 0.95,
            }
          ).addTo(group);
        }

        // Pickup & Destination markers
        L.circleMarker([trip.pickup_lat, trip.pickup_lng], {
          radius: 6,
          fillColor: '#38bdf8',
          color: '#0f172a',
          weight: 2,
          fillOpacity: 1,
        })
          .bindPopup(`<strong>Pickup:</strong> ${trip.pickup_location}<br/>Trip: ${trip.trip_code}`)
          .addTo(group);

        L.circleMarker([trip.dest_lat, trip.dest_lng], {
          radius: 6,
          fillColor: '#f43f5e',
          color: '#0f172a',
          weight: 2,
          fillOpacity: 1,
        })
          .bindPopup(`<strong>Destination:</strong> ${trip.destination}<br/>Trip: ${trip.trip_code}`)
          .addTo(group);
      }
    });

    // Draw vehicle markers
    vehicles.forEach((v) => {
      if (v.current_lat == null || v.current_lng == null) return;
      const isLive = v.status === 'on_trip';
      const color = isLive ? '#10b981' : v.auth_status === 'verified' ? '#38bdf8' : '#f59e0b';

      const icon = L.divIcon({
        className: 'custom-vehicle-pin',
        html: `
          <div style="position:relative;display:flex;align-items:center;justify-content:center;">
            ${
              isLive
                ? `<span style="position:absolute;width:28px;height:28px;border-radius:9999px;background:${color};opacity:0.35;animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>`
                : ''
            }
            <div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2.5px solid #0f172a;box-shadow:0 0 12px ${color};"></div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const activeTrip = activeTrips.find((t) => t.vehicle_id === v.id);
      const popupHtml = `
        <div style="min-width:180px;font-size:12px;line-height:1.5;">
          <div style="font-weight:700;color:#f8fafc;">${v.plate_number}</div>
          <div style="color:#94a3b8;margin-bottom:4px;">${v.model}</div>
          <div><strong>Status:</strong> ${v.status.replace('_', ' ')}</div>
          <div><strong>Location:</strong> ${v.current_location_name || 'GPS Active'}</div>
          ${
            activeTrip
              ? `<div style="margin-top:4px;padding-top:4px;border-top:1px solid #334155;">
                  <div><strong>Driver:</strong> ${activeTrip.driver_name}</div>
                  <div><strong>Employee:</strong> ${activeTrip.employee_name}</div>
                  <div><strong>Distance:</strong> ${activeTrip.distance_km} km</div>
                 </div>`
              : ''
          }
        </div>
      `;

      L.marker([v.current_lat, v.current_lng], { icon }).bindPopup(popupHtml).addTo(group);
    });

    // Focus on selected trip if requested
    if (focusedTripId) {
      const target = activeTrips.find((t) => t.id === focusedTripId);
      if (target?.current_lat && target?.current_lng) {
        map.panTo([target.current_lat, target.current_lng], { animate: true });
      }
    }
  }, [vehicles, activeTrips, focusedTripId]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-800 bg-slate-900`}>
      <div ref={containerRef} className="w-full h-full z-0" />
      <div className="absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-950/85 backdrop-blur border border-slate-800 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
          On Trip (Live)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
          Available (Verified)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          Auth Pending
        </span>
      </div>
    </div>
  );
}
