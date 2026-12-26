import { BrandImage } from './Brand'

export default function Artwork({course}) {
  return <div className="artwork brand-strip" aria-hidden="true">
    <BrandImage center={course.centers || {name:course.center}} full/>
  </div>
}
