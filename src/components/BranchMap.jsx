import { tr } from '../i18n.js'
import { useEffect, useRef, useState } from 'react'
import { MapContainer, TileLayer, useMap, useMapEvents, CircleMarker, Polyline } from 'react-leaflet'
import { useQuery } from '@tanstack/react-query'
import Directions from './Directions'
import L from 'leaflet'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import { tiles, route } from '../api/geoapify'
import { Link } from 'react-router-dom'
import { price } from '../lib/places'
import { meters } from '../lib/geo'

const point = (p) => [p.lat, p.lon]
const initial = [41.31, 69.27]

function Layers({ origin, places, selected, select, pick, picking, line }) {
  const map = useMap()
  useMapEvents({
    click(e) {
      if (picking) pick({ lat: e.latlng.lat, lon: e.latlng.lng })
    },
  })
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  useEffect(() => {
    const group = new MarkerClusterGroup({ maxClusterRadius: 42, showCoverageOnHover: false })
    const markers = []
    for (const place of places.values()) {
      const active = selected?.id === place.id
      const icon = L.divIcon({
        className: active ? 'pin chosen' : 'pin',
        html: '<span>◆</span>',
        iconSize: [32, 32],
        iconAnchor: [16, 32],
      })
      const marker = L.marker(point(place), { icon, title: place.center, keyboard: true })
      marker.on('click', () => (picking ? pick({ lat: place.lat, lon: place.lon }) : select(place.id)))
      markers.push(marker)
    }
    group.addLayers(markers)
    group.addTo(map)
    return () => {
      group.remove()
      group.clearLayers()
    }
  }, [map, places, selected, select, picking, pick])
  useEffect(() => {
    const coords = Array.from(places.values(), point)
    if (origin) coords.push(point(origin))
    if (line)
      map.fitBounds(L.latLngBounds([...line.flat(), point(origin), point(selected)]), {
        padding: [30, 30],
        maxZoom: 17,
      })
    else if (selected && !picking) map.setView(point(selected), 16)
    else if (coords.length) map.fitBounds(coords, { padding: [36, 36], maxZoom: 15 })
    else map.setView(initial, 11)
  }, [map, places, origin, selected, line, picking])
  return (
    origin && (
      <CircleMarker
        center={point(origin)}
        radius={9}
        pathOptions={{ color: 'white', weight: 3, fillColor: '#c43b2b', fillOpacity: 1 }}
      />
    )
  )
}

export default function BranchMap(props) {
  const { selected, select, places, origin, picking, startPick, close, details } = props
  const [map, setMap] = useState(null)
  const [failed, setFailed] = useState(false)
  const [expanded, expand] = useState(false)
  const touchStart = useRef(0)
  const [target, setTarget] = useState(null)
  const mode = selected && target?.id === selected.id ? target.mode : ''
  const setMode = (mode) => setTarget(mode ? { id: selected.id, mode } : null)
  const trip = useQuery({
    queryKey: ['trip', origin, selected?.lat, selected?.lon, mode],
    queryFn: ({ signal }) => route(origin, selected, mode, signal),
    enabled: Boolean(origin && selected && mode),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const line = !picking && !trip.isError && trip.data?.line
  return (
    <section className="map-shell" aria-label={tr('Карта филиалов')}>
      <div className="flex flex-wrap gap-2 p-2 text-sm">
        <button className="action" onClick={close}>
          {tr('К списку')}
        </button>
        <button className="action" onClick={startPick}>
          {picking ? tr('Отменить выбор') : tr('Указать точку')}
        </button>
        {origin && (
          <button className="action" onClick={() => map?.setView(point(origin), 15)}>
            {tr('К моей точке')}
          </button>
        )}
      </div>
      {picking && <p className="px-3 pb-2">{tr('Нажмите на карту, чтобы задать точку отправления.')}</p>}
      {!places.size && <p className="px-3 pb-2">{tr('Нет подходящих очных филиалов с координатами.')}</p>}
      {(!tiles || failed) && (
        <p role="alert" className="px-3">
          {tiles ? tr('Не удалось загрузить карту Geoapify.') : tr('Ключ Geoapify не настроен.')}
        </p>
      )}
      <MapContainer ref={setMap} center={initial} zoom={11} maxZoom={19} className="min-h-36 flex-1">
        {tiles && (
          <TileLayer
            url={tiles}
            eventHandlers={{ tileerror: () => setFailed(true) }}
            attribution='<a href="https://www.geoapify.com/">© Geoapify</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'
          />
        )}
        <Layers {...props} line={line} />
        {line && <Polyline positions={line} pathOptions={{ color: '#1d3557', weight: 5 }} />}
      </MapContainer>
      {selected && !picking && (
        <div className="sheet grid gap-2 overflow-auto p-4 text-sm" data-expanded={expanded}>
          <div
            className="flex touch-none justify-between gap-2"
            onTouchStart={(e) => {
              touchStart.current = e.touches[0].clientY
            }}
            onTouchEnd={(e) => {
              const delta = touchStart.current - e.changedTouches[0].clientY
              if (Math.abs(delta) > 25) expand(delta > 0)
            }}
          >
            <button className="action rounded-full" onClick={() => expand(!expanded)}>
              {expanded ? tr('Свернуть') : tr('Развернуть')}
            </button>
            <button
              onClick={() => {
                setTarget(null)
                select(null)
              }}
            >
              {tr('Скрыть')}
            </button>
          </div>
          <h3 className="text-lg font-bold">{selected.center}</h3>
          <p>
            {[selected.city, selected.district, selected.address || tr('Адрес уточняется')]
              .filter(Boolean)
              .join(', ')}
          </p>
          <p>
            {selected.rating != null ? '★ ' + selected.rating.toLocaleString('ru-RU') : tr('Нет оценок')}
            {selected.distance != null && ' · ' + meters(selected.distance) + tr(' по прямой')}
          </p>
          {selected.courses.map((c) => (
            <p key={c.id}>
              <Link to={'/course/' + c.id}>{c.title}</Link> · {price(c)}
            </p>
          ))}
          <Directions {...props} {...{ mode, setMode, trip }} />
          <button className="action" onClick={() => details(selected.courses[0])}>
            {tr('Подробнее')}
          </button>
        </div>
      )}
    </section>
  )
}
