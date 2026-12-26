import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { tiles } from '../api/geoapify'
import { validPoint } from '../lib/geo'
function Events({ pick }) {
  useMapEvents({ click: (e) => pick({ lat: e.latlng.lat, lon: e.latlng.lng }) })
  return null
}
export default function Picker({ point, pick }) {
  const p = validPoint(point) ? [point.lat, point.lon] : null
  return (
    <MapContainer className="h-72" center={p || [41.31, 69.27]} zoom={12}>
      {tiles && <TileLayer url={tiles} attribution="© Geoapify · © OpenStreetMap contributors" />}
      <Events pick={pick} />
      {p && <Marker position={p} icon={L.divIcon({ className: 'pin', iconSize: [28, 28] })} />}
    </MapContainer>
  )
}
