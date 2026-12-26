import {brandStyle} from '../lib/brand'
import {BrandLink,BrandImage} from './Brand'
import {provenRating} from '../lib/directory'
import { Link } from 'react-router-dom'
import { tr } from '../i18n.js'
import { useLayoutEffect, useRef } from 'react'
import { validPoint, meters } from '../lib/geo'
import { price, priceNote } from '../lib/places'
import { HeartButton } from './Save'
import Reviews from './Reviews'

export default function Center({ course, items, close, show }) {
  const dialog = useRef(null)
  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      style={brandStyle(course.centers)}
      onCancel={close}
      className="course-preview m-auto max-h-[85dvh] w-lg max-w-[94vw] rounded-3xl p-5 backdrop:bg-black/40"
    >
      <button className="action float-right" onClick={close}>
        {tr('Закрыть')}
      </button>
      <h2 className="text-2xl font-bold">
        <BrandLink to={'/centers/' + course.center_id}><BrandImage center={course.centers}/>{course.center}</BrandLink>
      </h2>
      <Link className="action inline-block my-2" to={'/course/' + course.id}>
        {course.title}
      </Link>
      <Link className="primary inline-block" to={'/course/'+course.id}>{tr('Открыть курс')}</Link>
      <HeartButton type="center" id={course.centers?.id} />
      {course.centers?.description !== 'choosecourse-demo-abdf227e' && (
        <p className="mt-2">{course.centers?.description}</p>
      )}
      <h3 className="mt-4 font-semibold">{tr('Филиалы центра')}</h3>
      {course.centers?.branches.map((b) => {
        const branch = course.branches.find((x) => x.id === b.id)
        return (
          <div key={b.id} className="my-3 grid gap-2 border-b border-[var(--line)] pb-3">
            <HeartButton type="branch" id={b.id} />
            <p>{[b.city, b.district, b.address || tr('Адрес уточняется')].filter(Boolean).join(', ')}</p>
            <p>
              {provenRating(b) == null
                ? tr('Нет оценок')
                : [
                    '★ ' + b.rating.toFixed(1).replace('.', ','),
                    b.rating_count != null && tr('Оценок — ') + b.rating_count,
                    b.rating_source,b.rating_checked_at,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
            {branch?.distance != null && (
              <p>
                {meters(branch.distance)} {tr('по прямой')}
              </p>
            )}
            {validPoint(branch) && course.format !== 'online' && (
              <button className="action" onClick={() => show(b.id)}>
                {tr('Мой маршрут')}
              </button>
            )}
          </div>
        )
      })}
      <h3 className="mt-4 font-semibold">{tr('Курсы центра')}</h3>
      {items
        .filter((c) => c.centers?.id === course.centers?.id)
        .map((c) => (
          <p className="mt-2" key={c.id}>
            <Link className="school" to={'/course/'+c.id}>{c.title}</Link> · {price(c)}
            <small className="block">{priceNote(c)}</small>
          </p>
        ))}
      {course.centers?.id && <Reviews center={course.centers.id} />}
    </dialog>
  )
}
