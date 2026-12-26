import { tr } from '../i18n.js'
import { modes, links } from '../api/geoapify'
import { meters } from '../lib/geo'

export default function Directions({
  origin,
  selected,
  mode,
  setMode,
  trip,
  startPick,
  requestLocation,
  locationStatus,
}) {
  if (!origin)
    return (
      <div className="grid gap-2">
        <p>{tr('Задайте начало маршрута')}</p>
        <button className="action" disabled={locationStatus === tr('Определяем…')} onClick={requestLocation}>
          {tr('Моё местоположение')}
        </button>
        <button className="action" onClick={startPick}>
          {tr('Выбрать на карте')}
        </button>
        <p>{locationStatus}</p>
      </div>
    )
  if (!mode)
    return (
      <button className="action" onClick={() => setMode('walk')}>
        {tr('Построить маршрут')}
      </button>
    )
  return (
    <div className="grid gap-2">
      <select aria-label={tr('Способ передвижения')} value={mode} onChange={(e) => setMode(e.target.value)}>
        {Object.entries(modes).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      <div role="status">
        {trip.isFetching
          ? tr('Строим маршрут…')
          : trip.error?.message ||
            (trip.data && (
              <strong>
                {modes[mode]} · {meters(trip.data.length)} {tr('· около')} {Math.ceil(trip.data.seconds / 60)}{' '}
                {tr('мин')}
              </strong>
            ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="action" onClick={() => trip.refetch()} disabled={trip.isFetching}>
          {tr('Перестроить')}
        </button>
        <button className="action" onClick={() => setMode('')}>
          {tr('Очистить маршрут')}
        </button>
      </div>
      <div className="flex flex-wrap gap-3">
        {Object.entries(links(origin, selected, mode)).map(([name, url]) => (
          <a key={name} href={url} target="_blank" rel="noopener noreferrer" className="underline">
            {name}
          </a>
        ))}
      </div>
    </div>
  )
}
