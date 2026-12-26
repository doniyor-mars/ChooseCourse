import { useLocation, Link } from 'react-router-dom'
import { language, tr } from '../i18n'
export default function Seo({ name = tr('Каталог курсов'), description, entity, hidden = false }) {
  const { pathname } = useLocation()
  const base = location.origin + pathname
  const canonical = base + '?lang=' + language
  const title = name + ' · ChooseCourse'
  const content = (
    description || name + ' · ' + tr('Курсы') + ' · ' + tr('Центры') + ' · ' + tr('Узбекистана')
  ).slice(0, 180)
  const crumbs = [
    { name: tr('Главная'), item: location.origin + '/' },
    ...(pathname === '/' ? [] : [{ name, item: canonical }]),
  ]
  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      entity || { '@type': 'WebSite', name: 'ChooseCourse', url: location.origin },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((r, i) => ({ ...r, '@type': 'ListItem', position: i + 1 })),
      },
    ],
  }
  return (
    <>
      <title>{title}</title>
      <meta name="description" content={content} />
      <meta name="robots" content={hidden ? 'noindex,nofollow' : 'index,follow'} />
      {!hidden && (
        <>
          <link rel="canonical" href={canonical} />
          {['ru', 'uz', 'en'].map((l) => (
            <link key={l} rel="alternate" hrefLang={l} href={base + '?lang=' + l} />
          ))}
          <meta property="og:title" content={title} />
          <meta property="og:description" content={content} />
          <meta property="og:url" content={canonical} />
          <meta property="og:type" content="website" />
          <meta property="og:image" content={entity?.image || location.origin + '/book.svg'} />
          <meta name="twitter:card" content="summary" />
          <meta name="twitter:title" content={title} />
          <meta name="twitter:description" content={content} />
          <script type="application/ld+json">{JSON.stringify(structured).replaceAll('<', '\\u003c')}</script>
          {pathname !== '/' && (
            <nav className="mb-4 text-sm">
              <Link to="/">{tr('Главная')}</Link> › {name}
            </nav>
          )}
        </>
      )}
    </>
  )
}
