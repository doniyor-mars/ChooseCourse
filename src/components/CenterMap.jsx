import { useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { tiles } from '../api/geoapify'
import { tr } from '../i18n'

export default function CenterMap({ branches, show }) {
  const [failed, fail] = useState(false)
  if (!tiles || failed)
    return (
      <p role="status">
        {tiles ? tr('Не удалось загрузить карту Geoapify.') : tr('Ключ Geoapify не настроен.')}
      </p>
    )
  return (
    <MapContainer
      bounds={branches.map((b) => [b.lat, b.lon])}
      boundsOptions={{ padding: [30, 30], maxZoom: 16 }}
      className="center-map"
      scrollWheelZoom={false}
    >
      <TileLayer
        url={tiles}
        eventHandlers={{ tileerror: () => fail(true) }}
        attribution='<a href="https://www.geoapify.com/">© Geoapify</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'
      />
      {branches.map((b) => (
        <CircleMarker
          key={b.id}
          center={[b.lat, b.lon]}
          radius={10}
          pathOptions={{ color: '#fff', weight: 3, fillColor: '#c43b2b', fillOpacity: 1 }}
        >
          <Popup>
            {b.address}
            <button className="primary block mt-2" onClick={() => show(b.id)}>
              {tr('Мой маршрут')}
            </button>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
