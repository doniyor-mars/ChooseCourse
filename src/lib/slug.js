const letters = Object.fromEntries(
  [...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'].map((c, i) => [
    c,
    'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(' ')[i],
  ]),
)
export const slug = (value) =>
  [...String(value).toLowerCase()]
    .map((c) => letters[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export const centerPath = (c, all) =>
  '/centers/' +
  (slug(c.name) && all.filter((v) => slug(v.name) === slug(c.name)).length === 1 ? slug(c.name) : c.id)
export const xml = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
