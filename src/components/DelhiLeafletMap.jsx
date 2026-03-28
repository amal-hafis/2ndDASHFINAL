import { MapContainer, TileLayer, GeoJSON, CircleMarker, Popup, Marker } from 'react-leaflet';
import L from 'leaflet';
import { displayZoneName } from '../utils/zoneDisplayNames';
import 'leaflet/dist/leaflet.css';

function zoneScore(feature, zoneRisks) {
  const name = feature.properties?.name;
  const zr = zoneRisks?.find((z) => z.zone === name);
  return zr?.score ?? 0;
}

function styleWardFeature(feature, zoneRisks) {
  const s = zoneScore(feature, zoneRisks);
  let fill = '#34d399';
  if (s > 80) fill = '#f43f5e';
  else if (s > 50) fill = '#f59e0b';
  return {
    fillColor: fill,
    weight: 2,
    opacity: 0.95,
    color: '#0f172a',
    fillOpacity: 0.48,
  };
}

const citizenMarkerIcon = L.divIcon({
  className: 'citizen-report-pin',
  html: '<div style="font-size:22px;line-height:1;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))">📍</div>',
  iconSize: [28, 28],
  iconAnchor: [14, 26],
  popupAnchor: [0, -24],
});

export default function DelhiLeafletMap({
  wardGeojson,
  zoneRisks,
  infrastructureAtRisk,
  onZoneSelect,
  citizenReportActive = false,
  citizenReportPoint = null,
}) {
  const styleFeature = (feature) => styleWardFeature(feature, zoneRisks);

  const onEach = (feature, layer) => {
    const name = feature.properties?.name ?? '?';
    const s = zoneScore(feature, zoneRisks);
    layer.on({
      click: () => onZoneSelect?.(name),
    });
    layer.bindTooltip(`${displayZoneName(name)} · ${s}`, { sticky: true, direction: 'top', opacity: 0.9 });
  };

  const zKey = (zoneRisks || []).map((z) => `${z.zone}:${z.score}`).join('|');

  if (!wardGeojson?.features?.length) {
    return (
      <div className="flex h-[320px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
        No ward zones
      </div>
    );
  }

  return (
    <MapContainer
      center={[28.6139, 77.209]}
      zoom={11}
      className="z-0 h-[320px] w-full rounded-xl [&_.leaflet-tile-pane]:opacity-95"
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      />
      <GeoJSON key={zKey} data={wardGeojson} style={styleFeature} onEachFeature={onEach} />
      {citizenReportActive && citizenReportPoint && (
        <Marker position={[citizenReportPoint.lat, citizenReportPoint.lng]} icon={citizenMarkerIcon}>
          <Popup className="text-xs">
            <div className="font-bold text-slate-900">Citizen Report: Severe drain blockage</div>
          </Popup>
        </Marker>
      )}
      {(infrastructureAtRisk || []).map((m) => {
        const pulse = (m.zoneStress ?? 0) >= 75;
        const isHosp = m.category === 'hospital';
        const color = pulse ? '#f43f5e' : isHosp ? '#38bdf8' : '#fbbf24';
        return (
          <CircleMarker
            key={m.id}
            center={[m.latitude, m.longitude]}
            radius={pulse ? 11 : 7}
            pathOptions={{
              color,
              fillColor: color,
              fillOpacity: 0.85,
              weight: pulse ? 3 : 2,
              className: pulse ? 'infra-pulse-ring' : '',
            }}
          >
            <Popup className="text-xs">
              <div className="font-bold">{m.name}</div>
              <div className="text-slate-600">
                {m.type} · {displayZoneName(m.zone)} · {m.distanceToRiverKm} km (river ref.)
              </div>
              <div className="mt-1 font-mono text-[11px] font-bold text-rose-600">[{m.status}]</div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
