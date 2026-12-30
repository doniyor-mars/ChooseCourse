import { env } from 'node:process'
import { serverCatalog } from '../server/catalog.js'
import { slug, centerPath, xml } from '../src/lib/slug.js'
export default async function handler(req, res) {
  const base = env.SITE_URL || env.VITE_SITE_URL
  if (!base) return res.status(503).end()
  if (req.query?.robots || req.url.startsWith('/robots.txt')) {
    res.setHeader('Content-Type', 'text/plain')
    return res.end('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + base + '/sitemap.xml')
  }
  if (!(env.CATALOG_URL || env.VITE_SUPABASE_URL) || !(env.CATALOG_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)) return res.status(503).end()
  const db = serverCatalog()
  async function rows(k, fields) {
    const out = []
    while (true) {
      const { data, error } = await db
        .from(k)
        .select(fields)
        .order('id')
        .range(out.length, out.length + 499)
      if (error) throw error
      out.push(...data)
      if (data.length < 500) return out
    }
  }
  try {
    const [cats, courses, centers, areas] = await Promise.all([
      rows('categories', 'slug'),
      rows('courses', 'id'),
      rows('centers', 'id,name'),
      rows('districts', 'city,name'),
    ])
    const paths = new Set([
      '/',
      '/courses',
      '/centers',
      ...cats.map((c) => '/courses/' + encodeURIComponent(c.slug)),
      ...courses.map((c) => '/course/' + c.id),
      ...centers.map((c) => centerPath(c, centers)),
      ...areas.flatMap((d) => ['/' + slug(d.city), '/' + slug(d.city) + '/' + slug(d.name)]),
    ])
    res.setHeader('Content-Type', 'application/xml')
    res.setHeader('Cache-Control', 's-maxage=3600')
    res.end(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        [...paths]
          .flatMap((path) =>
            ['ru', 'en', 'uz'].map((l) => '<url><loc>' + xml(base + path + '?lang=' + l) + '</loc></url>'),
          )
          .join('') +
        '</urlset>',
    )
  } catch {
    res.status(503).end()
  }
}
